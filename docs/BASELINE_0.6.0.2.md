# Baseline 0.6.0.2

> Sprint 00. Registra o estado **medido** do repositório antes de qualquer correção. Toda afirmação aqui tem comando ou teste correspondente.
> As §1–§8 são o **histórico da Sprint 00** e não foram reescritas. O estado após a **Sprint 00.1** (correções, novos números e controle atualizado dos KD) está na **§9**.

## 1. Identificação

| Item | Valor |
|---|---|
| Commit analisado (HEAD) | `986e8cbd448412105d475e947b73c0e4a5a5c802` — "v0.6.0.2 baseline with initial sprints and roadmap + docs" (único commit) |
| Snapshot de referência do planejamento | `6e7936e3d6726aabb32afbb6e7991d10c589a3d5` — **ausente** do histórico local (O-19). O HEAD contém os mesmos arquivos citados em `docs/ROADMAP.md`; as evidências do ROADMAP foram reconferidas no HEAD |
| Árvore no início | limpa (`git status` sem alterações) |
| Branch de trabalho | `arena/f632fb0c-polycity` (transporte), integrada em `newArena`, a branch oficial de desenvolvimento |
| Versão declarada | `package.json` `"my-project"` `0.1.0`; "0.6.0.2" só existe no planejamento (O-01) |

## 2. Ambiente da medição

| Item | Valor |
|---|---|
| SO | Debian 12 (bookworm), Linux 6.1 x86_64, 2 vCPU (sandbox) |
| Node / npm / pnpm | v22.22.3 / 10.9.8 / 9.15.9 |
| Rede | só registry npm e GitHub. **Sem** `fonts.googleapis.com` e **sem** CDN do Playwright |
| Java | ausente (Firebase Emulator não executável) |
| Navegador | Chromium 158 obtido via pacote npm `@sparticuz/chromium`, extraído **fora do repositório** (`/tmp`), apenas como contorno de ambiente; WebKit indisponível |
| Gerenciador vigente | **pnpm** (`pnpm-lock.yaml` + `pnpm.overrides` em `package.json`); `package-lock.json` também versionado e sincronizado no HEAD |

## 3. Resultados brutos no HEAD (antes de qualquer alteração)

| Comando | Exit | Resultado |
|---|---|---|
| `pnpm install --frozen-lockfile` | 0 | ok |
| `npx tsc --noEmit -p tsconfig.json` | **2** | **22 erros** (lista em §3.1) |
| `pnpm lint` (`eslint .`) | **1** | `sh: 1: eslint: not found`. ESLint não está nas dependências e não há configuração |
| `pnpm build` | **1** | `Failed to fetch Inter from Google Fonts` (`next/font/google` sem rede). Ambiental |
| `NEXT_FONT_GOOGLE_MOCKED_RESPONSES=… pnpm build` (fontes mockadas) | 0 | compila; "Skipping validation of types" (`ignoreBuildErrors`) |
| testes | — | não existiam (sem runner, sem arquivos de teste) |

### 3.1 Erros de typecheck preexistentes (22) — 🐞 KD-15
| Arquivo(linha) | Código | Resumo | Sprint provável |
|---|---|---|---|
| `components/game/CityScene.tsx(361)` | TS2345 | `setPreviewZone(null)` em estado não anulável. **Ligado à hipótese do "primeiro clique" da Sprint 04** | 04 |
| `components/game/PerformanceMonitor.ts(25)` | TS2345 | `WebGLInfo` incompatível | 05/16 |
| `components/game/SelectionIndicator.tsx(104…140)` ×9 | TS2503 | namespace `THREE` não importado | 01 (gate) |
| `components/hud/ToolBar.tsx(147,164,181,198)` ×4 | TS2367 | comparações impossíveis de modo de ferramenta (`TERRAIN_EDIT`, `ZONING`, `EDIT`, `DEMOLISH`): botões que nunca ficam "ativos" | 04/05 |
| `lib/game/economy.ts(34)` | TS2322 | `DEFAULT_PRICES` `as const` incompatível com `EconomyPrices` | 01 |
| `lib/game/economy.ts(104)` | TS2740 | `CitizenOpinion` sem 6 dimensões (= KD-04) | 13 |
| `lib/game/economy.ts(190)` | TS2741 | `deriveState` não devolve `citizens` | 01 |
| `lib/game/server.ts(299,300,303)` | TS2322 | `number` → `never` em `sanitizePolicy` | 01 |
| `lib/game/server.ts(1018)` | TS2322 | `null` em `message?: string` | 01 |

Após a Sprint 00, `pnpm typecheck` continua com **exatamente os mesmos 22 erros** (diff vazio contra o log do HEAD). Os arquivos de teste, scripts e configs novos não introduzem erro.

## 4. Resultados após a infraestrutura da Sprint 00

| Comando | Exit | Resultado |
|---|---|---|
| `pnpm test:unit` | 0 | 9 arquivos, **116/116** aprovados |
| `pnpm test:integration` | 0 | 6 arquivos, **71/71** aprovados |
| `pnpm test:regression` | 0 | 3 arquivos, **18 evidências aprovadas + 18 "expected fail"** (36) |
| `pnpm test` | 0 | 18 arquivos, 205 aprovados + 18 expected fail (223) |
| `pnpm test:coverage` | 0 | 15 arquivos, 187/187; cobertura em `docs/TESTES.md` §9 |
| `pnpm test:runner-canary` | 0 | o Vitest **falhou (exit 1)** com `expect(1).toBe(2)`, como exigido; arquivo temporário removido |
| demonstração `it.fails` com defeito "corrigido" (arquivo temporário, removido) | 1 | `Error: Expect test to fail` → a promoção é obrigatória |
| `pnpm test:emulator` (sem emulador) | 1 | guarda aborta: `projectId "" não é demo-*`. Com `polycity-prod` ou host `firestore.googleapis.com` também aborta |
| `pnpm build:offline` | 0 | build de produção completo (8 rotas) |
| `pnpm test:e2e` (Chromium 158 do sandbox, build offline) | 0 | **12 aprovados**, 3 pulados (E2E-10 requer emulador) |
| `pnpm typecheck` | 2 | os mesmos 22 erros do HEAD (KD-15) |
| `pnpm lint` | 1 | inalterado (KD-16) |
| `pnpm test:ci` | 1 (esperado) | reprova em typecheck e lint (KD-15, KD-16) |
| `pnpm test:emulator` (com emulador) / `test:e2e:webkit` / `test:e2e:emulator` | — | **não executados** (sem Java / sem WebKit) |

## 5. Defeitos conhecidos (`KD-xx`) — registro original da Sprint 00

> Estado atual de cada KD (severidade, status, teste promovido): §9.4. A coluna "Sprint" abaixo é a proposta **original** da Sprint 00. A sprint de destino vigente foi definida na consolidação da baseline (§9.4 e §10).

Cada KD tem **evidência** (`it`) e **regra desejada** (`it.fails`) em `tests/regression/pending/`, exceto KD-15/16, que são de ferramenta e aparecem no gate (`test:ci`) e na CI.

| ID | Defeito (comportamento atual) | Evidência medida | Teste | Sprint |
|---|---|---|---|---|
| KD-01 | Relógio perde 1 min em fronteiras exatas de segundo (ponto flutuante + `floor`) | 21 000 ms → 20 min; 539 de 4321 amostras em 3 dias | `pure-logic.test.ts` | 01 |
| KD-02 | Gabinete prevê arrecadação contando casas vagas | servidor $18 × Gabinete $36 (1 ocupada + 1 vaga, 50%) | `ui.dom.test.tsx` | 01 |
| KD-03 | Spawn (`findVacantConnectedHouses`) ignora energia/água; o servidor recusa `OCCUPY` | casa sem utilidades listada como destino | `pure-logic.test.ts` | 03 |
| KD-04 | `calculateCitizenOpinion` devolve 6 das 12 dimensões | chaves retornadas: economy, government, housing, score, services, taxes | `pure-logic.test.ts` | 13 |
| KD-05 | Ações concorrentes perdem escrita (sem transação) | 2 `BUILD` paralelos → 2 sucessos, 1 casa, 1 débito | `server.test.ts` | 01 (proposta; transversal) |
| KD-06 | Desgaste de vias depende do padrão de acesso (só no GET, âncora `lastTickAt`) | dia 20: 40 (só GET) × 20 (ação no dia 10) | `server.test.ts` | ~~07~~ → **00.4** (D-13) |
| KD-07 | `BUILD` com tipo desconhecido → HTTP 500 | `Cannot read properties of undefined (reading 'cost')` | `server.test.ts` | transversal (validação) |
| KD-08 | Coordenadas string aceitas e persistidas (sobreposição) | SHOP com `x:"3"` sobre casa em (3,3) | `server.test.ts` | transversal |
| KD-09 | Corpo não-JSON → 500 | status 500 | `server.test.ts` | transversal |
| KD-10 | Ação sem cidade criada → 500 (o GET dá 404) | status 500, nada gravado | `server.test.ts` | transversal |
| KD-11 | `DEMARCATE_REGION` aceita tiles fora do grid e alíquota 999 | região salva | `server.test.ts` | 04 |
| KD-12 | `MOVE` leva construção para água | casa movida para (6,6) água | `server.test.ts` | triagem (sem sprint no ROADMAP) |
| KD-13 | `/game` trata qualquer erro de carga como "cidade não criada" | 500 abre o modal de criação | `ui.dom.test.tsx` | triagem |
| KD-14 | Save com política sem `prices` e com cidadãos → 500 no GET | `reading 'salary'` | `server.test.ts` | 01 / 16 (migração) |
| KD-15 | 22 erros de typecheck mascarados por `ignoreBuildErrors` | §3.1 | `pnpm typecheck`, job CI | **bloqueio — decisão antes da 01** |
| KD-16 | Script `lint` sem ESLint | `eslint: not found` | `pnpm lint`, job CI | **bloqueio — decisão antes da 01** |
| KD-17 | Renomeação de perfil concorrente: 2 × 200 | `[200, 200]` | `server.test.ts` | 13 |
| KD-18 | `displayName` não-string → 500 | status 500 | `server.test.ts` | transversal |
| KD-19 | Mensagem do `MOVE` com U+FFFD ("construç����o") | `lib/game/server.ts:1137` | `server.test.ts` | 01 (trivial) |
| KD-20 | Criar cidade sobrescreve `users/{uid}` sem merge (apaga `isRenamed`) | 2ª renomeação aceita após criar cidade | `server.test.ts` | 13 |

"Transversal" = não há sprint dedicada no ROADMAP. **Decisão do responsável**: proposta de tratar KD-07/08/09/10/18 junto com o gate da Sprint 01 (validação de payload), sem mudar regra de jogo.

## 6. Observações (não são defeitos, ou não foram confirmadas)

| ID | Observação |
|---|---|
| O-01 | Versão 0.6.0.2 não aparece no código (`package.json` 0.1.0, nome `my-project`) |
| O-02 | JSDoc de `clock.ts` diverge do código: "20 minutos reais = 1 dia" (real: 24) e "20:00 → 05:59 em casa" (real: noite a partir de 18:00) |
| O-03 | `lib/game/time.ts` é legado: `gameTime` gravado, nunca lido; a fonte de verdade é `clock.ts` |
| O-04 | Conectividade ≠ capacidade: consumidor conectado conta mesmo com déficit (desenho atual, UTL-08) |
| O-05 | `<Analytics />` da Vercel responde 404 em `/_vercel/insights/script.js` fora da Vercel (visto no E2E) |
| O-06 | Predicado "via fechada" duplicado (`createRoadSet` × `utilityNetwork`); sem efeito observável hoje, porque o servidor grava `closed`/`roadCondition`/`maintenance.status` juntos. **A triagem inicial suspeitou de defeito; a análise descartou** |
| O-07 | Segmento `:cityId` das rotas é ignorado (a identidade vem do token) |
| O-08 | Orçamento é por tick de 30 s reais, mas o Gabinete rotula "/ mês". **Resolvida na Sprint 01**: valores por dia de jogo (24 min reais), 48 lançamentos de saldo/48 por dia; Gabinete rotula "/ dia" |
| O-09 | `jobs` soma todas as edificações; `population` só residências ocupadas. **Resolvida na Sprint 01**: o orçamento não usa mais vagas nominais (só trabalhadores efetivos) |
| O-10 | `MayorPanel`: `useMemo` de vagas depende só de `salary.MIDDLE` (possível valor obsoleto; não testado). **Sprint 01**: a dependência passou a ser a tabela `salary` inteira |
| O-11 | `.env.example`: `NODE_ENV=prodution` (erro de digitação) e sem `FIREBASE_PROJECT_ID`/`CLIENT_EMAIL`/`PRIVATE_KEY` |
| O-12 | `pnpm build` exige rede (Google Fonts). `pnpm build:offline` resolve para CI isolado |
| O-13 | `tsconfig.tsbuildinfo` e `next-env.d.ts` são versionados e reescritos por `next build` (revertidos ao fim da Sprint 00) |
| O-14 | Dois lockfiles; pnpm é o vigente |
| O-15 | Sem `firestore.rules`/`firebase.json` no repositório; regras publicadas em produção desconhecidas |
| O-16 | `deriveState` devolve `regions: []`; `docToState` sobrescreve com `doc.regions` |
| O-17 | `timeStage` nasce 0 (NIGHT) com relógio em 07:00 (DAY): a 1ª leitura registra uma "virada" |
| O-18 | Crash do "primeiro clique" de demarcação (Sprint 04) **não reproduzido**: exige WebGL + cidade autenticada. Indício estático: erro TS em `CityScene.tsx(361)` |
| O-19 | Hash de referência `6e7936e3…` ausente do histórico |
| O-20 | `SET_POLICY` parcial reinicia `economicModel`/`ideology` (POL-I-04, risco em `docs/API_E_SEGURANCA.md`) |

## 7. Matriz de regressões (resumo por área)

Detalhe caso a caso, com o resultado real: `docs/MATRIZ_DE_TESTES.md` (gerado por `pnpm test:matrix`).

| Área (Sprint 00 §5) | Casos | Arquivos | Situação | Pendências / KD |
|---|---|---|---|---|
| Relógio e tempo | 22 + KD-01 | `unit/clock`, `integration/economy-time`, `unit/catalog` (TIM-01) | ✅ | KD-01, O-02, O-03 |
| Economia | 29 + KD-02, KD-04 (Sprint 00); reescrita na Sprint 01 | `unit/economy`, `integration/economy-time`, `integration/economy-scenarios`, `unit/components/mayor-panel` | ✅ ($51 reproduzido no "antes", ECO-S-06) | KD-04 |
| Grid e construção | 39 + KD-07, 08, 12 | `unit/grid`, `unit/catalog`, `integration/construction` | ✅ | KD-07, KD-08, KD-12 |
| Vias e pontes | 17 + KD-06 | `unit/roads`, `integration/construction`, `integration/economy-time` | ✅ | KD-06; geometria visual de pontes só manual (Sprint 06) |
| Água/energia | 9 | `unit/utilityNetwork` | ✅ | O-04 |
| Cidadãos e tráfego | 27 + KD-03 | `unit/citizens-traffic`, `integration/citizens` | ✅ | KD-03 |
| Política e serviços | 6 | `unit/catalog`, `integration/economy-time` | ✅ | O-20 |
| API/persistência | 36 + KD-05, 09, 10, 11, 14, 17, 18, 19, 20 | `integration/auth-isolation`, `persistence`, `malformed`, `unit/apiClient` | ✅ (isolamento A/B, reload, save legado, concorrência) | vários KD |
| UI e navegador | 2 DOM + 12 E2E + KD-02, KD-13 (Sprint 00); Gabinete e /game em DOM na Sprint 01 | `unit/components/hud.dom`, `unit/components/mayor-panel.dom`, `unit/components/game-page.dom`, `tests/e2e/smoke` | ✅ smoke Chromium + mobile emulado | E2E-10 e WebKit não executados; O-18 |

## 8. Evidências e logs

Os logs brutos ficaram em `/tmp/baseline` no sandbox (fora do repositório e não persistidos). Os resultados relevantes estão transcritos nas §3–§4. Para reproduzir: `git checkout 986e8cb` e os comandos da §3 (ou da §4 no branch da Sprint 00).

## 9. Sprint 00.1 — saneamento técnico (estado atual)

### 9.1 Identificação
| Item | Valor |
|---|---|
| HEAD inicial | `986e8cbd448412105d475e947b73c0e4a5a5c802` (o mesmo da Sprint 00) |
| HEAD final | `986e8cbd448412105d475e947b73c0e4a5a5c802`: **nenhum commit** (sem autorização). Alterações das Sprints 00 e 00.1 na árvore de trabalho |
| Alterações pendentes no início | as da Sprint 00 (docs, testes, configs, lockfiles), todas preservadas |
| Hash do planejamento | `6e7936e3…` continua ausente (O-19). Referência usada: o HEAD real |
| Versão | inalterada (`package.json` `my-project` 0.1.0; baseline 0.6.0.2) |
| Ambiente | o mesmo da §2. Chromium 158 reextraído de `@sparticuz/chromium` em `/tmp`; `firebase-tools` 15.38.1 via `pnpm dlx`. Sem Java; sem WebKit; sem Google Fonts |

### 9.2 Comandos (execução da Sprint 00.1, 2026-12-04; valores atualizados pela validação final em §9.7)
| Comando | Exit | Resultado |
|---|---|---|
| `pnpm install --frozen-lockfile` | 0 | lockfile íntegro |
| `npm ci --dry-run --ignore-scripts` | 0 | `package-lock.json` sincronizado |
| `pnpm typecheck` | **0** | 0 erros (eram 22) |
| `pnpm lint` | **0** | 0 problemas (eram "eslint: not found") |
| `pnpm test` | 0 | 26 arquivos; **323 aprovados + 9 expected fail** (332); 0 falhos; 0 pulados |
| ↳ `--project unit` | 0 | 13 arquivos, 144/144 |
| ↳ `--project integration` | 0 | 10 arquivos, 170/170 |
| `pnpm test:regression` | 0 | 3 arquivos: 9 evidências + **9 expected fail** (eram 18 + 18) |
| `pnpm test:coverage` | 0 | 23 arquivos, 314/314; cobertura em `docs/TESTES.md` §9.1 (nenhuma métrica caiu) |
| `pnpm test:runner-canary` | 0 | o Vitest falhou (exit 1) com `expect(1).toBe(2)`, como exigido |
| `pnpm test:emulator:auth` | **0** | **4/4 contra o Auth Emulator real** (AEM-01..04) |
| `pnpm test:emulator` | 1 | `Could not spawn java -version`: **ambiental**, não executado |
| `pnpm build` | 1 | `Failed to fetch Inter from Google Fonts`: **ambiental** (igual à baseline) |
| `pnpm build:offline` | **0** | 8 rotas |
| `next build` com `ignoreBuildErrors: false` (temporário, revertido) | 0 | "Finished TypeScript": evidência para P-02 |
| `CI_GATE_BUILD=offline pnpm test:ci` | **0** | typecheck, lint, coverage, regression e build: **APROVADO** |
| `pnpm test:ci` (build com rede) | 1 | só a etapa build falha (Google Fonts, ambiental); demais PASS |
| `pnpm test:e2e` (Chromium 158, build offline) | **0** | **12 aprovados**, 3 pulados (E2E-10 × 3 viewports, motivo explícito) |
| `pnpm test:e2e:webkit` | 1 | `Executable doesn't exist … webkit-2388`: **ambiental** (CDN do Playwright bloqueado), não executado |
| `pnpm test:matrix` | 0 | `docs/MATRIZ_DE_TESTES.md`: 332 casos, 0 falhos |

### 9.3 Correções
| KD | Correção | Testes (IDs) | Discriminação contra o HEAD |
|---|---|---|---|
| KD-15 | 22 erros (tabela em `docs/sprints/SPRINT_00.1.md` §5) | `pnpm typecheck` | 22 erros no HEAD |
| KD-16 | ESLint 9 flat config (`docs/TESTES.md` §10) | `pnpm lint` | "eslint: not found" no HEAD |
| KD-05 | transação por requisição (`server.ts`) | CON-I-01..13, 15 | 13 de 16 casos executados de CON-I falham com `server.ts` e rotas do HEAD (recontagem da validação final, §9.7; o registro anterior "11 de 14" era impreciso) |
| KD-17 | renomeação em transação | CON-I-14 | `[200, 200]` no HEAD |
| KD-07/08/09/10/11/18 | `lib/game/validation.ts` + rotas | VAL-01..07, VAL-I-01..21 | it.fails originais falhavam; VAL-I-21 dá 500 com a rota do HEAD |
| KD-20 | `merge` + transação única | PRF-I-01..05, AEM-04 | 4 de 5 falham com o HEAD |
| KD-21 | `useGame` incondicional | UI-10, UI-11 | UI-10 falha com o HEAD |

### 9.4 Controle dos defeitos conhecidos (estado após a Sprint 02)

Severidade: **Alta** = perda/corrupção de dados ou gate bloqueado · **Média** = regra violada ou UX errada sem perda · **Baixa** = cosmético/erro tratado com código errado.

| ID | Defeito | Evidência | Severidade | Sprint de destino | Teste | Estado |
|---|---|---|---|---|---|---|
| KD-01 | Relógio perde 1 min em fronteiras de segundo | 539/4321 amostras | Baixa | **02** | CLK-14..16 (`unit/clock`) | ✅ corrigido (Sprint 02, aritmética inteira; aguardando validação da sprint) |
| KD-02 | Gabinete prevê arrecadação com casas vagas | $18 × $36 | Média | 01 | UI-20..22 (`unit/components/mayor-panel.dom`) | ✅ corrigido (Sprint 01) |
| KD-03 | Spawn ignora energia/água | casa sem utilidades listada | Média | 03 | `pure-logic.test.ts` (it.fails) | ⏳ aberto |
| KD-04 | Opinião com 6 de 12 dimensões | chaves retornadas | Baixa | 13 | `pure-logic.test.ts` (it.fails); tipo ajustado (C-2) | ⏳ aberto |
| KD-05 | *Lost update* em ações concorrentes | 2 BUILD → 1 casa | Alta | 00.1 | CON-I-01..13, 15 | ✅ corrigido |
| KD-06 | Desgaste de vias depende do padrão de acesso | 40 × 20 | Média | **00.4** (antecipado da 07, D-13) | `server.test.ts` (it.fails) | ⏳ aberto (fórmula preservada, C-11) |
| KD-07 | BUILD com tipo desconhecido → 500 | TypeError | Média | 00.1 | VAL-I-01, VAL-02 | ✅ corrigido |
| KD-08 | Coordenadas string persistidas | sobreposição | Alta | 00.1 | VAL-I-02, 05..07, 09, 16 | ✅ corrigido |
| KD-09 | Corpo não-JSON → 500 | status 500 | Baixa | 00.1 | VAL-I-03, VAL-I-21 | ✅ corrigido |
| KD-10 | Ação sem cidade → 500 | status 500 | Baixa | 00.1 | VAL-I-04 | ✅ corrigido |
| KD-11 | Região fora do grid / alíquota 999 | região salva | Média | 00.1 (validação); UX = 04 | VAL-I-11..14, VAL-05 | ✅ corrigido (validação) |
| KD-12 | MOVE ignora a regra de terreno do servidor (água/rocha) | casa em (6,6) água; MOVE→rocha 200 | Média | **03** (todas as construções: terreno, ocupação e conectividade; sem relevo da 0.8) | `server.test.ts` (it.fails) | ⏳ aberto (C-6); análise completa em `docs/sprints/SPRINT_00.1.md` §7.3 |
| KD-13 | Qualquer erro de carga abre a criação de cidade | 500/401 → modal; com KD-14, ciclo GET 500 → criar 500 | Média | **01** (com KD-14) | UI-30..34 (`unit/components/game-page.dom`), E2E-04 | ✅ corrigido (Sprint 01) |
| KD-14 | Save sem `prices` + cidadãos → 500 no GET | `reading 'salary'` | Alta | **01** | PER-06..08 (`integration/persistence`), ECO-32..35 | ✅ corrigido (Sprint 01, migração idempotente) |
| KD-15 | 22 erros de typecheck | §3.1 | Alta | 00.1 | `pnpm typecheck` | ✅ corrigido |
| KD-16 | Lint sem ESLint | `eslint: not found` | Média | 00.1 | `pnpm lint` | ✅ corrigido |
| KD-17 | Renomeação concorrente 2 × 200 | `[200, 200]` | Média | 00.1 (C-5) | CON-I-14 | ✅ corrigido |
| KD-18 | `displayName` não-string → 500 | status 500 | Baixa | 00.1 | VAL-I-18, VAL-I-19 | ✅ corrigido |
| KD-19 | Mensagem do MOVE com U+FFFD | `server.ts` | Baixa | **03** (com KD-12) | `server.test.ts` (it.fails) | ⏳ aberto (C-7) |
| KD-20 | Criar cidade apaga `isRenamed` | 2ª renomeação aceita | Média | 00.1 | PRF-I-01..05, AEM-04 | ✅ corrigido |
| KD-21 | `TileInspector` chama `useGame` condicionalmente (achado pelo lint; latente) | `rules-of-hooks` | Média | 00.1 (C-10) | UI-10, UI-11 | ✅ corrigido |
| KD-22 | `DEMOLISH` de residência ocupada deixa moradores órfãos (`homeBuildingId` inexistente; seguem empregados). Achado na 02.1 (cenário do proprietário: 4 órfãos de `b_bfdryauc`, 36 cidadãos × 32 habitantes). Prompt 15: save do proprietário com 32 órfãos (`b_bfdryauc` 4, `b_vkb4jw21` 24, `b_04jfnxw4` 4; 40 cidadãos × 8 habitantes). Efeitos verificados: órfãos retêm vagas de moradores reais, não geram veículos, travavam em `TO_WORK` (desde o prompt 18, sem rota — casa inexistente — ficam em `HOME`; o defeito em si continua aberto), zeram os impostos de renda e consumo correspondentes | casa (4 hab.) demolida → população 4 → 0, 4 cidadãos ficam, 4 `referentialIntegrity` | Média (dado inconsistente no save; sem perda) | **02.1** (antecipado da 03, prompt 21) | CID-I-30..40 (`integration/kd22-demolish`); reconciliação PER-R-01..10 | ✅ corrigido (DEMOLISH usa a regra do VACATE; reconciliação do save oficial pelo proprietário — `docs/RECONCILIACAO_KD22.md`) |

Resumo: **17 corrigidos** (KD-05, 07, 08, 09, 10, 11, 15, 16, 17, 18, 20, 21 na 00.1; KD-02, 13, 14 na Sprint 01; KD-01 na Sprint 02; KD-22 na 02.1, antecipado da 03) e **5 abertos** com `it.fails` intacto (KD-03, 04, 06, 12, 19).

### 9.5 Pendências de infraestrutura (não simuladas)
| Item | Motivo | Como executar |
|---|---|---|
| `pnpm test:emulator` (EMU-01..16: persistência, regras EMU-05..12, concorrência real EMU-13..16) | sem Java; JRE e jar do emulador só em hosts bloqueados | máquina com **Java 21** (`docs/VALIDACAO_LOCAL.md` §8.2) ou job `emulator` da CI |
| E2E-10 (fluxo completo) | depende do Firestore Emulator | `docs/VALIDACAO_LOCAL.md` §8.3 |
| WebKit (`test:e2e:webkit`) | CDN do Playwright bloqueado | `pnpm exec playwright install webkit` (Windows) / `--with-deps` (Linux): `docs/VALIDACAO_LOCAL.md` §8.4 |
| Safari em dispositivo real | não automatizável aqui. **WebKit automatizado ≠ Safari real** | roteiro manual §9.6 |
| `pnpm build` com Google Fonts | sem rede para fonts.googleapis.com | qualquer máquina com internet / job `build` |
| Cena 3D (WebGL) | sem comparação visual automatizada | roteiro manual §9.6 |

### 9.6 Roteiro de validação manual (Sprint 00.1)
> Atualizado na validação final. A parte automatizada em Windows está em `docs/VALIDACAO_LOCAL.md`. Toda validação usa **apenas** o emulador e `demo-polycity`, nunca um projeto Firebase real.

1. `pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm test` → exits 0, 0, 0, 0; `pnpm test` com **324 aprovados + 9 expected fail (333)**.
2. `CI_GATE_BUILD=offline pnpm test:ci` (ou `pnpm test:ci` com internet) → "APROVADO".
3. `pnpm test:emulator:auth` → 4/4. Com **Java 21**: `pnpm test:emulator` → EMU-01..16 (primeira execução real; relatar o resultado).
4. Guarda de produção (com um nome de projeto **fictício** não-demo): `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 NEXT_PUBLIC_FIREBASE_PROJECT_ID=projeto-ficticio pnpm dev` → o login deve **falhar** com erro de guarda, sem contatar o emulador. No servidor, `FIREBASE_AUTH_EMULATOR_HOST` com projeto não-demo → rotas respondem 401.
5. Jogo manual **no Firebase Emulator** (`demo-polycity`, `docs/VALIDACAO_LOCAL.md` §8.5). Nenhum projeto real:
   a. JOGAR como convidado → criar cidade → HUD com $5.000 e relógio "Dia 1 07:00".
   b. Construir via, casa, usina e caixa d'água; demolir uma construção e conferir o reembolso.
   c. **Concorrência**: abrir a cidade em duas abas e construir em tiles diferentes quase ao mesmo tempo → recarregar: as duas construções e os dois débitos devem existir.
   d. Gabinete: alterar a alíquota, "Salvar políticas", recarregar → valor mantido.
   e. Perfil: renomear uma vez (OK) e tentar de novo (recusado). Em conta nova: renomear **antes** de criar a cidade, criar, tentar renomear de novo → recusado (KD-20).
   f. Inspector de tile (selecionar construção/tile várias vezes, trocar de ferramenta) sem erro "Rendered more hooks" no console (KD-21).
   g. DevTools: enviar `fetch('/api/cities/me/actions', …)` com corpo inválido (ex.: `{"type":"BUILD","buildingType":"UFO","x":1,"z":1,"rotation":0}`) e com JSON quebrado → 400, saldo inalterado.
6. Mobile: DevTools iPhone 12 Pro retrato/paisagem e, se possível, **Safari real** (registrar separadamente do WebKit).
7. Registrar o resultado em `docs/PROGRESSO.md`. A sprint de destino de todos os KD foi definida na consolidação (§10), e o commit/push foi autorizado. Falta decidir a publicação do workflow. P-02 foi aplicada. P-04 foi encerrada: as regras são idênticas às de produção e não há nada a publicar.

### 9.7 Validação final da Sprint 00.1 (2026-12-04)

Detalhes completos em `docs/sprints/SPRINT_00.1.md` §7.

**Executado** (exit 0, salvo indicação):

| Comando | Resultado |
|---|---|
| `pnpm typecheck` | 0 erros |
| `pnpm lint` | 0 problemas |
| `pnpm test` | 26 arquivos; **324 aprovados + 9 expected fail = 333** (unit 145, integração 170, regressão 9 + 9) |
| `pnpm test:coverage` | 315/315; linhas 39,79%, branches 37,48% (sem queda) |
| `pnpm build:offline` | exit 0 **com checagem de tipos** (P-02) |
| `CI_GATE_BUILD=offline pnpm test:ci` | APROVADO |
| `pnpm test:matrix` | 333 casos |
| `pnpm test:runner-canary` | OK |
| `pnpm test:emulator:auth` | 4/4 |
| `pnpm test:emulator` | exit 1, ambiental (sem Java): **não executado** |

**Decisões e mudanças:**

- **P-02 aplicada.** `ignoreBuildErrors` foi removido, sem alternativa que ignore
  tipos. Um arquivo com erro de tipo faz o build sair com exit 1.
- **P-04 encerrada como desnecessária.** `firestore.rules` é idêntico às regras de
  produção (deny-all; só comentários diferem). O RUL-07 protege contra divergência.
  O controle de acesso é do backend (Admin SDK).
- **KD-12 e KD-13** foram analisados individualmente e **não corrigidos**. Severidade
  média nos dois; sprint de destino proposta: 01.
- **Concorrência:** 15 IDs em 16 casos. Contra o HEAD, 13/16 falham. Os EMU-13..16
  (transações reais) foram escritos e estão pendentes de Java.
- **CI revisada:**
  - Temurin 21;
  - pnpm 9.15.9 fixado;
  - novo job agregador `ci-ok`, que reprova em failure, cancelled ou skipped;
  - continua sem `continue-on-error`;
  - não publicada.
- **Validação local:**
  - criado `docs/VALIDACAO_LOCAL.md` (Windows/PowerShell);
  - scripts de infraestrutura compatíveis com Windows;
  - RUL-* aceitam CRLF.
- Instabilidade do dado de teste corrigida no AEM-02 (e, preventivamente, no EMU-02):
  coordenada fixa em terreno derivado de uid aleatório (~9% de falha). Agora usa
  tile construível; asserções inalteradas (`docs/sprints/SPRINT_00.1.md` §7.11).
- Pendências: §9.5. O E2E smoke não foi reexecutado nesta rodada (último:
  12/3 pulados). WebKit, Safari real, `pnpm build` com rede e o visual 3D continuam
  pendentes.

## 10. Consolidação da baseline (Sprints 00 + 00.1)

O proprietário aprovou tecnicamente os itens executados:

- remoção do `ignoreBuildErrors`;
- TypeScript e ESLint sem erros;
- 324 testes aprovados e 9 falhas esperadas catalogadas;
- gate de CI local offline;
- correções da infraestrutura de testes para Windows;
- correção dos testes instáveis;
- preservação das regras deny-all;
- encerramento da P-04.

**Distribuição dos defeitos remanescentes** (definida pelo proprietário; nenhum foi
corrigido):

| Sprint | KD |
|---|---|
| 01 | KD-02, KD-13, KD-14 |
| 02 | KD-01 (✅ corrigido na Sprint 02) |
| 03 | KD-03, KD-12 (todas as construções: terreno, ocupação e conectividade; sem antecipar o relevo da 0.8), KD-19 |
| ~~07~~ → **00.4** | KD-06 (antecipado pelo proprietário em 2026-12-14, D-13) |
| 13 | KD-04 |

Os arquivos `docs/ROADMAP.md`, `docs/sprints/SPRINT_01/02/03/07/13.md`, os rótulos dos
`describe` em `tests/regression/pending/` e `docs/MATRIZ_DE_TESTES.md` registram essa
distribuição.

**Pendente até a validação local do proprietário** (`docs/VALIDACAO_LOCAL.md`;
resultados ainda não apresentados):

- `pnpm test:emulator` (EMU-01..16);
- E2E-10;
- `pnpm test:e2e:webkit`;
- Safari real;
- `pnpm build` com Google Fonts;
- validação visual e manual do jogo.

A versão continua **0.6.0.2** (`package.json` 0.1.0). Resumo consolidado em
`docs/sprints/CHECKPOINT_00_00.1.md`.

