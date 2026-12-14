# DebugTools — segurança, autorização e isolamento (Sprint 02.1)

> Implementação: `lib/debug/server/access.ts`, `lib/debug/server/rateLimit.ts`, `lib/debug/validation.ts`, `lib/debug/server/service.ts`, `app/api/debug/route.ts`. Testes: DBG-10..12, DBG-20, DBG-23, DBG-24, DBG-I-01..14, DBG-I-30..34.

## 1. Ativação (duas condições, só no servidor)

| Variável | Valor | Efeito |
|---|---|---|
| `DEBUGTOOLS_ENABLED` | `true` (exato, minúsculo) | Liga a ferramenta. Qualquer outro valor, inclusive vazio, `1`, `TRUE` ou `yes` = **desligada** |
| `DEBUGTOOLS_ALLOWED_UIDS` | lista separada por vírgula | `uid` = todas as permissões; `uid:read` = somente leitura e visual local. Uids com menos de 6 caracteres, caracteres fora de `[A-Za-z0-9_-]` ou papel desconhecido são **ignorados** (nunca ampliam acesso) |

- `NODE_ENV` **não** participa da decisão (DBG-I-02). Pressionar F4 ou alterar estado no navegador também não: o painel só reflete o que o servidor responde.
- As duas variáveis estão declaradas **vazias** em `.env.example`. **Nenhuma foi cadastrada na Vercel**: ativar em um ambiente hospedado é decisão do proprietário. Hoje a Vercel Production é o único ambiente hospedado (D-11). Recomendação: ativar só com a allowlist mínima e desativar depois da validação.
- O uid vem do **ID token verificado** pelo Firebase Admin (mesmo `verifyRequest` das outras rotas). Sem token ou com token inválido → `401`.

## 2. Permissões

| Permissão | Concede | Papel `read` |
|---|---|---|
| `debug:read` | status, carregar e exportar os próprios cenários, recalcular | ✅ |
| `debug:visual` | controles locais (relógio visual, câmera) | ✅ |
| `debug:sandbox` | criar, alterar e excluir cenários; tempo, economia, população, construções, snapshots, importação, regressão | — |
| `debug:godmode` | God Mode, congelar fluxos, override de felicidade, eventos | — |
| `debug:balance` | substituir parâmetros de balanceamento no cenário, aplicar patch A | — |

Cada comando declara a sua permissão no registro (`docs/DEBUGTOOLS_MODULOS.md` §2). O servidor confere antes de executar.

## 3. Pipeline de uma requisição `POST /api/debug`

1. Tamanho do corpo ≤ 900 KB (`MAX_DEBUG_BODY_BYTES`), senão `413`.
2. Token verificado → uid (`401`).
3. Acesso (`403 DISABLED` / `403 FORBIDDEN`).
4. Limite de taxa: 20 comandos por 10 s por usuário (`429`).
5. **Allowlist do envelope:** só `commandId`, `command`, `sandboxId`, `expectedRevision`, `args`, `origin`; tipos e formatos estritos; sem caracteres de controle. Campo extra → `400`.
6. **Comando registrado**, com executor `server` e módulo não bloqueado. Comandos `client` nunca são aceitos pelo servidor (DBG-12). Módulo bloqueado → `403 LOCKED`.
7. **Argumentos** validados pelo esquema do registro (tipo, faixa, opções, obrigatoriedade). Argumento desconhecido → `400`. Tudo isso acontece **antes** de qualquer leitura no banco.
8. Permissão do comando (`403`).
9. Transação: o cenário precisa pertencer ao uid (`404` caso contrário, inclusive para outro usuário autorizado); `commandId` repetido → `200 {duplicate:true}` sem reaplicar; `expectedRevision` divergente → `409`.
10. Execução no motor de cenários; verificação de integridade; limite de tamanho do documento; gravação do histórico.

Não existe comando genérico de "editar campo" nem execução de código vinda do cliente ou de arquivo.

## 4. Isolamento de dados

| Coleção | Conteúdo | Chave |
|---|---|---|
| `debugSandboxes` | estado do cenário (cidade, relógio virtual, God Mode, overrides, histórico, log) | `{uid}__{sandboxId}` |
| `debugSnapshots` | snapshots (inicial, manuais, desfazer, refazer) | `{uid}__{sandboxId}__{snapId}` |
| `debugUsers` | lista de cenários do usuário e `commandId`s recentes | `{uid}` |

- O DebugTools **nunca** escreve em `cities/` nem em `users/` (DBG-I-08, DBG-I-09, DBG-I-11). A única leitura fora das coleções `debug*` é `cities/{uid}` do **próprio** usuário, para a cópia.
- Cópias e exportações removem `ownerId`. O cenário em branco usa `ownerId: "debug-sandbox"`.
- **Regras do Firestore:** continuam **deny-all** para o cliente (`firestore.rules`, idêntico ao de produção; RUL-07). As coleções `debug*` só são acessadas pelo Admin SDK no servidor, como todo o resto do jogo. Nenhuma regra nova foi necessária.
- **PostgreSQL (00.3):** as três coleções viram tabelas com RLS deny-by-default e acesso só pelo backend.

## 5. Limites

| Limite | Valor |
|---|---|
| Cenários por usuário | 5 |
| Tamanho do documento do cenário | 900 KB (o Firestore aceita 1 MiB) |
| Cidadãos por cenário | 2.500 |
| Histórico visível / log de replay / `commandId`s lembrados | 150 / 500 / 64 |
| Snapshots manuais / níveis de desfazer | 10 / 10 |
| Salto de tempo | até 10 anos de jogo; até 4.000 passos por comando; até 480 ticks |
| Comandos por arquivo B | 500 |

## 6. Importação e exportação

- **Exportação (B):** só o próprio cenário, sem `ownerId`, uid, e-mail, tokens ou credenciais. O servidor confere a saída com `findForbiddenKeys` antes de responder (DBG-I-32).
- **Importação:** o arquivo é dado, nunca código. Passa por **prévia** (erros bloqueiam; avisos exigem confirmação), por `findForbiddenKeys` (chave proibida = erro), pela validação de versão de esquema e de registro, de ids e faixas e pela mesma allowlist de comandos da rota. Os comandos do replay são reexecutados pelo motor, um a um (DBG-I-33/34).
- **Patch A:** cada mudança cita o arquivo e o símbolo de origem e o valor anterior. Um valor anterior divergente do código atual gera aviso. Itens que exigem reinício geram aviso na prévia e são recusados na aplicação ao cenário. Aplicar o patch ao código real é sempre uma mudança de código revisada por PR.

## 7. Conteúdo sensível

Crime, corrupção, protestos e golpes aparecem só como eventos **abstratos e bloqueados** até as sprints responsáveis (`docs/GAME_DESIGN_DOCUMENT.md` §7). Nenhum comando produz instruções reproduzíveis no mundo real.
