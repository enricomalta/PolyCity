# Testes — PolyCity

> Infraestrutura criada na Sprint 00 e ampliada na Sprint 00.1 (concorrência, validação, Auth Emulator, auditoria de regras, ESLint). Este documento é **obrigatório** para as Sprints 01–20 (gate permanente, seção 8).

## 1. Estratégia

| Camada | Ferramenta | O que verifica | Fronteira substituída (somente externa) |
|---|---|---|---|
| Unidade | Vitest (Node) | lógica pura de `lib/game/*`, `lib/api/client.ts`, catálogo | nenhuma; `Math.random` e o relógio são controlados por seed/fake timers |
| Componente | Vitest + Testing Library + jsdom (`*.dom.test.tsx`) | HUD e componentes React sem WebGL | hooks de contexto (`useGame`), roteador do Next |
| Integração | Vitest (Node) | **rotas reais** (`app/api/**/route.ts`) + `lib/game/server.ts` + `lib/game/validation.ts` + `lib/firebase/admin.ts` reais | SDK `firebase-admin` → Firestore/Auth em memória (`tests/support/fakeFirestore.ts`, `firebaseAdminFake.ts`). O fake implementa `runTransaction` com controle otimista de versão (ver §1.1) |
| Regressões pendentes | Vitest `it.fails` | defeitos conhecidos `KD-xx` (regra desejada ainda não atendida) | igual à integração |
| Auth Emulator (Sprint 00.1) | Vitest + Firebase **Auth** Emulator (`demo-polycity`, só Node) | SDK cliente real → ponte P-03 → rotas reais → `verifyIdToken` real do Admin SDK | só o Firestore (em memória) |
| Emulador completo | Vitest + Firebase Emulator Suite (`demo-polycity`, exige Java) | persistência real, Auth real, regras do Firestore | nenhuma |
| E2E | Playwright | app real (`next build` + `next start`) em navegador | sem Firebase (smoke) ou emulador (fluxo completo) |

Princípios:
- **Nunca** mockar o módulo sob teste: as rotas, o `server.ts` e o `admin.ts` rodam de verdade e só o SDK externo é trocado.
- Sem `sleep` real: o tempo é controlado com `vi.useFakeTimers` + `vi.setSystemTime` (`tests/support/clock.ts`). "Dias" passam instantaneamente.
- Determinismo: `seedMathRandom(seed)` (`tests/support/rng.ts`) e terreno fixado por `terrainOverrides` (independente da seed procedural).
- `[atual]` no título = comportamento atual fixado como **evidência**, não como regra desejada.
- O Firestore fake **rejeita `undefined`** como o real e registra um log de operações (`fakeDb.log`, `writesTo`), o que permite afirmar que "nada foi escrito".

### 1.1 Transações no fake (Sprint 00.1, KD-05)
`fakeFirestore.runTransaction` reproduz o contrato do Firestore relevante para os testes: leituras registram a **versão** de cada documento; escritas ficam em buffer; no commit, se algum documento lido mudou de versão, a tentativa é descartada e a função é **reexecutada** (até 5 tentativas, como o SDK). Também exige leituras antes de escritas. Instrumentação: `transactionStats {attempts, commits, conflicts}` e `failNextTransactionCommits(n)` (força conflitos para testar a repetição sem efeitos duplicados). Limite honesto: o fake serializa pela versão do documento inteiro em um único processo; a semântica de *locks* pessimistas do servidor real é verificada só pelo emulador completo (pendente, §4).

## 2. Comandos

| Script | Executa | Pré-requisitos |
|---|---|---|
| `pnpm test` | `vitest run` dos projetos unit + integration + regression-pending | `pnpm install` |
| `pnpm test:watch` | Vitest em watch (unit + integration), uso local | — |
| `pnpm test:unit` | projeto `unit` | — |
| `pnpm test:integration` | projeto `integration` | — |
| `pnpm test:regression` | projeto `regression-pending` (expected-failure) | — |
| `pnpm test:coverage` | unit + integration com cobertura V8 → `coverage/` (text, html, lcov, json-summary) | — |
| `pnpm test:emulator` | `firebase-tools@15.38.1 emulators:exec --project demo-polycity --only auth,firestore "vitest run --project emulator"` | **Java 21** (mínimo do firebase-tools 15.38.1), rede para baixar `firebase-tools` e os emuladores. Roteiro Windows: `docs/VALIDACAO_LOCAL.md` |
| `pnpm test:emulator:auth` | `firebase-tools@15.38.1 emulators:exec --project demo-polycity --only auth "vitest run --project auth-emulator"` (Sprint 00.1, P-03) | rede para baixar `firebase-tools` (registry npm). **Não** exige Java |
| `pnpm lint` | `eslint .` (ESLint 9 flat config, §10) | — |
| `pnpm test:e2e` | Playwright: `chromium-desktop`, `chromium-iphone12pro-portrait`, `chromium-iphone12pro-landscape` | `pnpm exec playwright install --with-deps chromium`; o `webServer` faz `pnpm build && next start` na porta 3100 |
| `pnpm test:e2e:webkit` | Playwright `webkit-iphone12pro` | `pnpm exec playwright install --with-deps webkit` |
| `pnpm test:e2e:emulator` | fluxo completo `@emulator` (Chromium) | emulador completo (Java) + servidor Next com variáveis de emulador (§5). Sintaxe POSIX: no Windows use o comando PowerShell de `docs/VALIDACAO_LOCAL.md` §8.3 |
| `pnpm test:runner-canary` | cria um teste com `expect(1).toBe(2)`, exige falha do Vitest e apaga o arquivo | — |
| `pnpm test:matrix` | regenera `docs/MATRIZ_DE_TESTES.md` a partir do resultado real (reporter JSON) | — |
| `pnpm typecheck` | `tsc --noEmit -p tsconfig.json` (inclui `tests/`) | — |
| `pnpm test:ci` | `scripts/ci-gate.mjs`: typecheck → lint → test:coverage → test:regression → build. **Roda todas as etapas e sai ≠ 0 se qualquer uma falhar** | as etapas acima |
| `pnpm build:offline` | `next build` com Google Fonts mockado (mecanismo oficial `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`) e servidor local de fonte na porta 4599 | — |

Scripts preservados sem alteração: `dev`, `build`, `start`, `lint` (o `lint` agora tem ESLint de fato).

Variáveis do `ci-gate`: `CI_GATE_BUILD=offline` usa `build:offline`; `CI_GATE_SKIP=lint,build` pula etapas **explicitamente** (aparecem como SKIPPED e o gate termina **reprovado**). Isso serve só para diagnóstico.

> Na baseline (Sprint 00), `pnpm test:ci` **reprovava** por causa de `typecheck` (KD-15) e `lint` (KD-16). Na Sprint 00.1 os dois foram corrigidos e o gate **aprova** com todas as etapas (ver `docs/BASELINE_0.6.0.2.md` §9).

## 3. Estrutura

```
vitest.config.mts              # 5 projetos: unit, integration, regression-pending, emulator, auth-emulator
eslint.config.mjs              # Sprint 00.1 (KD-16), §10
playwright.config.ts           # guarda anti-produção + projetos Chromium/WebKit/mobile
firebase.json, firestore.rules # emulador (proposta; sem deploy)
scripts/
  build-offline.mjs  ci-gate.mjs  verify-runner-fails.mjs  test-matrix.mjs
tests/
  support/
    clock.ts            # freezeTime(T0), REAL_SECOND/MINUTE/DAY; T0 = 2026-01-05 12:00 UTC
    rng.ts              # seedMathRandom (mulberry32)
    fakeFirestore.ts    # Firestore em memória (doc/collection/get/set/update, merge, log, runTransaction §1.1; Transaction.delete desde a 02.1)
    firebaseAdminFake.ts# fakeDb, registerTestUser(uid, claims) → "Bearer test-token-<uid>"
    setup.unit.ts       # restaura timers/mocks
    setup.integration.ts# guardas + vi.mock("firebase-admin/*")
    setup.emulator.ts   # guardas demo-*/localhost + chave RSA descartável
    setup.auth-emulator.ts # Sprint 00.1: guardas demo-*/localhost, sem credenciais; Firestore em memória (authEmulatorDb)
    api.ts              # chama os route handlers reais com Request: getCity, createCity, postRawCreateCity, postAction, postRawAction, getProfile, postProfile, getDebug, postDebug, postRawDebug (02.1)
    seed.ts             # seedCity(uid, overrides) / readCity(uid)
    emulator.ts         # signUp no Auth Emulator, reset, leitura/escrita/listagem REST como cliente (P-04)
    server-only.ts      # stub do pacote `server-only` (resolvido pelo Next, ausente fora dele)
    next-font-google-mock.cjs, fonts/placeholder.woff2   # build offline
  fixtures/cities.ts    # building, road, roadLine, EDGE_ROAD, DISCONNECTED_ROAD, familyTownBuildings,
                        # policyWith/clonePolicy, terrainOverrides, cityDoc, legacyCityDoc, citizen
  unit/                 # *.test.ts e *.dom.test.tsx
  integration/          # auth-isolation, construction, citizens, economy-time, persistence, malformed,
                        # concurrency (CON-I), validation (VAL-I), profile (PRF-I), emulator-guard (API-I-20..23),
                        # debugtools (DBG-I-01..39, Sprint 02.1)
  emulator-auth/        # auth-bridge.test.ts (AEM-01..04) — Auth Emulator real
  regression/pending/   # KD-xx (README com o protocolo de promoção)
  emulator/             # api-firestore.test.ts (EMU-01..16; 05..12 = regras deny-all; 13..16 = concorrência com transações reais)
  e2e/                  # smoke.spec.ts (E2E-01..04), full-flow.emulator.spec.ts (E2E-10)
```

### Fixtures sintéticas
| Fixture | Conteúdo |
|---|---|
| cidade vazia | `cityDoc(uid, { buildings: [] })` |
| cidade inicial | rota real `POST /api/cities/me` (gera `starterBuildings`) |
| família + residência + comércio | `familyTownBuildings({ occupied, withUtilities, withShop })`: casa (5,11), loja (6,11), usina (5,9), caixa d'água (4,9), via com rede elétrica e esgoto (5,10) ligada à via de borda (0..10,10) |
| vias conectadas / desconectadas | `EDGE_ROAD()`, `DISCONNECTED_ROAD()`, `roadLine(...)` |
| água/energia | variações de `familyTownBuildings` e redes isoladas nos testes `UTL-xx` |
| políticas | `policyWith(overrides)`, `clonePolicy()` |
| save legado | `legacyCityDoc()` (buildings em mapa, sem `clockStartedAt`, vias sem `maintenance`) |

IDs fixos (`fx_<tipo>_<x>_<z>`), seed fixa e relógio congelado em `T0`.

## 4. Ambiente isolado e Firebase Emulator

### 4.1 Auth Emulator (P-03, Sprint 00.1) — executado
`pnpm test:emulator:auth` sobe só o Auth Emulator (Node, porta 9099) e roda o projeto `auth-emulator`:
- **AEM-01**: convidado anônimo pelo SDK cliente **real** (`signInAnonymouslyAsGuest`, com `connectAuthEmulator` acionado pela ponte) obtém um ID token aceito pelo `verifyIdToken` real do Admin SDK e cria a cidade pela rota real.
- **AEM-02**: isolamento entre dois usuários reais. O tile do BUILD vem de `tests/support/buildable.ts`: o uid do emulador é aleatório e o terreno deriva dele, então coordenada fixa é instável (validação final 00.1). **AEM-03**: token malformado ou ausente → 401 (o emulador não abre bypass). **AEM-04**: KD-20 de ponta a ponta (renomeação única preservada após criar a cidade).
- Guardas (`setup.auth-emulator.ts`): projeto `demo-*`, host local, **sem** `GOOGLE_APPLICATION_CREDENTIALS`/`FIREBASE_PRIVATE_KEY`, **sem** `FIRESTORE_EMULATOR_HOST` (o Firestore aqui é o fake em memória, para não fingir persistência real).
- Execução manual equivalente (sem `pnpm dlx`): `npm i --prefix /tmp/fbt firebase-tools@15.38.1 --ignore-scripts`, depois `/tmp/fbt/node_modules/.bin/firebase emulators:start --project demo-polycity --only auth` em um terminal e `FIREBASE_PROJECT_ID=demo-polycity FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 pnpm exec vitest run --project auth-emulator` em outro.

### 4.2 Emulador completo (Auth + Firestore) — pendente (Java)

1. Instalar **Java 21** (Temurin 21). O firebase-tools 15.38.1 recusa versões menores (`MIN_SUPPORTED_JAVA_MAJOR_VERSION = 21`).
2. `pnpm test:emulator`: o `emulators:exec` sobe Auth (9099) e Firestore (8080) com `--project demo-polycity`, define `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST` e `GCLOUD_PROJECT` e roda o projeto `emulator` do Vitest.
3. A guarda (`setup.emulator.ts`) aborta se o projeto não for `demo-*`, se os hosts não forem locais ou se houver `GOOGLE_APPLICATION_CREDENTIALS`.
4. Os testes de **regras** (EMU-05..12) acessam o Firestore pela API REST **como cliente comum** (sujeito às regras); os testes de **backend** (EMU-01..04, EMU-12) usam o Admin SDK real, que ignora as regras. Os dois caminhos ficam separados, como pede a Sprint 00.
5. **EMU-13..16** (validação final da 00.1): concorrência com transações **reais** do Firestore Emulator (BUILD paralelo em tiles distintos / no mesmo tile, DEMOLISH paralelo, renomeação paralela KD-17). Complementam os CON-I-*, que usam o fake transacional em memória. Foram escritos e ensaiados contra o fake (4/4, cópia temporária removida), o que **não substitui** o emulador.
6. Estado após a validação final da 00.1: **não executado** (EMU-01..16). O sandbox não tem Java, e tanto um JRE (release-assets.githubusercontent.com) quanto o jar do Firestore Emulator (storage.googleapis.com) estão fora da rede permitida. O primeiro resultado real virá do job `emulator` da CI ou de uma máquina com Java 21 (`docs/VALIDACAO_LOCAL.md` §8.2).
7. Limpeza: `DELETE /emulator/v1/projects/demo-polycity/...`. Só existe no emulador, que nunca aponta para produção.

## 5. E2E

- `pnpm test:e2e` faz `pnpm build` e sobe `next start` em `127.0.0.1:3100` **sem variáveis Firebase**. O app entra no modo convidado local e nada sai da máquina.
- Smoke (E2E-01..04): landing, login, redirecionamento sem sessão e entrada do convidado em `/game`, com checagem de erros de página, console e HTTP por URL (lista explícita de exceções esperadas) e de rolagem horizontal.
- Mobile: iPhone 12 Pro retrato/paisagem **emulado no Chromium**. É referência de viewport/touch e não substitui Safari em dispositivo real.
- WebKit: projeto separado (`test:e2e:webkit`).
- Fluxo completo (E2E-10: convidado → criar cidade → HUD → Gabinete → alterar alíquota e salvar → recarga preserva política e cidade) exige o emulador **completo**. A ponte de Auth (P-03) já existe; falta o Firestore Emulator (Java). Sem `E2E_FIREBASE_EMULATOR=1`, é pulado com motivo explícito. **Não executado** na Sprint 00.1.
- Variáveis do servidor Next para o modo emulador: `FIREBASE_PROJECT_ID=demo-polycity`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`; no build do cliente: `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-polycity`, `NEXT_PUBLIC_FIREBASE_API_KEY=demo-api-key`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-polycity.firebaseapp.com`, `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`. Comando: `pnpm dlx firebase-tools@15.38.1 emulators:exec --project demo-polycity --only auth,firestore "pnpm test:e2e:emulator"` (Linux/macOS). No Windows: `docs/VALIDACAO_LOCAL.md` §8.3.
- Construir/demolir pelo canvas 3D não é automatizado (sem seletor estável em WebGL). A regra é coberta na API (GRD-I-*, CON-I-*) e nos componentes (UI-*); a verificação visual fica no roteiro manual (§7).
- Sem rede para Google Fonts: `E2E_WEB_SERVER_COMMAND="node scripts/build-offline.mjs && pnpm exec next start -H 127.0.0.1 -p 3100"`.
- Sem acesso ao CDN do Playwright: `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/caminho/do/chromium` (contorno usado no sandbox da Sprint 00).
- Limitação: não há comparação de screenshots 3D. A validação visual da cena WebGL continua manual (§7).

## 6. Propostas (estado após a Sprint 00.1)

| ID | Proposta | Estado |
|---|---|---|
| P-01 | ESLint real para o script `lint` | ✅ **aplicada** na Sprint 00.1 (KD-16, §10) |
| P-02 | Remover `typescript.ignoreBuildErrors` | ✅ **aplicada** na validação final da 00.1. Sem configuração alternativa que ignore tipos. Um arquivo com erro TS2322 faz `pnpm build:offline` sair com exit 1 (sonda removida) |
| P-03 | Ponte do SDK cliente para o Auth Emulator + guarda de produção | ✅ **aplicada e executada** (`lib/firebase/emulator.ts`, `auth.ts`, `admin.ts`; API-20..25, API-I-20..23, AEM-01..04). Detalhes em `docs/API_E_SEGURANCA.md` §9 |
| P-04 | Regras `firestore.rules` deny-all de cliente | ✅ **encerrada como desnecessária**: o proprietário confirmou que a produção já usa exatamente este deny-all, e a comparação normalizada deu **idêntico**. Auditoria estática RUL-01..07 executada (RUL-07 compara com a produção). ⏳ Testes de segurança no emulador (EMU-05..12) mantidos, pendentes de Java. Nada a publicar |
| P-05 | Metas graduais de cobertura (§9) | ⏳ proposta; a 00.1 não reduziu nenhuma métrica |

## 7. Validação manual (obrigatória a cada sprint)

Testes automatizados não substituem o teste humano. Roteiro mínimo:
1. `pnpm install --frozen-lockfile` e `.env.local` com um projeto Firebase **de desenvolvimento** (nunca produção).
2. `pnpm dev`. Abrir `/`, clicar em JOGAR, entrar como convidado ou com Google.
3. Criar uma cidade e conferir no HUD dinheiro $5.000, relógio "Dia 1 07:00" avançando 1 min/s e a cena 3D renderizada.
4. Construir via, casa, usina e caixa d'água ligadas e verificar a ocupação da casa por um veículo.
5. Abrir o Gabinete (`/game/mayor`), alterar uma alíquota e voltar. Recarregar a página e conferir que nada se perdeu.
6. Esperar 11 min (ou ajustar o relógio do sistema em ambiente de dev) para ver a virada às 18:00.
7. Mobile: DevTools no iPhone 12 Pro retrato/paisagem e, se possível, Safari real.
8. Registrar resultados em `docs/PROGRESSO.md`.

## 8. Gate para as Sprints 01–42 (inclusive 00.3–00.5, 17.1–17.3 e 19.1)

1. Antes de editar: rodar `pnpm test` e registrar a baseline. Escrever o teste que reproduz o defeito (ou descreve a regra nova) e ver ele falhar.
2. Ao corrigir um `KD-xx`, o `it.fails` correspondente passa a falhar ("Expect test to fail"). Nesse caso: **promover** a regra desejada para `tests/unit|integration` como `it`, apagar a evidência e atualizar `docs/BASELINE_0.6.0.2.md`, a matriz (`pnpm test:matrix`) e `docs/PROGRESSO.md`.
3. Nunca usar `.skip`, `.only`, `--passWithNoTests`, exclusão de arquivo, `any`, mock do objeto sob teste ou desativação de regra para obter verde.
4. Rodar `pnpm typecheck`, `pnpm test`, `pnpm test:coverage`, `pnpm build` (ou `build:offline`) e o E2E dos fluxos afetados. Rodar o emulador quando a sprint tocar persistência ou autorização.
5. Mudança de contrato aprovada → atualizar o teste com justificativa e rastreabilidade (ID).
6. Novos testes seguem o padrão de ID por área: `CLK`, `ECO`, `GRD`, `VIA`, `UTL`, `CID`, `POL`, `API`, `PER`, `UI`, `E2E`, `EMU`, `KD` e, desde a Sprint 00.1, `CON` (concorrência), `VAL` (validação), `PRF` (perfil), `AEM` (Auth Emulator), `RUL` (auditoria estática de regras) e, desde a Sprint 02.1, `DBG`/`DBG-I` (DebugTools). `scripts/test-matrix.mjs` agrupa todos esses prefixos.
8. **DebugTools (desde a 02.1):** toda sprint que cria ou altera mecânica adiciona testes do registro (módulo/comando/parâmetro desbloqueado com handler real), do efeito no cenário experimental, da integridade e do replay (`docs/DEBUGTOOLS_TESTES.md`).
7. Rodar `pnpm lint` (0 problemas). Nova desativação por linha só com justificativa no código citando o KD/§10 e registro no inventário do §10.

## 8.1 DebugTools (Sprint 02.1)

| Arquivo | IDs | O que cobre |
|---|---|---|
| `tests/unit/debugtools.test.ts` | DBG-01..24, CLK-29..31 | registros (unicidade, referências, bloqueios com sprint/versão), validação do envelope e argumentos, contratos A/B/C, chaves proibidas, tolerâncias, relógio virtual e relógio visual (sem tocar o relógio do servidor) |
| `tests/integration/debugtools.test.ts` | DBG-I-01..42 | autorização no servidor (desativado, allowlist, somente leitura, `NODE_ENV`), isolamento entre usuários, cidades reais intactas, idempotência, revisão (409), limite de taxa, 413, cada grupo de comandos com efeito real, God Mode, snapshots/desfazer/refazer, exportação sem dados pessoais, importação com prévia, replay determinístico, regressão (JSON C) e desempenho (DBG-I-39: 2000 cidadãos, 365 dias, < 20 s, < 900 KB) |
| `tests/integration/active-scenario.test.tsx` | ASC-01..16 | cenário ativo integrado ao jogo: árvore real (GameProvider, HUD, F4, indicador, Gabinete) + route handlers reais; HUD/céu/vias seguem o cenário, pausa/velocidade, ações normais no cenário, cidade oficial intacta, múltiplas abas, requisições pendentes e ações automáticas |
| `tests/unit/activeScenario.test.ts` | ASU-01..07 | store da fonte ativa (`sourceNow`, reconciliação por revisão, escopo da aba) e diagnóstico de origem da integridade |
| `tests/unit/components/debugtools.dom.test.tsx` | UI-45..49 | F4 abre/fecha, módulos bloqueados, acesso negado, formulário gerado pelo registro e recusa local de argumento fora do intervalo |
| `tests/unit/trafficController.test.ts` | CID-T-01..17 | ciclo de vida dos deslocamentos (prompt 17): rotas internas, redes desconexas, um veículo por chave, confirmação pelo estado, espera após recusa, cancelamentos, limite, pausa e velocidade |
| `tests/integration/traffic-trips.test.ts` | CID-V-01..08 | controlador de tráfego real contra `/api/debug` (`traffic.completeTrips`) e `/api/cities` reais: cenário em branco jogável, ida e volta com pausa/avanço/retomada, histórico, validação, cidade oficial, replay; (prompt 18) cidadãos sem rota na cidade oficial (CID-V-07) e no cenário (CID-V-08): nunca em trânsito sem caminho, nova tentativa quando a rua é reaberta, viagem real e chegada |
| `tests/unit/commuteRoutes.test.ts` | CID-R-01..07 | (prompt 18) cidadãos sem rota: permanecem na origem, emprego preservado, nova tentativa por estágio, vários dias sem trânsito, servidor ⇔ cliente na verificação de rota, assinatura de infraestrutura, nenhum veículo sem rota |
| `tests/unit/debugtools-compat.test.ts` | DBG-26..29 | (prompt 18) tabela de compatibilidade do registro e validação por versão com arquivos reais 02.1.0/02.1.1/02.1.2 |
| `tests/integration/debugtools-compat.test.ts` | DBG-I-47..51 | (prompt 18) importação/replay/regressão/patch das três versões pela rota real; recusas; limite de 500 do registro de replay sem descarte silencioso |
| `tests/unit/components/replayLog.dom.test.tsx` | UI-50, UI-50b | (prompt 18) aviso do registro de replay nos painéis B/C |
| `tests/unit/components/inspectorHome.dom.test.tsx` | UI-51 | (prompt 19) Inspetor confere a moradia: HOME não é apresentado como residência válida |
| `tests/unit/components/cameraFocus.dom.test.ts` | UI-C-01..09 | foco e enquadramento com `PerspectiveCamera` e `OrbitControls` reais (three-stdlib), inércia real, regiões diferentes, navegação após o foco, recentralizar |

Detalhes e roteiro de casos: `docs/DEBUGTOOLS_TESTES.md`.

## 9. Cobertura

Baseline medida (`pnpm test:coverage`, unit + integration, V8), em 2026-12-04:

| Escopo | Linhas | Branches | Funções | Statements |
|---|---|---|---|---|
| **Total incluído** (`lib`, `app/api`, `services`, `hooks`, `components`, `types`) | 34,86% | 29,65% | 26,39% | 33,88% |
| `lib/game/` (regras) | 90,80% | 81,26% | 89,54% | 89,95% |

Por arquivo crítico (linhas / branches): `server.ts` 90,36 / 82,01 · `economy.ts` 96,51 / 88,37 · `clock.ts` 100 / 100 · `grid.ts` 100 / 100 · `traffic.ts` 90,47 / 73,21 · `utilityNetwork.ts` 88,09 / 70,58 · `roadAutoTile.ts` 77,92 / 76,38 · `citizens.ts` 92,59 / 87,5 · `time.ts` 90,47 / 50 · `lib/api/client.ts` 100 / 91,3 · `lib/firebase/admin.ts` 88 / 76,92 · rotas: cities 90,9 / 70, actions 88,88 / 25, profile 90,9 / 73,91.

Não cobertos (0%): componentes 3D (`components/game/*`, WebGL), `hooks/useGame.tsx`, `hooks/useAuth.tsx`, `MayorPanel` (exercitado só pela suíte de regressões, que fica fora da medição para não misturar defeitos com cobertura), `lib/firebase/auth.ts`/`config.ts` (SDK cliente), `lib/game/performance/`.

Sem thresholds na Sprint 00. **Proposta P-05** (a partir da Sprint 01, só subir): não reduzir a cobertura de linhas/branches de `server.ts`, `economy.ts`, `clock.ts`, `utilityNetwork.ts`, `traffic.ts` e das rotas `app/api`; meta gradual de branches ≥ 85% em `server.ts`/`economy.ts` até a Sprint 16. Cobertura não substitui assertivas de comportamento.

### 9.1 Cobertura após a Sprint 00.1 (mesmo comando, mesmos critérios)

| Escopo | Linhas | Branches | Funções | Statements |
|---|---|---|---|---|
| **Total incluído** | 34,86% → **39,79%** | 29,65% → **37,48%** | 26,39% → **31,27%** | 33,88% → **38,96%** |
| `lib/game/` (regras, sem `performance/`) | 90,80% → **92,82%** | 81,26% → **85,60%** | 89,54% → **92,00%** | 89,95% → **91,85%** |

Por arquivo (linhas / branches, antes → depois): `server.ts` 90,36/82,01 → 93,18/85,5 · `validation.ts` (novo) 98,93/95,2 · `utilityNetwork.ts` 88,09/70,58 → 90,24/100 · `admin.ts` 88/76,92 → 93,93/86,95 · `emulator.ts` (novo) 100/100 · rotas: cities 90,9/70 → 96,29/88 · actions 88,88/25 → 100/90 · profile 90,9/73,91 → 90,9/89,65. **Nenhuma métrica caiu.** Remedida na validação final da 00.1 (315/315 testes, incluindo o RUL-07): totais idênticos (linhas 39,79%, branches 37,48%, funções 31,27%, statements 38,96%). `lib/firebase/auth.ts` passou de 0 para 31,25% de linhas (o restante é login com Google/popup, sem teste automatizado; o fluxo anônimo e a ponte P-03 são exercitados de verdade pelo projeto `auth-emulator`, que fica fora da medição por depender do emulador).

## 10. Lint

`eslint.config.mjs` (ESLint 9.39.5, flat config; C-8 explica por que não a 10). Conjuntos ativos:

| Bloco | Conteúdo |
|---|---|
| `@eslint/js` recommended | erros de programação da linguagem (`no-undef` delegado ao TypeScript) |
| `eslint-config-next` core-web-vitals + typescript | Next.js, React, React Hooks 7 (incl. regras do React Compiler), jsx-a11y, import, typescript-eslint |
| Regras tipadas (`projectService`) | `no-floating-promises`, `no-misused-promises`, `await-thenable`, `no-unnecessary-type-assertion`, `no-explicit-any`, `ban-ts-comment` (só `@ts-expect-error` com descrição), `no-unused-vars` (prefixo `_` permitido), `consistent-type-imports` |
| Qualidade/segurança | `no-eval`, `no-implied-eval`, `no-new-func`, `no-script-url`, `no-proto`, `no-extend-native`, `no-caller`, `no-debugger`, `no-var`, `prefer-const`, `eqeqeq`, `no-self-compare`, `no-unmodified-loop-condition`, `no-unreachable-loop`, `no-promise-executor-return`, `no-constructor-return`, `import/no-duplicates`, `react/jsx-no-target-blank`, `react/no-danger`, `react/jsx-no-script-url` |
| Ambientes | Node em `scripts/`, configs e `tests/`; CommonJS só em `*.cjs`; arquivos JS sem regras tipadas |

**Nenhuma regra desativada ou rebaixada globalmente.** Ignorados só artefatos gerados (`.next`, `node_modules`, `coverage`, relatórios do Playwright, `next-env.d.ts`, `public`).

Resultado: 67 problemas na primeira execução → **0**. As correções foram reais: imports/variáveis mortos, dependências de hooks, `useMemo` manual que o React Compiler não preservava (`BuildMenu`), estado derivado no lugar de `setState` em efeito (`useGameClock`, `GameHUD`) e um hook condicional real (`TileInspector`, **KD-21**).

### Inventário de desativações por linha

| Arquivo(linha) | Regra | Origem | Justificativa |
|---|---|---|---|
| `hooks/useAuth.tsx(44)` | `react-hooks/set-state-in-effect` | Sprint 00.1 | Leitura do convidado no `localStorage` só após montar; no inicializador do `useState` causaria divergência de hidratação SSR. Sincronização única com sistema externo |
| `hooks/useGame.tsx(298)` | `react-hooks/set-state-in-effect` | Sprint 00.1 | Busca inicial da cidade (sistema externo). `load` também serve ao `reload` e marca "loading" de forma síncrona; reescrever com Suspense/`use` é refatoração fora do escopo |
| `components/game/TrafficSystem.tsx(363)` | `react-hooks/exhaustive-deps` | **preexistente** (HEAD) | Loop de tráfego reinicia só quando malha/destinos mudam (comentário original) |
| `components/hud/TopBar.tsx(54)` | `@next/next/no-img-element` | **preexistente** (HEAD) | Avatar externo do Google (`photoURL`) |

## 11. CI

`.github/workflows/ci.yml` (proposta, **não publicada**): jobs independentes `typecheck`, `lint`, `tests` (`test:coverage` + `test:regression` + `test:runner-canary`, com artefato de cobertura), `build` (com P-02, valida tipos), `e2e-chromium`, `e2e-webkit`, `auth-emulator` (novo na 00.1), `emulator` (Temurin 21 via `setup-java`, cache do jar, EMU-01..16) e `ci-ok` (agregador `if: always()`: reprova se algum job terminar em failure, cancelled ou skipped; é o único check a marcar como obrigatório). pnpm fixado em 9.15.9. Todos usam `pnpm install --frozen-lockfile`; nenhum usa `continue-on-error`; permissão `contents: read`; sem secrets. Localmente, `pnpm test:ci` executa typecheck → lint → test:coverage → test:regression → build e só aprova se todas passarem.

Fora do gate por depender de infraestrutura: E2E-10 (fluxo completo com emulador) — o comando está no §5, mas não há job até ele ser executado ao menos uma vez com sucesso.

## 12. Invariantes planejadas (📋 proposto — nenhum destes testes existe)

Testes a criar nas sprints indicadas. Os IDs são **propostos** e só entram na matriz (`pnpm test:matrix`) quando o teste existir. A lista detalhada de testes por sprint está no §11 de cada `docs/sprints/SPRINT_<n>.md`.

| ID proposto | Invariante | Sprint |
|---|---|---|
| INV-01 | Um cidadão não existe em dois lugares ao mesmo tempo | 00.4/21 |
| INV-02 | Um bem não tem dois donos incompatíveis | 25 |
| INV-03 | Dinheiro não é criado nem destruído sem justificativa: Σ saldos + Σ saídas externas = Σ inicial + Σ entradas externas | 25 |
| INV-04 | Tesouro ≠ patrimônio do prefeito ≠ cidadão ≠ empresa ≠ instituição | 25 |
| INV-05 | Toda transação tem origem, destino, valor, motivo e timestamp | 25 |
| INV-06 | Acusação ≠ condenação; prisão exige um processo (estado) compatível | 30/31 |
| INV-07 | Ação ilegal tem consequência registrada e possibilidade de investigação | 32 |
| INV-08 | Regime muda só por transição válida | 36 |
| INV-09 | Necessidades evoluem de forma determinística por taxa e timestamp | 24 |
| INV-10 | Cidadão ausente é reconciliado de forma determinística (mesmo resultado em uma ou N reconciliações) | 00.4/24 |
| INV-11 | Simulação offline é idempotente | 00.4 |
| INV-12 | Repetir um comando não duplica o efeito (`command_id`) | 00.3/00.4 |
| INV-13 | Interior procedural é estável para a mesma semente e versão do gerador | 22 |
| INV-14 | Móvel não sobrepõe outro, porta ou passagem | 23 |
| INV-15 | Câmera, LOD e chunk carregado não alteram resultados autoritativos | 00.4/17.2/17.3 |
| INV-16 | Mudar o modo (prefeito ↔ cidadão) não duplica cidadão nem patrimônio | 21 |
| INV-17 | Dinheiro em centavos inteiros sem perda: paridade com a Sprint 01 (`computeBudget`) após a migração | 00.3 |
| INV-18 | Compra de chunk é atômica e idempotente; território conectado por vizinhança | 17.1 |
| INV-19 | Terreno contínuo entre chunks (mesmas alturas nas bordas compartilhadas) | 17 |
| INV-20 | Save legado 32 × 32 abre idêntico após cada migração (coordenadas preservadas) | 00.3/17 |
| BRG-T-01 | Ônibus, caminhão e veículo de serviço calculam rota que atravessa ponte | 06/12 |
| BRG-T-02 | Colocar ponto, terminal ou estação sobre `BRIDGE` → rejeitado | 12 |
| BRG-T-03 | Ponte não gera cobertura de transporte | 07/12 |
| BRG-T-04 | Ponte entra uma vez na manutenção (`roads`) e não entra em `transit` | 07 |
| TAX-C-01 | Imposto de 100% produz efeito social (emigração, opinião ou greve) sem quebrar o jogo | 03/13/38 |
| OFF-01 | Ausência de até 24 h reais: lançamentos financeiros iguais aos do online (paridade com ECO-13) | 00.4 |
| OFF-02 | Ausência acima de 24 h reais: receitas e despesas lançadas por exatamente 24 h (2.880 ticks), sem piso negativo e sem apagar dívida (D-03) | 00.4 |
| OFF-03 | Várias execuções do agendador durante uma ausência não multiplicam o limite, e repetir a reconciliação não gera recobrança | 00.4 |
| OFF-04 | Desgaste: ausência acima de 24 h soma exatamente o desgaste de 24 h. O acumulado anterior é preservado. Relógio e dia/noite inalterados (D-10) | 00.4 |
| OFF-05 | Desgaste: GETs repetidos, reconexão e duas abas concorrentes não aplicam o mesmo intervalo duas vezes | 00.4 (KD-06 antecipado, D-13) |
| OFF-06 | Equivalência entre frequências de requisição: para a mesma sequência de atividade e ausência, o resultado (finanças e desgaste) é igual com qualquer quantidade de requisições automáticas intermediárias (D-15) | 00.4 |
| OFF-07 | Polling, reconexão, GET de recarga e ações automáticas (`SYNC_TIME_STAGE`, `OCCUPY`, `ARRIVE_*`) não encerram a ausência; a soma processada numa ausência não passa de 24 h (D-15) | 00.4 |
| PBK-01 | `PERSISTENCE_BACKEND` = `firebase` ou `postgresql` seleciona um único adaptador; valor inválido ou ausente com o PostgreSQL previsto gera falha explícita, sem fallback (D-16) | 00.3 |

Cenários de benchmark (1, 4, 9, 25, 49 e 100 chunks): `docs/PLANO_ESCALABILIDADE.md` §5.

