# KD-22: reconciliação dos órfãos do save oficial (procedimento do proprietário)

> Sprint 02.1, prompt 21. A correção preventiva (DEMOLISH sem órfãos) já está no motor e testada (CID-I-30..40).
> Este procedimento limpa **só** os registros que ficaram no save **antes** da correção.
> O agente **não** tem acesso ao Firestore de produção e **não** executou nada no banco. Quem executa é o proprietário, com as próprias credenciais.

## 1. O que a operação faz (e o que não faz)

| Faz | Não faz |
|---|---|
| Lê **um** save: `cities/{UID}` | Nenhuma varredura global, nenhum outro save |
| Remove apenas os **36** cidadãos de `scripts/data/kd22-authorized-orphans.json`, e só se cada um **continuar órfão da mesma residência inexistente** | Não remove quem tiver residência válida (é preservado e relatado como `HAS_VALID_HOME`) |
| Relata, sem remover, órfãos fora da lista (`unauthorizedOrphans`) | Não altera construções, caixa, políticas, regiões, terreno, nome, relógio nem cenários, snapshots ou exportações (`debug*`) |
| Redistribui as vagas que os órfãos seguravam, pela mesma regra do motor (`lib/game/residents.ts`) | Não muda `firestore.rules` nem nenhuma permissão |
| Grava **numa única transação**: backup integral (`adminBackups/{op}`), `citizens` + `updatedAt` da cidade e auditoria (`adminAudit/{op}`) | Não grava nada no modo diagnóstico (padrão) |
| Recusa a execução se o save mudou desde o diagnóstico (sha256) | Não pede nem guarda credenciais |

`adminBackups/` e `adminAudit/` ficam sob o *deny-all* de `firestore.rules`: só o Admin SDK alcança essas coleções.

## 2. Pré-requisitos

1. Repositório atualizado e `pnpm install` executado. Node 20.6 ou superior (a CI usa 22).
2. Credenciais do **Admin SDK** no ambiente do terminal. Elas **nunca** vão no repositório nem na linha de comando. Use uma das opções:
   - as mesmas variáveis do servidor (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`; ver `.env.example`), carregadas de um arquivo local ignorado pelo Git (ex.: `set -a; . ./.env.local; set +a`);
   - **ou** `gcloud auth application-default login` (ou `GOOGLE_APPLICATION_CREDENTIALS=<arquivo fora do repo>`) junto com `FIREBASE_PROJECT_ID`.
3. O **UID** do dono do save oficial (Firebase Console → Authentication, ou o id do documento em `cities/`).
4. **Feche o jogo** em todas as abas durante a operação, para que o save não mude entre o diagnóstico e a execução.

Ensaio opcional no emulador: `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_PROJECT_ID=demo-polycity ...`. O script recusa o emulador com um projeto que não seja `demo-*`.

## 3. Passo 1: diagnóstico (dry-run, sem nenhuma escrita no banco)

```bash
node scripts/reconcile-orphans.mjs --uid <UID>
```

A saída mostra:
- **identificação do save:** projeto, caminho, `ownerId`, nome, `updatedAt`, número de construções e de cidadãos, e o **sha256** do documento;
- **contagens:** cidadãos com residência válida (preservados), órfãos identificados por residência inexistente, quantos **serão** removidos, divergências e órfãos fora da autorização;
- **backup local integral**, gravado **antes** de qualquer alteração em `./admin-backups/cities_<UID>_<data>_<sha>.json` (permissão 600; a pasta é ignorada pelo Git). Guarde esse arquivo.

**Resultado esperado para o save oficial**, segundo as evidências do proprietário:
- 36 órfãos: `b_vkb4jw21` 24, `b_bfdryauc` 4, `b_04jfnxw4` 4, `b_hkljefzt` 4;
- **36 a remover**, 0 divergências, 0 fora da autorização.

Qualquer número diferente deve ser analisado **antes** de executar. Se aparecerem divergências ou órfãos não autorizados, envie a saída (pode usar `--json`) e **não execute**.

## 4. Passo 2: execução (somente após conferir o diagnóstico)

```bash
node scripts/reconcile-orphans.mjs --uid <UID> --execute --confirm <SHA256_MOSTRADO_NO_DIAGNÓSTICO>
```

- Um novo backup local é gravado.
- Numa **única transação**, a operação:
  1. relê o save;
  2. confere o sha256 (se for diferente, a execução é recusada com `CONCURRENT_MODIFICATION` e nada é gravado);
  3. grava `adminBackups/{op}` (documento integral), `cities/{UID}` (apenas `citizens` e `updatedAt`) e `adminAudit/{op}`.

  A auditoria registra operador, autorização, removidos, preservados, órfãos não autorizados, contagens e sha256 de antes e depois.
- Se a transação falhar, nada é gravado. Não existe remoção parcial (testes CID-I-38 e PER-R-07).
- Rodar de novo é seguro: sem órfãos autorizados restantes, o resultado é `NOOP`, sem nenhuma escrita (teste PER-R-04).

**Conferência:** abra o jogo, copie a cidade para um cenário no F4 e verifique que o indicador de integridade não mostra mais os 36 `referentialIntegrity` ("mora em construção inexistente").

## 5. Recuperação

```bash
node scripts/reconcile-orphans.mjs --uid <UID> --restore <OPERATION_ID> --confirm <SHA256_ATUAL>
```

O comando exato, com o `OPERATION_ID` e o sha256 novo, é impresso ao final da execução. A restauração:
- confere a integridade do backup (sha256) e o dono;
- guarda antes o estado atual em `adminBackups/{op}_pre_restore_*`;
- devolve o documento **exatamente** ao conteúdo do backup;
- registra a restauração em `adminAudit/`.

Também é protegida contra concorrência (teste PER-R-08).

Se o banco estiver inacessível, o backup local do passo 3 contém o documento integral (`city`), que pode ser reimportado manualmente com o Admin SDK.

## 6. Limites conhecidos

- O backup no banco é **um documento** do Firestore (limite de 1 MiB). Se o save estiver perto desse limite, a transação falha **sem gravar nada**. Nesse caso, avise; o backup local continua disponível.
- O script usa o Admin SDK diretamente: `lib/firebase/admin.ts` é `server-only`. A lógica fica em `lib/admin/orphanReconciliation.ts` (pura em relação à persistência) e é carregada sem build por `scripts/lib/ts-loader-hooks.mjs`, que usa o `typescript` já instalado.
- **Migração futura para PostgreSQL (Sprint 00.3, não iniciada):**
  - a regra de remoção é independente do banco (`lib/game/residents.ts`);
  - a reconciliação depende só de uma interface transacional mínima (`DbLike`: ler e gravar documentos numa transação);
  - no PostgreSQL, a integridade de `homeBuildingId` deve virar **chave estrangeira** (`ON DELETE` coerente com a regra do VACATE, aplicada pelo serviço), e o backup e a auditoria viram tabelas na mesma transação.
