# API e segurança — PolyCity 0.6.0.2 (baseline)

> Sprint 00, atualizado na Sprint 00.1. Fonte: `app/api/**/route.ts`, `lib/firebase/{admin,auth,emulator}.ts`, `lib/game/{server,validation}.ts`, `lib/api/client.ts`.
> As **garantias existentes** (testadas) aparecem separadas dos **riscos** (com `KD-xx`). A Sprint 00 só registrou; a **Sprint 00.1** corrigiu KD-05, 07, 08, 09, 10, 11, 17, 18 e 20 e aplicou P-03. As tabelas marcam o estado atual e preservam a descrição original do defeito.

## 1. Rotas reais

Todas exigem `Authorization: Bearer <Firebase ID token>`. O segmento `:cityId` é **ignorado**: a cidade é sempre `cities/{uid}` do token (O-07). O cliente usa `me` (`services/game/apiGameService.ts`).

| Método e rota | Corpo | Sucesso | Erros |
|---|---|---|---|
| `GET /api/cities/:cityId` | — | `200 {city, state}`. Reconcilia tempo (ticks, estágio, desgaste) e pode **escrever** | `401` sem token/inválido · `404 {message:"CITY_NOT_CREATED"}` · `500` |
| `POST /api/cities/:cityId` | `{name: 2–40, economicModel, ideology}` | `201 {city, state}`. Se a cidade já existe, devolve a existente **sem sobrescrever** (transação) | `400 "Requisição inválida."` (corpo não-JSON, 00.1) · `400 "Nome ou ideologia inválidos."` (inclui campos não-string, 00.1) · `401` · `500 "Não foi possível criar a cidade."` |
| `POST /api/cities/:cityId/actions` | `GameAction` (`types/game.ts`) | `200 {success:true, state}` ou `200 {success:false, message}` (regra de jogo) | `400 {success:false, message:"Requisição inválida."}` corpo não-JSON (00.1, KD-09) · `400 {success:false, message:<campo>}` payload inválido (00.1) · `401` · `404 "CITY_NOT_CREATED"` (00.1, KD-10) · `500 "Algo deu errado. Tente novamente."` (inclui contenção de transação esgotada) |
| `GET /api/profile` | — | `200 {isRenamed, anonymousExpiresAt}`. Para conta anônima, grava expiração de 30 dias | `401` · `500` |
| `GET /api/debug` (Sprint 02.1) | — · `?sandboxId=ID` · `?sandboxId=ID&export=scenario` · `?sandboxId=ID&integrity=all[&offset&limit]` (prompt 14) | `200` status de acesso (`enabled`, `authorized`, `permissions`, cenários do usuário) · visão do cenário · arquivo B · página de TODAS as inconsistências (`total`, `nextOffset`, `issues`), calculada sob demanda, sem escrita | `400 INVALID` (offset/limit) · `401` · `403 DISABLED/FORBIDDEN` (cenário/exportação/integridade) · `404` cenário de outro usuário ou inexistente · `500` |
| `POST /api/debug` (Sprint 02.1) | `{commandId, command, sandboxId?, expectedRevision?, args, origin}` (allowlist estrita, ≤ 900 KB) | `200/201 {ok:true, message, sandbox}` · `200 {ok:false, error}` recusa de regra (estado intacto; histórico registra) · `200 {duplicate:true}` `commandId` repetido | `400` envelope/argumentos inválidos ou comando desconhecido · `401` · `403 DISABLED/FORBIDDEN` · `404` · `409` revisão divergente · `413` corpo grande · `429` limite de taxa · `500`. Detalhes: `docs/DEBUGTOOLS_SEGURANCA.md` |
| `POST /api/profile` | `{displayName: 2–40}` | `200 {isRenamed:true}` | `400 "Nome inválido."` (inclui não-JSON e não-string, 00.1/KD-18) · `409 "O nome já foi alterado."` (transação, 00.1/KD-17) · `401` · `500` |

`GameAction.type` aceitos: `BUILD`, `DEMOLISH`, `SET_TERRAIN`, `SET_TERRAIN_BATCH`, `ROTATE`, `MOVE`, `SET_POLICY`, `DEMARCATE_REGION`, `DELETE_REGION`, `RENAME_CITY`, `OCCUPY`, `ARRIVE_WORK`, `ARRIVE_HOME`, `SYNC_TIME_STAGE`, `VACATE`, `CLOSE`, `OPEN`. Qualquer outro → `200 {success:false, message:"Ação desconhecida."}` sem escrita [API-I-02, API-M-01].

O DebugTools **nunca** escreve em `cities/` ou `users/`: só em `debugSandboxes/`, `debugSnapshots/` e `debugUsers/` (Admin SDK; as regras do Firestore negam tudo ao cliente, RUL-07). A única leitura fora dessas coleções é `cities/{uid}` do próprio usuário, para "cópia da minha cidade" [DBG-I-08..11].

Cliente (`lib/api/client.ts`): `apiRequest` anexa o ID token (`getIdToken`) e converte HTTP 401/403/404/409/500 e falha de rede em `ApiError` com `code` e mensagem amigável [API-C-01..06].

## 2. Autenticação e autorização

```mermaid
flowchart LR
  B[Navegador] -- Bearer ID token --> R[Route handler]
  R --> V{verifyBearer<br/>adminAuth().verifyIdToken}
  V -- inválido/ausente --> E[401]
  V -- uid --> S[server.ts usa SOMENTE cities/uid e users/uid]
```

**Garantias existentes (testadas):**
- Sem `Authorization`, com esquema diferente de `Bearer` ou com token inválido → `401`, **sem nenhuma escrita** [API-01, API-02].
- Isolamento A/B: o usuário B nunca lê nem altera a cidade de A, mesmo passando o id de A na URL [API-07].
- `GET` sem cidade → `404` sem criar nada; a criação é explícita via `POST` [API-03, API-04].
- `POST` de criação não sobrescreve uma cidade existente [API-06].
- O servidor é a única fonte de mutação; o cliente envia intenções [API-C-06].
- Credenciais Admin só no servidor (`server-only`); o cliente usa apenas `NEXT_PUBLIC_FIREBASE_*`.

**Modo convidado local**: sem `NEXT_PUBLIC_FIREBASE_*`, `useAuth` cria um convidado em `localStorage`. Esse modo **não** tem ID token, então todas as rotas respondem 401. Não é um bypass de segurança.

## 3. Validação de entrada

Desde a Sprint 00.1, `lib/game/validation.ts` (`validateGameAction`) roda na rota **antes** de qualquer acesso ao Firestore. Resultado `valid` (ação reconstruída só com os campos conhecidos), `invalid(message)` → **400 sem abrir transação, sem cobrança e sem escrita** [VAL-I-*, assert `transactionStats.attempts === 0`], ou `unknown` (tipo desconhecido/corpo não-objeto) → contrato preservado `200 "Ação desconhecida."` [API-M-01]. As regras de jogo (dinheiro, sobreposição, terreno, conectividade) continuam no `server.ts` e respondem `200 success:false`.

| Entrada | Validação (Sprint 00.1) | Estado / testes |
|---|---|---|
| Estrutura do payload | objeto JSON; `type` string; campos extras descartados | ✅ VAL-01, VAL-03, VAL-I-05, VAL-I-08 |
| Corpo não-JSON | `400 "Requisição inválida."` (ações e criação de cidade) | ✅ **KD-09 corrigido** · VAL-I-03, VAL-I-21 |
| `BUILD.buildingType` | precisa ser chave do catálogo `BUILDINGS` | ✅ **KD-07 corrigido** (antes 500) · VAL-02, VAL-I-01, VAL-I-05 (`__proto__`, `toString`, numérico) |
| Coordenadas `x`, `z`, `toX`, `toZ`, tiles | `number` inteiro finito, `|v| ≤ 1e6` (strings, frações, NaN, Infinity → 400). Fora do grid continua regra de jogo (`200 success:false`, contrato GRD-I-04) | ✅ **KD-08 corrigido** · VAL-I-02, VAL-I-05..07, VAL-I-09, VAL-I-16 |
| `rotation` | `BUILD`: inteiro 0–3. `ROTATE`/`MOVE`: inteiro, `|v| ≤ 1000` (normalizado pelo servidor) | ✅ VAL-04, VAL-I-05 |
| Terreno (`SET_TERRAIN*`) | enum fechado de 5 tipos; lote 1..1024 tiles, deduplicado | ✅ VAL-05, VAL-I-09, VAL-I-10 |
| Identificadores (`buildingId`, `regionId`, `citizenId`) | `/^[A-Za-z0-9_-]{1,128}$/` (bloqueia `../`, objetos tipo `{$ne:null}`) | ✅ VAL-I-09, VAL-I-12 |
| `DEMARCATE_REGION` | região **reconstruída**: id, nome 1–40, zona e classe em listas fechadas, tiles inteiros **dentro do grid**, sem duplicatas, alíquota 0–100 (`TAX_RATE_LIMITS.regional`, retificação da Sprint 01; > 100 → 400) | ✅ **KD-11 corrigido** (só validação; UX do primeiro clique = Sprint 04) · VAL-05, VAL-I-11..14 |
| `SET_POLICY` | enums fechados, números finitos; preços `|v| ≤ 1e6`. Faixas continuam normalizadas por `sanitizePolicy` (regra atual) | ✅ VAL-06, VAL-I-15..17 / ⚠️ POL-I-04 (O-20) |
| `RENAME_CITY` / nome | string ≤ 200 chars na validação; servidor faz trim, não vazio, corte em 40 | ✅ API-I-01, VAL-I-09 |
| Ação sem cidade criada | `CityNotCreatedError` → `404 CITY_NOT_CREATED`, nada gravado | ✅ **KD-10 corrigido** · VAL-I-04 |
| `displayName` (perfil) | string 2–40 após trim; não-JSON, nulo, array, número → 400 sem escrita | ✅ **KD-18 corrigido** · VAL-I-18, VAL-I-19 |
| Criação de cidade | campos não-string → 400 (antes TypeError → 500) | ✅ VAL-I-20 |
| Propriedade da cidade | identidade só do token; `:cityId` ignorado (O-07) | ✅ API-07, AEM-02 |
| `MOVE` para água/rocha | **não** validado no servidor (o cliente bloqueia via `canPlace`) | 🐞 **KD-12** pendente (C-6; análise em `docs/sprints/SPRINT_00.1.md` §7.3) |

**Risco POL-I-04** (comportamento atual fixado como `[atual]` no teste POL-I-04): `SET_POLICY` com payload parcial (ex.: só `services`) faz `sanitizePolicy` devolver `economicModel` e `ideology` aos **defaults**, apagando a escolha feita na criação da cidade. Hoje o cliente sempre envia a política completa, então o efeito exige um cliente modificado ou um bug futuro de UI. Recomenda-se que o desenho da Sprint 01 decida entre *merge* com a política atual e rejeição explícita.

## 4. Escrita e concorrência

**Antes (Sprint 00):** `get()` → muta em memória → `update(campos)`, sem transação. 🐞 KD-05 (dois `BUILD` paralelos: 2 sucessos, 1 casa, 1 débito), 🐞 KD-17 (duas renomeações → `[200, 200]`), 🐞 KD-20 (`users/{uid}.set()` sem merge apagava `isRenamed`).

**Agora (Sprint 00.1) — ✅ KD-05, KD-17 e KD-20 corrigidos:**
- `getOrCreateCity` e `performAction` rodam **uma transação por requisição** (`db.runTransaction`). Todas as leituras (`cities/{uid}`, e `users/{uid}` na criação) acontecem antes das escritas; as mudanças são acumuladas em `PendingCityWrites` e aplicadas em **um único `tx.update`** no fim. Dinheiro, construções, cidadãos, relógio e políticas mudam juntos ou não mudam.
- **Repetição segura**: se o documento mudou entre a leitura e o commit, o Firestore descarta a tentativa e reexecuta a função a partir do estado novo. Não há efeito colateral antes do commit (sem log, fetch ou escrita fora da transação), e o instante `now` é relido em cada tentativa, então ticks não são cobrados duas vezes [CON-I-11: 3 tentativas, 1 commit, 1 débito]. Contenção esgotada (5 tentativas) → 500 **sem escrita parcial** [CON-I-12, CON-I-15].
- Garantias testadas: construções paralelas persistem ambas com dois débitos [CON-I-01]; mesmo tile → uma aceita, um débito [CON-I-02]; saldo nunca negativo [CON-I-03]; um único reembolso em demolições paralelas [CON-I-04]; `MOVE` paralelo → uma construção num só destino [CON-I-05]; nenhuma ocupação dupla [CON-I-06]; ação + política sem escrita perdida [CON-I-07]; regiões paralelas [CON-I-08]; GET + BUILD com ticks vencidos → ticks uma vez, BUILD preservado [CON-I-09]; isolamento entre usuários [CON-I-10]; criação concorrente → um único documento [CON-I-13]; renomeação dupla → `[200, 409]` [CON-I-14].
- `GET` sem mudança não escreve nada (a transação só faz `update` quando há campos pendentes).
- Criação de cidade: `tx.set(users/{uid}, campos, {merge: true})`, preservando `isRenamed`, `anonymousExpiresAt`, `displayName` e `createdAt` existentes [PRF-I-01..05, AEM-04].
- Discriminação: 11 dos 14 cenários CON-I originais **falham** com o `server.ts` do HEAD; 4 de 5 PRF-I falham com as rotas do HEAD. CON-I-09/10/14 e PRF-I-03 são de robustez e passam nos dois.
- Limite: a concorrência foi provada no Firestore em memória com controle otimista de versão (`docs/TESTES.md` §1.1). O comportamento sob o servidor real será confirmado quando o job `emulator` rodar (Java).

## 5. Regras do Firestore

> **Estado atual (validação final da Sprint 00.1, 2026-12-04).** O proprietário confirmou
> que as regras **publicadas em produção** são:
>
> ```
> rules_version = '2';
> service cloud.firestore {
>   match /databases/{database}/documents {
>     match /{document=**} {
>       allow read, write: if false;
>     }
>   }
> }
> ```
>
> - O deny-all é **intencional**: somente o Admin SDK no backend acessa o Firestore.
> - `firestore.rules` do repositório tem código **idêntico** (comparação normalizada; só
>   o cabeçalho de comentário difere). Isso é protegido pelo **RUL-07**.
> - **P-04 encerrada como desnecessária.** Não há nada a publicar, e nenhum deploy de
>   regras está configurado.
> - **O controle de acesso é responsabilidade exclusiva do backend.** As rotas `/api/*`
>   autenticam com `verifyBearer` (ID token verificado pelo Admin SDK). Elas derivam o
>   `uid` do token, nunca do corpo. Também validam a entrada (`lib/game/validation.ts`)
>   e aplicam as regras do jogo em transação.
> - O Admin SDK ignora as regras por definição. A segurança dos dados depende da
>   correção dessas rotas, coberta por API-*, AUTH-I-*, VAL-I-*, CON-I-*, PRF-I-* e
>   AEM-*.
> - **Nenhuma permissão direta é concedida ao frontend**, nem a usuários autenticados.
>   O cliente usa só `firebase/app` e `firebase/auth` (RUL-05). Qualquer proposta de
>   acesso direto do cliente exige decisão explícita do proprietário e testes EMU-*
>   correspondentes.
> - As regras de produção **não** são alteradas nem publicadas por este projeto.
> - Os testes de segurança no emulador (EMU-05..12) foram mantidos para provar o
>   deny-all em execução real. Estão pendentes de Java (`docs/VALIDACAO_LOCAL.md` §8.2).

Histórico:

- **Baseline**: o repositório **não** tinha `firestore.rules` nem `firebase.json` (O-15). Não foi possível verificar quais regras estão publicadas no projeto real (sem acesso, e propositalmente sem credenciais).
- **Proposta da Sprint 00** (`firestore.rules`, usada **somente** pelo emulador): negar todo acesso de cliente (`allow read, write: if false`). Isso é coerente com o código, porque o cliente nunca usa o SDK do Firestore e o Admin SDK ignora as regras.
- Testes de regras: `tests/emulator/api-firestore.test.ts` (EMU-05, EMU-06) leem via REST como cliente comum e esperam 403. **Escritos, não executados** (sandbox sem Java).
- ~~Publicar essas regras em produção é decisão humana.~~ Superado: a produção já usa exatamente este deny-all (ver o quadro acima).

### 5.1 Auditoria P-04 (Sprint 00.1)

| Verificação | Resultado | Como |
|---|---|---|
| Arquitetura: algum código de app usa SDK cliente de dados (`firebase/firestore`, `database`, `storage`)? | **Não.** O cliente usa só `firebase/app` e `firebase/auth` | RUL-05 (varre `app`, `components`, `hooks`, `lib`, `services`, `types`) — executado |
| Admin SDK (ignora regras) só em módulos de servidor? | **Sim**: `lib/firebase/admin.ts` e `lib/game/server.ts`, ambos `import "server-only"`, nenhum `"use client"` | RUL-06 — executado |
| Forma das regras | `rules_version 2`; um único `match /{document=**}` com `allow read, write: if false`; nenhuma condição permissiva nem função auxiliar | RUL-01..03 — executado; RUL-02/03/05 falham com regra `request.auth != null` ou com import de `firebase/firestore` injetados temporariamente |
| Idêntico às regras de produção | **Sim** (só comentários diferem) | RUL-07 — executado (validação final); falha com a mutação `allow read: if false; allow write: if false;`; aceita CRLF |
| Emulador aponta para este arquivo | `firebase.json` → `firestore.rules` | RUL-04 — executado |
| Sem autenticação: ler/criar em `cities/` e `users/` | esperado 403 | EMU-06, EMU-09 — **não executados** (Java) |
| Entre usuários: B lê/escreve/apaga `cities/{A}` | esperado 403, documento intacto | EMU-08 — **não executado** |
| Manipulação pelo cliente: dono grava `money` ou `users/{uid}.isRenamed` direto | esperado 403, valor intacto | EMU-07, EMU-10 — **não executados** |
| Listagem de coleções | esperado 403 (anônimo e autenticado) | EMU-11 — **não executado** |
| Operação legítima pela API com deny-all | esperado sucesso (Admin SDK ignora regras) | EMU-02, EMU-12 — **não executados** |

Conclusão da auditoria: o deny-all é **coerente** com a arquitetura atual (servidor autoritativo; o cliente nunca toca o Firestore). Não há operação legítima de cliente que dependa de regra permissiva. Validação final: as regras locais são idênticas às de produção, então não há publicação a fazer (P-04 encerrada).

## 6. Segredos e configuração

| Variável | Onde | Observação |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID` | cliente | Públicas por natureza; ausentes = modo convidado local |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | servidor | **Segredos**. Declarados (vazios) em `.env.example` desde o commit `a848d65` do proprietário, junto com `FIREBASE_PRIVATE_KEY_ID` e `FIREBASE_CLIENT_ID`, que o código atual não lê. A parte do O-11 sobre ausência no `.env.example` está resolvida |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | cliente (futuro) | 📋 Projeto `polycity-dev` (D-09). **O código atual não usa.** Publicáveis por design; a proteção vem da RLS (S-01) |
| `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `DIRECT_URL` | servidor (futuro) | 📋 **Segredos** reservados para a Sprint 00.3 (backend, pooler e migrations). **O código atual não usa.** Nunca no bundle (S-02) |

> **D-11 (2026-12-14):** as cinco variáveis do Supabase estão cadastradas no ambiente **Production** da Vercel, hoje o único ambiente hospedado (desenvolvimento e testes). As do Firebase continuam disponíveis durante a migração. Esta documentação registra só os nomes; valores nunca são pedidos nem gravados.
| `DEBUGTOOLS_ENABLED`, `DEBUGTOOLS_ALLOWED_UIDS` | servidor | Sprint 02.1. Vazias = DebugTools desativado. Só `"true"` exato ativa; a allowlist aceita `uid` (acesso completo) e `uid:read` (somente leitura). `NODE_ENV` não habilita nada. **Não foram cadastradas na Vercel**: ativar é decisão do proprietário (`docs/DEBUGTOOLS_SEGURANCA.md`) |
| `NODE_ENV` | `.env.example` | ✅ corrigido para `production` (D-12, 2026-12-14). O O-11 está resolvido: o erro de digitação foi corrigido e as variáveis de servidor foram declaradas |

Nenhum segredo foi lido, gravado ou registrado na Sprint 00. Testes de integração substituem o `firebase-admin` por um fake em memória com projeto `demo-polycity-test`. O emulador gera uma chave RSA descartável em memória por execução.

## 7. Guardas contra produção (testes)

| Camada | Guarda |
|---|---|
| Integração / regressões | `tests/support/setup.integration.ts`: aborta se `GOOGLE_APPLICATION_CREDENTIALS`, `FIRESTORE_EMULATOR_HOST`/`FIREBASE_AUTH_EMULATOR_HOST` estiverem definidos ou se `FIREBASE_PROJECT_ID` não for `demo-*`; sobrescreve as credenciais Admin com valores fictícios e substitui `firebase-admin` por `vi.mock` (nenhuma conexão de rede é possível) |
| Emulador | `tests/support/setup.emulator.ts`: exige `projectId` `demo-*` e hosts do emulador em `localhost`/`127.0.0.1`; aborta com credencial real (verificado: projeto `polycity-prod` e host `firestore.googleapis.com` abortam a suíte) |
| Auth Emulator (00.1) | `tests/support/setup.auth-emulator.ts`: `demo-*`, host local, sem `GOOGLE_APPLICATION_CREDENTIALS`/`FIREBASE_PRIVATE_KEY`, sem `FIRESTORE_EMULATOR_HOST` |
| Código de produção (00.1) | `lib/firebase/emulator.ts` (§9): fail-closed fora de `demo-*`/localhost |
| E2E | `playwright.config.ts`: aborta se `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (env ou `.env*`) não for `demo-*`; o smoke roda sem Firebase |
| CI | sem secrets, `permissions: contents: read`, variáveis Firebase públicas forçadas a vazio |

## 8. Resumo de riscos (estado após a Sprint 00.1)

| # | Risco | Impacto | Ref. | Estado |
|---|---|---|---|---|
| 1 | Lost update em ações concorrentes | perda de dinheiro/edificações | KD-05 | ✅ corrigido (transações) |
| 2 | Coordenadas não validadas | sobreposição/corrupção do save | KD-08 | ✅ corrigido |
| 3 | `DEMARCATE_REGION` confia no cliente | dados inválidos persistidos | KD-11 | ✅ corrigido (validação) |
| 4 | Política parcial reinicia modelo/ideologia | perda de escolha do jogador | POL-I-04 / O-20 | ⚠️ aberto (decisão da Sprint 01) |
| 5 | Regras do Firestore desconhecidas em produção | exposição direta se permissivas | O-15 / P-04 | ✅ resolvido: produção = deny-all confirmado pelo proprietário; repositório idêntico (RUL-07); P-04 encerrada. Execução no emulador (EMU-05..12) pendente |
| 6 | Erros de entrada viram 500 | UX e observabilidade | KD-07, 09, 10, 18 | ✅ corrigido (400/404) |
| 7 | Perfil: renomeação dupla | regra de negócio violada | KD-17, KD-20 | ✅ corrigido |
| 8 | `MOVE` ignora a regra de terreno no servidor | construção em água/rocha persistida por POST direto | KD-12 | ⚠️ aberto → **Sprint 03**. Análise em `docs/sprints/SPRINT_00.1.md` §7.3 |
| 10 | `/game` mascara erros de carga (500/401) como "cidade não criada" | usuário preso em ciclo com KD-14; sessão expirada não leva ao login | KD-13 | ⚠️ aberto → **Sprint 01**. Análise em `docs/sprints/SPRINT_00.1.md` §7.4 |
| 9 | Emulador ligado por engano em produção | Admin aceitaria tokens sem assinatura | P-03 | ✅ mitigado: guarda fail-closed (§9) |

## 9. Emulador de autenticação (P-03, Sprint 00.1)

Objetivo: permitir testes com Auth real local sem tocar no fluxo de produção.

- `lib/firebase/emulator.ts` → `resolveEmulatorHost({variable, host, projectId})`:
  - variável **ausente** → `null` → nada muda (caminho de produção idêntico ao anterior) [API-20, API-23, API-I-23];
  - host fora de `127.0.0.1` / `localhost` / `[::1]` com porta, ou projeto que não começa com `demo-` → `EmulatorGuardError` [API-22, API-25, API-I-20, API-I-21];
  - host local + `demo-*` → liberado [API-21, API-24, API-I-22].
- Cliente (`lib/firebase/auth.ts`): todas as chamadas usam `authFor(app)`, que chama `connectAuthEmulator(auth, "http://<host>")` **uma única vez**, só quando `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` está definida e passa pela guarda com `NEXT_PUBLIC_FIREBASE_PROJECT_ID`. Referência literal a `process.env.NEXT_PUBLIC_…` para o Next embutir o valor no build. Sem a variável, comportamento idêntico ao da baseline.
- Servidor (`lib/firebase/admin.ts`): se `FIREBASE_AUTH_EMULATOR_HOST` ou `FIRESTORE_EMULATOR_HOST` estiver definida, valida com `FIREBASE_PROJECT_ID`/`GCLOUD_PROJECT`. Válido → `initializeApp({projectId})` **sem credenciais**. Inválido → `getAdminApp` lança, e `verifyBearer` responde **401** (nunca aceita token). Isso fecha o risco de um `FIREBASE_AUTH_EMULATOR_HOST` esquecido em produção fazer o Admin SDK aceitar tokens não assinados [API-I-20..22].
- Nenhum bypass: o emulador emite tokens próprios que só o Admin em modo emulador aceita; tokens malformados continuam 401 [AEM-03]. Nenhuma credencial real é lida, gravada ou exigida.
- Variáveis novas (somente nomes): `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` (cliente, opcional), `FIREBASE_AUTH_EMULATOR_HOST`/`FIRESTORE_EMULATOR_HOST` (servidor, padrão do SDK), `GCLOUD_PROJECT` (definida pelo `emulators:exec`).

## 10. Checklist de segurança da arquitetura-alvo (📋 proposto — nada implementado)

Contexto: `docs/ARQUITETURA_ALVO.md` §7. Cada sprint que introduzir as superfícies abaixo deve cumprir os itens correspondentes e criar testes negativos.

| # | Requisito | Sprint de introdução | Teste esperado |
|---|---|---|---|
| S-01 | **RLS deny-by-default** em todas as tabelas. Cliente anônimo ou autenticado não lê nem grava diretamente | 00.3 | consulta direta com chave pública retorna vazio ou erro |
| S-02 | Chave de serviço **só no servidor** (env var por nome, nunca no bundle) | 00.3 | busca no bundle por padrões de chave |
| S-03 | Isolamento por cidade: o usuário só acessa a própria cidade (dono) | 00.3 | acesso cruzado → 403/404 |
| S-04 | Permissão do jogo ≠ permissão técnica: papéis (prefeito, ditador, juiz) **nunca** concedem acesso administrativo nem leitura de outros jogadores | 21/34/36 | tentar ação administrativa com papel de jogo → negado |
| S-05 | Modo cidadão restringe o escopo: o comando só afeta o cidadão controlado e os bens dele | 21 | comando sobre cidadão alheio → 403 |
| S-06 | Prefeito não ocupa nem manipula interiores privados sem base legal | 22/32 | tentativa → 403 ou evento com consequências |
| S-07 | Idempotência: `command_id` único por cidade, e repetir o comando retorna o mesmo resultado sem efeito duplo | 00.3/00.4 | duplo envio, retry e corrida |
| S-08 | Limite de taxa por usuário e por cidade nas rotas de comando | 00.5 | rajada acima do limite → 429 |
| S-09 | Payloads limitados (tamanho, contagem e listas fechadas), como no `validation.ts` atual | todas | fuzz e limites |
| S-10 | Auditoria: ações sensíveis do governo e de dinheiro ficam no ledger e no registro de ações, sem dados pessoais desnecessários | 25/32/34 | rastrear transação até a origem |
| S-11 | Simulação, economia, crime e justiça são decididos **apenas** no servidor. O cliente envia intenções | 00.4 | cliente forja resultado → rejeitado |
| S-12 | Compra de chunk: preço calculado no servidor, débito e desbloqueio atômicos e idempotentes | 17.1 | dupla compra, saldo insuficiente, coordenada inválida |
| S-13 | Assets: arquivos estáticos com `asset_id` validado; nada de URL livre vinda do cliente | 19.1 | referência a asset inexistente → fallback |
| S-14 | Dados sensíveis de jogadores nunca são expostos a outras cidades, em feeds, rankings ou integrações futuras | 13+ | revisão por sprint |
| S-15 | Regras de produção do Firebase permanecem deny-all até o fim do cutover autorizado | 00.3 | teste RUL existente + checklist |
| S-16 | Testes automatizados só contra banco **local e isolado**; nenhum teste destrutivo no banco hospedado (D-14, T-1/T-2) | 00.3 | guarda que recusa host não local |
| S-17 | Uma única fonte autoritativa por etapa e por ambiente, selecionada por `PERSISTENCE_BACKEND` (`firebase` \| `postgresql`, D-16), sem escrita dupla indiscriminada (T-4/T-5) | 00.3 | teste de configuração (PBK-01): só o adaptador selecionado recebe escritas |
| S-18 | Sem fallback silencioso para o Firebase após a migração definitiva; falha do PostgreSQL gera erro explícito (T-6) | 00.3 (E4) | indisponibilidade simulada → 503, sem leitura nem escrita no Firebase |
| S-19 | Credenciais nunca em logs, mensagens de erro, documentação ou commits (T-7) | 00.3 | erro de conexão simulado sem valores de variáveis; verificação de segredos antes do commit |

