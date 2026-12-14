# Sprint 00.1 — Saneamento técnico e consolidação da baseline

Leia `docs/PROMPT_MESTRE.md`, `docs/ROADMAP.md`, os documentos técnicos de `docs/` (BASELINE_0.6.0.2, ARQUITETURA, MODELO_DE_DADOS, API_E_SEGURANCA, TESTES, MATRIZ_DE_TESTES, PROGRESSO, CHANGELOG) e `docs/sprints/SPRINT_00.md`. Execute **somente** a Sprint 00.1. Não iniciar a Sprint 01. Sem commit, push, merge, deploy ou publicação de regras do Firebase sem autorização expressa.

## 1. Contexto
A Sprint 00 foi aprovada parcialmente. O encerramento depende de resolver os bloqueios do relatório: KD-15 (typecheck), KD-16 (lint), KD-05 (concorrência), validação de entrada (KD-07..KD-11, KD-18), perfil (KD-20), autenticação local no emulador (P-03), regras do Firestore (P-04), E2E ampliado, controle dos KD e CI.

## 2. Requisitos

### 2.1 Preservação da baseline
- Preservar todos os testes, documentos e funcionalidades da Sprint 00. Não descartar alterações não commitadas.
- Registrar o HEAD real e as alterações pendentes. Usar o HEAD real como referência e documentar a divergência com o hash do planejamento (`6e7936e3…`).
- Manter a versão 0.6.0.2 (`package.json` 0.1.0 inalterado). Sem refatorações generalizadas nem mudanças de gameplay fora do escopo.

### 2.2 KD-15 — TypeScript
- Corrigir os 22 erros. Para cada um: arquivo/linha, causa raiz, correção, impacto funcional e teste de regressão (quando aplicável).
- Proibido: `any` indiscriminado, `@ts-ignore`, `@ts-nocheck`, desativar verificações, excluir arquivos do typecheck.
- Se a correção exigir mudança relevante de gameplay, documentar o conflito **antes** (seção 4).
- `pnpm typecheck` → exit 0.

### 2.3 KD-16 — ESLint
- Instalar e configurar o ESLint com versões compatíveis: TypeScript, React, React Hooks, Next.js, importações e variáveis não usadas, erros de programação, regras de segurança e qualidade.
- Não desativar regras globalmente só para obter verde. Corrigir os erros reais. Avisos que exijam refatoração extensa devem ser justificados e registrados.
- `pnpm lint` → exit 0.

### 2.4 KD-05 — Concorrência e atomicidade
- Auditar todos os caminhos de escrita de `lib/game/server.ts` (carregamento, sincronização temporal, construção, demolição, ocupação, movimentação, políticas, regiões).
- Usar transações do Firestore, mantendo o servidor como fonte autoritativa.
- Garantir: atomicidade entre dinheiro e construções; nenhuma sobrescrita concorrente; nenhuma ocupação duplicada; nenhuma cobrança duplicada; ticks consistentes; isolamento entre cidades e usuários; segurança na repetição automática de transações, sem efeitos colaterais duplicados.
- Não aceitar solução que dependa só do estado local do navegador.
- Criar testes concorrentes reproduzíveis e promover os `it.fails` correspondentes a testes normais.

### 2.5 Validação de entrada (KD-07..KD-11, KD-18)
- Auditar todas as ações. Validar, quando aplicável: tipo de construção, coordenadas inteiras, limites do mapa, tipo de terreno, rotação, identificadores, estrutura do payload, JSON inválido, regiões e tiles, valores financeiros, alíquotas, níveis de financiamento, NaN/Infinity e propriedade da cidade.
- Requisição inválida não pode corromper estado, cobrar indevidamente nem gerar erro interno evitável.
- Testes para entradas válidas, inválidas, maliciosas e casos de fronteira.

### 2.6 KD-20 — Perfil
- Criar a cidade deve preservar os atributos existentes do perfil e a restrição de renomeação. Incluir testes de regressão.

### 2.7 P-03 — Emulador e autenticação local
- Ajuste restrito a teste/desenvolvimento, com o projeto `demo-polycity`. Bloquear acesso acidental à produção.
- Autenticação de produção preservada integralmente. Nenhum bypass em produção. Nenhuma credencial real.
- Executar os testes do emulador se o ambiente permitir. Sem Java, documentar os comandos exatos e manter a validação como **pendente**.

### 2.8 P-04 — Regras do Firestore
- Auditar a proposta contra a arquitetura e testar: acesso sem autenticação, acesso entre usuários, leitura e escrita indevidas, manipulação de recursos pelo cliente e operações legítimas. **Não publicar.**

### 2.9 E2E
- Cobrir, se houver infraestrutura: autenticação, criação de cidade, HUD, construção e demolição, Gabinete, alteração e persistência de políticas, recarga, desktop e mobile (retrato e paisagem).
- Não declarar aprovado um cenário que não foi executado. Distinguir WebKit automatizado de Safari em dispositivo real.

### 2.10 Controle dos KD
- Cada um dos 20 KD deve ter: ID, evidência, severidade, sprint de destino, teste (ou justificativa da ausência) e estado.
- Defeitos de economia, iluminação, migração, zoneamento, mobile, pontes e manutenção ficam nas sprints planejadas.
- Não enfraquecer `it.fails`. Ao corrigir um defeito, promover o teste e atualizar a rastreabilidade.

### 2.11 CI
- Revisar o workflow para que falhas reais bloqueiem a aprovação: lockfile congelado, typecheck, lint, unit, integração, regressão, cobertura, build, E2E e emulador conforme a infraestrutura.
- pnpm continua como gerenciador principal. Não atualizar dependências de produção sem justificativa. Não publicar o workflow.

### 2.12 Documentação
- Atualizar ARQUITETURA, MODELO_DE_DADOS, API_E_SEGURANCA, TESTES, BASELINE_0.6.0.2, MATRIZ_DE_TESTES, ROADMAP, PROGRESSO, CHANGELOG e README.
- Preservar o histórico da Sprint 00 e registrar a 00.1 separadamente.

## 3. Critérios de aceite
Zero erros de TypeScript. Zero erros bloqueantes de ESLint. Zero regressões inesperadas. Testes concorrentes e de validação aprovados. Persistência do perfil corrigida. Build offline aprovado. Gate local de CI aprovado sem esconder falhas. Cobertura sem redução injustificada. Nenhuma alteração em dados de produção nem na versão. Documentação atualizada. Validações que dependem de infraestrutura indisponível ficam **pendentes**, sem simulação.

## 4. Conflitos e decisões registrados antes da implementação

| # | Tema | Conflito | Decisão |
|---|---|---|---|
| C-1 | `CityScene.tsx(361)` TS2345 | O estado `previewZone` é declarado não anulável, mas o código grava `null` ao limpar a seleção; depois, `regionColor(previewZone)` lê `.zone`. Esse é o caminho apontado no ROADMAP como causa provável do crash do "primeiro clique" de demarcação (**Sprint 04**). Qualquer correção de tipo honesta obriga a tratar `null`, o que muda o comportamento desse caminho | Tipar o estado como anulável e fazer `regionColor` aceitar `null`, devolvendo a cor padrão (a mesma do ramo final atual). Sem `!` nem cast. **A Sprint 04 continua responsável** por reproduzir e validar o fluxo do primeiro clique (publicação condicional do preview no `GameHUD`, limpeza da seleção) e pelo E2E. Esta mudança remove só uma exceção de renderização |
| C-2 | `economy.ts(104)` TS2740 / KD-04 | `CitizenOpinion` declara 12 dimensões e `calculateCitizenOpinion` calcula 6. Calcular as outras 6 é regra de opinião (**Sprint 13**) | Tornar opcionais no tipo as 6 dimensões ainda não calculadas, refletindo o contrato real, sem nova regra. Nenhum consumidor lê essas chaves (verificado com `grep`). **KD-04 continua aberto** (o `it.fails` com 12 dimensões é mantido) |
| C-3 | `DEFAULT_PRICES` `as const` (TS2322 em `economy.ts(34)` e `server.ts(299–303)`) | Os literais readonly impedem atribuir `number` | Anotar `DEFAULT_PRICES: EconomyPrices` sem mudar valores |
| C-4 | KD-11 (`DEMARCATE_REGION`), atribuído à Sprint 04 na baseline | Foi incluído explicitamente nesta sprint | Corrigir **apenas a validação** (tiles inteiros no grid, sem duplicatas e com limite de quantidade, zona e classe em listas fechadas, alíquota 0–50, nome 1–40, id). O primeiro clique e a UX de demarcação continuam na Sprint 04 |
| C-5 | KD-17 (corrida na renomeação do perfil), atribuído à Sprint 13 | É o mesmo defeito de concorrência do KD-05, no mesmo documento `users/{uid}` que o KD-20 corrige | Incluir: a renomeação passa a usar transação. Sem mudança de regra (continua "uma única vez") |
| C-6 | KD-12 (`MOVE` para água) | Não consta da lista KD-07..KD-11/KD-18 e é regra de terreno (triagem) | **Não corrigido.** Continua pendente com `it.fails` |
| C-7 | KD-19 (mojibake) e KD-14 (save sem `prices`) | Atribuídos à Sprint 01 (economia/migração) | Não corrigidos |
| C-8 | ESLint 10 × plugins | `eslint-plugin-react` 7.37, `eslint-plugin-import` 2.32 e `jsx-a11y` 6.10 (dependências do `eslint-config-next@16.3.0`) declaram `eslint ^9` | Usar ESLint **9.39.5**, a última versão compatível. A linha 9 está fora do suporte oficial do ESLint; a migração para 10 depende desses plugins. Ferramenta só de desenvolvimento |
| C-9 | Regras do React Compiler (`react-hooks` 7) | `set-state-in-effect` acusou 4 padrões de sincronização com sistemas externos (localStorage, timer, fetch) em `useAuth`, `useGame`, `useGameClock` e `GameHUD` | **Decisão inicial** (antes de implementar): severidade `warn` só para essa regra. **Resultado final** (mais restritivo): **nenhuma regra rebaixada** — todas continuam `error`. `useGameClock` e `GameHUD` foram refatorados (estado derivado/inicializador). Restaram **2 desativações por linha**, cada uma com justificativa no código citando "KD-16, docs/TESTES.md#lint": `hooks/useAuth.tsx` (leitura do localStorage só após montar, para evitar divergência de hidratação SSR) e `hooks/useGame.tsx` (busca inicial da cidade; reescrever o carregamento com Suspense está fora do escopo). Inventário em `docs/TESTES.md` §10 |
| C-10 | Hook chamado condicionalmente (`TileInspector.tsx`) | Erro real de `rules-of-hooks` encontrado pelo lint (pode lançar "Rendered more hooks…") | Corrigir (registrado como **KD-21**, novo), com teste de regressão |
| C-11 | Transação × desgaste das vias (KD-06, Sprint 07) | O GET passa a ser transacional | Preservar exatamente a fórmula e a âncora atuais. O teste de evidência do KD-06 continua igual |

## 5. KD-15 — registro por erro (22 erros → 0)

Medição inicial: `pnpm typecheck` exit 2, 22 erros (lista em `docs/BASELINE_0.6.0.2.md` §3.1). Final: exit 0. Nenhum `any`, `@ts-ignore`, `@ts-nocheck`, `!` novo, cast para silenciar ou exclusão de arquivo. O teste de regressão permanente dos 22 itens é o próprio `pnpm typecheck` (job `typecheck` da CI e etapa 1 do `pnpm test:ci`). Evidência extra: com `ignoreBuildErrors: false` temporário, `next build` (offline) conclui "Finished TypeScript" com exit 0 (flag restaurada naquele momento). **Atualização (validação final):** P-02 aplicada; a flag foi removida e o build valida tipos (§7.2).

| # | Arquivo(linha) | Código | Causa raiz | Correção | Impacto funcional | Teste de regressão |
|---|---|---|---|---|---|---|
| 1 | `components/game/CityScene.tsx(361)` | TS2345 | `previewZone` declarado não anulável, mas recebe `null` ao limpar a seleção; `regionColor` lia `.zone` | Estado `{zone, citizenClass} \| null`; `regionColor(null)` devolve a cor padrão do ramo final (C-1) | Remove uma exceção de renderização possível no caminho de demarcação. Fluxo do "primeiro clique" continua na **Sprint 04** | typecheck; E2E de demarcação = Sprint 04 (WebGL) |
| 2 | `components/game/PerformanceMonitor.ts(25)` | TS2345 | `renderer.info.programs` do three é `WebGLProgram[] \| null`; o parâmetro de `recordFrame`/`publish` (`lib/game/performance/performance.ts`) exigia `unknown[]` | Parâmetro estrutural `readonly unknown[] \| null` (já tratado como opcional no corpo) | Nenhum (só leitura de `.length` com `?.`) | typecheck |
| 3–11 | `components/game/SelectionIndicator.tsx(104…140)` ×9 | TS2503 | Namespace `THREE` usado em anotações sem import | `import type * as THREE from "three"` (apagado na compilação) | Nenhum | typecheck |
| 12–15 | `components/hud/ToolBar.tsx(147,164,181,198)` ×4 | TS2367 | Cada botão só é renderizado quando o modo correspondente **não** está ativo; a comparação `tool === "<modo>"` dentro dele é sempre falsa | Removido o ramo morto (classe "ativa" inalcançável), com comentário | Nenhum: o ramo nunca executava (UI idêntica) | typecheck; UI-* (hud.dom) |
| 16 | `lib/game/economy.ts(34)` | TS2322 | `DEFAULT_PRICES` `as const` gera literais readonly incompatíveis com `EconomyPrices` | Anotação `DEFAULT_PRICES: EconomyPrices`, valores idênticos (C-3) | Nenhum | ECO-* (preços), typecheck |
| 17 | `lib/game/economy.ts(104)` | TS2740 | `CitizenOpinion` declara 12 dimensões; `calculateCitizenOpinion` calcula 6 (= KD-04) | 6 dimensões não calculadas viram opcionais no tipo (C-2) | Nenhum (sem consumidor). **KD-04 segue aberto** com `it.fails` | `pure-logic.test.ts` KD-04 (it.fails mantido) |
| 18 | `lib/game/economy.ts(190)` | TS2741 | `deriveState` não devolvia `citizens` exigido por `CityState` | `citizens: []` (o `docToState` do servidor já preenchia com o documento) | Nenhum: o servidor sobrescreve, como já fazia com `regions` (O-16) | ECO-*, API-* (estado completo), typecheck |
| 19–21 | `lib/game/server.ts(299,300,303)` | TS2322 | Mesmo `as const` do #16 propagado a `sanitizePolicy` (`number` → `never`) | Resolvido pelo #16 | Nenhum | POL-I-02, typecheck |
| 22 | `lib/game/server.ts(1018)` | TS2322 | `message: null` em `GameResponse.message?: string` | Contrato `message?: string \| null` (reflete o JSON real) | Nenhum (o cliente já trata ausência) | API-C-*, typecheck |

## 6. Resultado da execução (resumo; detalhes em `docs/BASELINE_0.6.0.2.md` §9)

| Item | Estado |
|---|---|
| KD-15 typecheck | ✅ 22 → 0 erros |
| KD-16 lint | ✅ `eslint .` 0 problemas (67 → 0), todas as regras `error` |
| KD-05 / KD-17 concorrência | ✅ transação por requisição; CON-I-01..15 = 15 IDs em 16 casos executados. Contra o HEAD, 13/16 falham (valor corrigido na validação final, §7.5; o registro anterior "11/14" era impreciso) |
| KD-07..11, KD-18 validação | ✅ `lib/game/validation.ts` + rotas; VAL-01..07, VAL-I-01..21 |
| KD-20 perfil | ✅ `merge` na criação; PRF-I-01..05 + AEM-04 (emulador real) |
| KD-21 (novo, lint) | ✅ hook incondicional; UI-10/11 |
| P-03 Auth Emulator | ✅ aplicado e **executado** (AEM-01..04 contra o Auth Emulator real) |
| P-03 Firestore Emulator | ⏳ pendente: exige Java (indisponível; downloads bloqueados) |
| P-04 regras | ✅ auditoria estática executada (RUL-01..07); **encerrada como desnecessária** na validação final (regras locais idênticas às de produção, §7.6); ⏳ execução no emulador (EMU-05..12) pendente |
| E2E | ✅ smoke 12/12 Chromium (desktop, iPhone 12 Pro retrato/paisagem emulados); ⏳ E2E-10 fluxo completo, WebKit e Safari real não executados |
| CI | ✅ revisada (job `auth-emulator` novo; nenhum `continue-on-error`); revisada de novo na validação final (§7.7); não publicada |

Status ao fim da execução: **aprovação técnica parcial** pelo proprietário. Seguiu-se a validação final (§7).

## 7. Validação final da Sprint 00.1

Escopo autorizado: P-02, análise individual de KD-12 e KD-13 (sem correção), roteiro
`docs/VALIDACAO_LOCAL.md`, revisão da CI, preservação dos testes, documentação e
verificação das regras do Firestore. Nada foi commitado, publicado ou implantado. A
versão não mudou (0.6.0.2 / `package.json` 0.1.0).

### 7.1 Resultados executados (sandbox Linux, Node 22.22.3, pnpm 9.15.9)

| Comando | Exit | Resultado |
|---|---|---|
| `pnpm typecheck` | 0 | 0 erros |
| `pnpm lint` | 0 | 0 problemas |
| `pnpm test` | 0 | 26 arquivos; **324 aprovados + 9 expected fail = 333** (unit 145, integração 170, regressão 18 = 9 evidências + 9 `it.fails`) |
| `pnpm test:coverage` | 0 | 23 arquivos, 315/315; linhas 39,79%, branches 37,48%, statements 38,96%, funções 31,27% |
| `pnpm build:offline` | 0 | "Running TypeScript … Finished TypeScript" (P-02 ativo) |
| `CI_GATE_BUILD=offline pnpm test:ci` | 0 | 5 etapas PASS → `[ci-gate] APROVADO` |
| `pnpm test:matrix` | 0 | `docs/MATRIZ_DE_TESTES.md` regenerada: 333 casos |
| `pnpm test:runner-canary` | 0 | o Vitest falhou como esperado diante de assertiva errada |
| `pnpm test:emulator:auth` | 0 | **4/4** (AEM-01..04, Auth Emulator real). Numa das execuções o AEM-02 falhou por instabilidade do dado de teste (§7.11). Após a correção: 6 execuções consecutivas com 4/4 |
| `pnpm test:emulator` | 1 | **não executado**: `Could not spawn 'java -version'` (sem Java no sandbox). Falha de infraestrutura, não de teste |

Antes da validação final, o total era 323 + 9 = 332. A diferença de +1 é o **RUL-07**
(novo, §7.6). Nenhum teste foi removido, enfraquecido ou teve a expectativa alterada.
`tsconfig.tsbuildinfo` e `next-env.d.ts`, reescritos pelo build/tsc, foram revertidos.

**Não executados** (dependem de infraestrutura indisponível no sandbox; nada foi
simulado):

- `pnpm test:emulator`: EMU-01..16, incluindo regras EMU-05..12 e concorrência
  EMU-13..16. Exige Java.
- E2E-10 (fluxo completo com emulador).
- `pnpm test:e2e:webkit` (CDN de browsers bloqueado).
- Safari real.
- `pnpm build` convencional (Google Fonts bloqueado).
- `pnpm test:e2e`: não foi reexecutado nesta rodada (o Chromium local se perdeu num
  reset do sandbox). Último resultado: 12 aprovados / 3 pulados, na execução da 00.1.
  A validação final não alterou código de app nem de UI. Mudaram `next.config.mjs`
  (P-02), testes, scripts de infraestrutura e documentação.

### 7.2 P-02 — `ignoreBuildErrors` removido

- `next.config.mjs` não tem mais o bloco `typescript`. Ficou só `images.unoptimized`,
  com um comentário que proíbe reintroduzir a flag.
- Nenhuma configuração alternativa ignora tipos. Uma busca por `ignoreBuildErrors`,
  `ignoreDuringBuilds`, `noCheck`, `@ts-nocheck` e `@ts-ignore` no código do projeto
  não encontrou nada.
- `skipLibCheck: true` no `tsconfig.json` é preexistente. Ele afeta só `.d.ts` de
  dependências, não o código do projeto.
- Prova de que o build agora reprova tipos: um arquivo temporário com erro TS2322
  (`lib/zz_type_probe.ts`) fez `pnpm build:offline` sair com **exit 1**. O arquivo foi
  removido e o build voltou a exit 0.

### 7.3 KD-12 — `MOVE` ignora a regra de terreno no servidor

| Campo | Conteúdo |
|---|---|
| Descrição | A ação `MOVE` (`POST /api/cities/{id}/actions`) leva uma construção para tiles de **água** ou **rocha**, que o `BUILD` proíbe. O resultado é uma construção em terreno inválido persistida no Firestore. |
| Causa raiz | Em `lib/game/server.ts`, o ramo `MOVE` (~l. 1177–1265) só verifica se o tile de destino existe e se não está ocupado por outra construção. Ele **não** aplica a regra que o `BUILD` aplica (~l. 1087–1176: `terrain === "WATER" \|\| "ROCK"` → rejeita). O bloqueio só existe no cliente (`canPlace` em `lib/game/grid.ts:110`, chamado em `components/game/CityScene.tsx:585`). Como a API não é autoritativa para essa regra, um POST direto contorna a UI. |
| Evidência | `tests/regression/pending/server.test.ts:42–57`: a evidência (casa movida para (6,6), água) passa; a regra desejada está como `it.fails`. Sondas temporárias da validação final (arquivo removido): MOVE → ROCHA = 200 `success:true`; controle BUILD em ÁGUA = `success:false`. |
| Achados correlatos (não corrigidos) | (a) o MOVE não revalida conexão viária nem utilidades: uma casa ocupada movida para fora da rede continua `occupied:true`; (b) a mensagem de "construção não encontrada" sai com mojibake (KD-19); (c) mover item de rede (ex.: `ELECTRIC_GRID`) num tile com via devolve a mensagem da via, porque `findIndex` por x,z encontra a ROAD primeiro. |
| Arquivos | `lib/game/server.ts` (MOVE, BUILD), `lib/game/grid.ts` (`canPlace`), `components/game/CityScene.tsx` (validação do cliente), `tests/regression/pending/server.test.ts` |
| Severidade | **Média**: integridade de regra e anti-trapaça. Não gera dinheiro nem destrói dados, mas permite estado impossível pela UI. |
| Impacto em arquitetura | Quebra o princípio de "servidor autoritativo": a mesma regra de posicionamento existe duplicada e divergente entre cliente e servidor. A correção natural é uma função única de validação de posicionamento, usada por BUILD e MOVE no servidor. |
| Impacto em gameplay | Construções em água/rocha distorcem conectividade, ocupação, tráfego e utilidades. Uma casa movida mantém moradores sem acesso à rede. |
| Dependências | grid/terreno (`terrainOverrides`), vias e conectividade, rede de utilidades, ocupação/cidadãos, KD-19 (mensagens), KD-03/KD-06 se as regras de construção ou terreno mudarem. |
| Sprint recomendada | Proposta: Sprint 01. **Definida pelo proprietário na consolidação: Sprint 03.** A correção deve cobrir todas as construções (terreno, ocupação e conectividade), sem antecipar o relevo da 0.8. |
| Estado | ⏳ **aberto**, `it.fails` mantido. **Não corrigido** (sem autorização). |

### 7.4 KD-13 — `/game` trata qualquer erro de carga como "cidade não criada"

| Campo | Conteúdo |
|---|---|
| Descrição | Ao abrir `/game`, qualquer falha ao carregar a cidade abre o `CityCreationModal` (500, 401, erro de rede ou 404). Só `404 CITY_NOT_CREATED` deveria abrir a criação. Erros de servidor e sessão expirada ficam mascarados como "você ainda não tem cidade". |
| Causa raiz | `app/game/page.tsx:18–30`: o `catch` (l. 23–28) faz `if (err instanceof ApiError && err.status === 404) setNeedsCreation(true) else setNeedsCreation(true)`. Os dois ramos são idênticos. Os códigos de erro já existem em `lib/api/client.ts` (`ApiError`), mas não são usados. |
| Evidência | `tests/regression/pending/ui.dom.test.tsx:51–73`: a evidência (500 abre o modal) passa; a regra desejada está como `it.fails`. E2E-04 (`tests/e2e/smoke.spec.ts`) documenta 401 → modal sem backend. Sonda temporária KD-13 × KD-14 (removida): com um save legado sem `prices`, o GET devolve 500 → modal → POST de criação devolve 500 "Não foi possível criar a cidade.". O usuário fica preso num ciclo. O documento **não** é alterado. |
| Arquivos | `app/game/page.tsx`, `lib/api/client.ts`, `components/game/CityCreationModal.tsx`, `services/apiGameService` (consumo), `tests/regression/pending/ui.dom.test.tsx` |
| Severidade | **Média**: UX e tratamento de erros. Mascara falhas de servidor e sessão expirada (401 deveria levar ao login). Não há perda de dados: o servidor recusa sobrescrever uma cidade existente (KD-20/transação). |
| Impacto em arquitetura | Sem estados de erro distintos no fluxo de carga. O contrato de erros da API (404 `CITY_NOT_CREATED`, 401, 500) existe, mas a UI o ignora. |
| Impacto em gameplay | O jogador com save legado (KD-14) ou servidor instável vê a tela de "criar cidade" e não consegue jogar nem entender o motivo. Pode achar que perdeu a cidade. |
| Dependências | códigos de erro do cliente da API, sessão/auth (401 → login), migração de saves KD-14, `CityCreationModal`, `apiGameService`. |
| Sprint recomendada | **Sprint 01**, junto com o KD-14, porque os dois formam o ciclo descrito acima. **Confirmada pelo proprietário na consolidação.** |
| Estado | ⏳ **aberto**, `it.fails` mantido. **Não corrigido** (sem autorização). |

### 7.5 Concorrência — IDs × casos executados

- `tests/integration/concurrency.test.ts` tem **15 IDs (CON-I-01..15) em 16 casos
  executados**. O CON-I-09 é um `it.each` com 2 casos ("GET primeiro" / "BUILD
  primeiro"). O CON-I-14 fica no bloco do KD-17 (perfil).
- O bloco do CON-I-15 foi movido para depois do CON-I-13. Só a ordem mudou; o
  conteúdo é idêntico.
- Contra o HEAD (`server.ts` e as 3 rotas trocadas temporariamente pelas versões do
  `986e8cb`, depois restauradas e conferidas com `cmp`): **13/16 falham**. Passam no
  HEAD os 2 casos do CON-I-09 e o CON-I-10, que são guardas de não regressão. PRF-I:
  4/5 falham no HEAD (o PRF-I-03 passa).
- Novos, **escritos e não executados** (exigem Java): EMU-13..16, concorrência com
  transações **reais** do Firestore Emulator:
  - BUILD paralelo em tiles distintos;
  - BUILD paralelo no mesmo tile;
  - DEMOLISH paralelo;
  - renomeação paralela de perfil.

  Foram ensaiados contra o Firestore em memória (4/4, cópia temporária removida). O
  ensaio não substitui o emulador.

### 7.6 Regras do Firestore — P-04 encerrada

- As regras de produção, informadas pelo proprietário, são deny-all
  (`match /{document=**} { allow read, write: if false; }`). Isso é intencional: só o
  Admin SDK do backend acessa o Firestore.
- Comparação normalizada (sem comentários nem espaços) entre `firestore.rules` e as
  regras de produção: **idênticas**. Só o cabeçalho de comentário difere. Ele foi
  reescrito para dizer "idêntico à produção".
- **P-04 encerrada como desnecessária.** Não há nada a publicar, e nenhum deploy de
  regras está configurado.
- **RUL-07** (novo) compara o código das regras com a referência de produção. Prova de
  que ele detecta divergência: a mutação para `allow read: if false; allow write: if
  false;` fez RUL-02 e RUL-07 falharem (arquivo restaurado e conferido com `cmp`).
- Os testes RUL-01..07 aceitam CRLF (checkout Windows com `core.autocrlf=true`). Antes
  do ajuste, o RUL-07 falhava com CRLF. Isso foi reproduzido convertendo o arquivo para
  CRLF temporariamente.
- Os testes de segurança no emulador (EMU-05..12) foram mantidos, ainda pendentes de
  Java.
- O controle de acesso é responsabilidade do backend (`verifyBearer` + Admin SDK). O
  frontend não recebe nenhuma permissão direta, nem para usuários autenticados. Ver
  `docs/API_E_SEGURANCA.md` §5.

### 7.7 CI (`.github/workflows/ci.yml`) — revisão

| Exigência | Job | Situação |
|---|---|---|
| Typecheck | `typecheck` | ✅ `pnpm typecheck` |
| ESLint | `lint` | ✅ `pnpm lint` |
| Unit + integração (cobertura) | `tests` | ✅ `pnpm test:coverage` |
| Regressão (`it.fails`) | `tests` | ✅ `pnpm test:regression`. Um KD corrigido sem promoção deixa o job vermelho |
| Auth Emulator | `auth-emulator` | ✅ `pnpm test:emulator:auth` |
| Firestore Emulator com Java | `emulator` | ✅ `actions/setup-java@v4` Temurin **21** (mínimo do firebase-tools 15.38.1) + `java -version` + cache do jar; `pnpm test:emulator` (EMU-01..16) |
| Testes de regras | `tests` (RUL-01..07) + `emulator` (EMU-05..12) | ✅ |
| Playwright Chromium | `e2e-chromium` | ✅ `playwright install --with-deps chromium`; build convencional no webServer |
| Playwright WebKit | `e2e-webkit` | ✅ `playwright install --with-deps webkit` |
| Build convencional | `build` | ✅ `pnpm build` (com P-02, valida tipos) |

- Bloqueio de falhas inesperadas: nenhum `continue-on-error`, nenhum `|| true`, todos
  os installs com `--frozen-lockfile`, projeto fixo `demo-polycity`.
- **Novo job `ci-ok`** (agregador, `if: always()`): reprova se qualquer job terminar
  em `failure`, `cancelled` ou `skipped`. É o único check que precisa ser marcado como
  obrigatório na proteção do branch. A lógica foi testada localmente com 5 entradas:
  todos `success` → 0; `failure`, `skipped` ou `cancelled` → 1.
- O comentário obsoleto sobre `ignoreBuildErrors` no job `build` foi atualizado.
- `pnpm/action-setup` passou de `version: 9` para `9.15.9`, a mesma versão do roteiro
  local, para builds reproduzíveis.
- O YAML foi validado com `js-yaml`.
- Fora do gate por depender de infraestrutura: o E2E-10 continua sem job até rodar com
  sucesso ao menos uma vez (roteiro em `docs/VALIDACAO_LOCAL.md` §8.3).
- **Não publicado.**

### 7.8 Validação local (Windows)

Criado `docs/VALIDACAO_LOCAL.md`: dependências e versões, instalação e verificação em
PowerShell, guarda contra produção, emulador e variáveis, Auth, Firestore, regras,
concorrência, E2E-10, WebKit, sequência completa, tabela de registro e solução de
problemas.

Ao escrever o roteiro, apareceram dois problemas de compatibilidade com Windows na
infraestrutura de testes. Ambos foram corrigidos sem efeito no Linux:

- `scripts/ci-gate.mjs`, `build-offline.mjs`, `test-matrix.mjs` e
  `verify-runner-fails.mjs` iniciavam `pnpm` sem shell. No Windows isso falha, porque
  `pnpm.cmd` exige shell. Agora usam `shell` apenas em `win32`.
- Os testes RUL-* não aceitavam CRLF (§7.6).

Limitação documentada (o script não foi alterado): `test:e2e:emulator` usa a sintaxe
POSIX `VAR=1 cmd`. O roteiro dá o equivalente em PowerShell.

**O roteiro nunca foi executado em Windows.**

`docs/MATRIZ_DE_TESTES.md` (regenerada) ganhou uma seção final. Ela lista AEM-01..04,
EMU-01..16, E2E-01..04 e E2E-10, extraídos dos arquivos, com o último resultado real
registrado. Os pendentes aparecem como **NÃO EXECUTADO**, separados dos 333 casos
executados pelo comando.

### 7.11 Instabilidade encontrada no AEM-02 (e latente no EMU-02)

O que aconteceu: na reexecução final, o `pnpm test:emulator:auth` deu **3/4**. O
AEM-02 recebeu `success:false` no BUILD; minutos antes, tinha passado 4/4.

Causa: o teste construía em (15,15) fixo. O terreno é gerado a partir do `uid`
(`seedFromUid`), e o Auth Emulator sorteia o `uid` a cada execução. Numa sonda com
2.000 uids aleatórios, (15,15) caiu em água ou rocha em cerca de 8,9% dos casos. O
servidor recusa o BUILD **corretamente**. É defeito do dado de teste, não do
produto. Existia desde a 00.1 e passou despercebido porque as execuções anteriores
deram sorte. O EMU-02 (Sprint 00, nunca executado) tinha o mesmo risco, com ROAD em
(0,10).

Correção (só nos testes, **sem alterar asserções**):

- novo `tests/support/buildable.ts`, que escolhe tiles construíveis pela mesma regra
  do servidor (terreno do seed + `terrainOverrides` + ocupação, via `canPlace`);
- usado no AEM-02, no EMU-02 e nos EMU-13..15.

Prova (sonda temporária, removida): em 300 uids aleatórios no Firestore em memória,
o servidor aceitou 300/300 BUILDs (HOUSE e ROAD) nos tiles do helper. No mesmo lote,
a coordenada fixa (15,15) foi recusada em 26/300. Depois disso,
`pnpm test:emulator:auth` passou 4/4 em 6 execuções consecutivas.

### 7.10 Arquivos alterados na validação final

| Arquivo | Mudança |
|---|---|
| `next.config.mjs` | P-02: bloco `typescript` removido |
| `firestore.rules` (não versionado) | só o cabeçalho de comentário; código idêntico à produção |
| `tests/unit/firestore-rules.test.ts` | RUL-07; normalização com CRLF |
| `tests/integration/concurrency.test.ts` | CON-I-15 reposicionado (só a ordem) |
| `tests/emulator/api-firestore.test.ts` | EMU-13..16 (concorrência real; pendentes de Java); EMU-02 usa tile construível (§7.11) |
| `tests/emulator-auth/auth-bridge.test.ts` | AEM-02 usa tile construível (§7.11); asserções idênticas |
| `tests/support/buildable.ts` | novo helper de tiles construíveis (§7.11) |
| `.github/workflows/ci.yml` | job `ci-ok`, pnpm 9.15.9, `java -version`, cache do jar, comentários |
| `scripts/ci-gate.mjs`, `build-offline.mjs`, `verify-runner-fails.mjs` | `shell` em win32 |
| `scripts/test-matrix.mjs` | `shell` em win32; seção de suítes externas |
| `docs/VALIDACAO_LOCAL.md` | novo |
| `docs/sprints/SPRINT_00.1.md`, `BASELINE_0.6.0.2.md`, `TESTES.md`, `MATRIZ_DE_TESTES.md`, `PROGRESSO.md`, `CHANGELOG.md`, `API_E_SEGURANCA.md`, `ARQUITETURA.md`, `README.md` | atualizados |

### 7.9 Pendências após a validação final

| Pendência | Depende de | Onde |
|---|---|---|
| `pnpm test:emulator` (EMU-01..16: persistência, regras, concorrência real) | Java 21 | `docs/VALIDACAO_LOCAL.md` §8.2 / job `emulator` |
| E2E-10 (fluxo completo) | Java 21 + emulador | §8.3 |
| `pnpm test:e2e:webkit` | download do WebKit do Playwright | §8.4 / job `e2e-webkit` |
| Safari/iOS real | dispositivo físico | `docs/BASELINE_0.6.0.2.md` §9.6 |
| `pnpm build` com Google Fonts | rede | §7 / job `build` |
| Validação visual 3D | humano | §9.6 |
| KD-12, KD-13 | sprint de destino definida na consolidação: KD-12 → 03, KD-13 → 01 | §7.3, §7.4 |
| Publicação do workflow | autorização (commit/push autorizado na consolidação) | — |

Status: **AGUARDANDO VALIDAÇÃO FINAL DA BASELINE**.

> **Atualização (2026-12-14):** **APROVADA** pelo proprietário, com ressalvas de validação manual parcial (a criação de cidade nova não foi executada; demais itens não declarados ficam como não executados). Ver `docs/ROTEIRO_VALIDACAO_MANUAL.md` §7 e `docs/PROGRESSO.md`.

