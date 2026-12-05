# Diagnóstico de desempenho — baseline 986e8cb × newArena 4724982

**Data:** 2026-12-04. **Escopo:** só diagnóstico. **Nenhum código do jogo foi alterado**, e nenhuma correção foi implementada. Não houve redução de qualidade gráfica, veículos, distância de renderização ou resolução.

> **Atualização (Sprint 00.2):** P1, P4, P5 e P6 foram implementados e medidos em `docs/sprints/SPRINT_00.2.md`. Este documento continua sendo o registro do estado anterior.

**Sintoma relatado pelo proprietário:** durante a validação manual da `newArena`, o FPS cai momentaneamente para zero e a renderização congela.

## 1. Resumo

1. **Não é regressão das Sprints 00/00.1.**
   - Baseline (`986e8cb`) e `newArena` (`4724982`) foram compiladas em produção e medidas lado a lado, nos mesmos cenários.
   - Os resultados ficaram dentro do ruído entre execuções: mesmos draw calls, mesmas malhas, mesmas pausas.
   - O diff 986e8cb→4724982 nos arquivos de renderização e simulação é cosmético.
2. **Causa raiz do congelamento ("FPS 0"): luzes pontuais dinâmicas por casa.**
   - À noite, cada residência ocupada monta uma `<pointLight>` (`components/game/Building.tsx`, `BuildingMesh`).
   - Quando o número de luzes muda, o three.js 0.185 marca **todos** os materiais iluminados para trocar de programa e recompila os shaders. No cenário M são 2.717 `MeshStandardMaterial`, cada um com instância própria.
   - O número de luzes muda no anoitecer, no amanhecer e **a cada nova casa ocupada durante a noite**.
   - A troca acontece na primeira renderização depois que o servidor devolve `timeStage = NIGHT`.
   - Medido (cidade M):
     - Na transição houve **35–38 segundos com zero quadros em 100 s**.
     - Quadros chegaram a 6–10,6 s com rasterização por software.
     - Sem rasterização (só CPU), as pausas >500 ms passaram de **0 (dia) para 14 (noite)**.
     - **Toda** pausa >400 ms noturna contém relinks de shader.
   - Depois da troca, cada fragmento avalia ~64–80 luzes pontuais. O FPS noturno com rasterização caiu a **~1/3 do diurno**.
3. **Causa estrutural da carga de base: número de draw calls.**
   - Cada malha tem geometria **e** material próprios: 2.719 únicos em 2.720 malhas (M) e 6.135 em 6.136 (L). Não há instancing nem compartilhamento.
   - Cada quadro desenha a cena ~2,6 vezes:
     - passagem principal;
     - mapa de sombra direcional;
     - `ContactShadows` com `frames = Infinity`, que re-renderiza a cena inteira a cada quadro.
   - Resultado: **~7.100 draw calls/quadro em M e ~15.000 em L**.
   - Com a thread principal já perto da saturação, qualquer trabalho extra vira pausa visível.
4. **Pausas diurnas (250 ms a 1 s): atualização completa do estado a cada ação de carro.**
   - Cada chegada de carro faz `OCCUPY`/`ARRIVE_WORK`/`ARRIVE_HOME`, e o servidor devolve o estado inteiro: 300 KB em M, 740 KB em L.
   - O cliente então:
     - substitui `state`;
     - re-renderiza a cena inteira, porque o `memo` de `BuildingMesh` é anulado por `position` inline;
     - recalcula as rotas do tráfego (`findWorkTripRoutes`: 23 ms em M e 183 ms em L, medido em Node).
   - No perfil das pausas, as funções quentes são exatamente `roadKey`/`createRoadSet`/BFS de rota e o custo por objeto do three.js.
5. **Servidor: `deriveState` é O(construções × rede).**
   - 91% do tempo de CPU de uma ação está em `docToState → deriveState → hasBuildingUtility → getUtilityFlow → flood`, que é recalculado **para cada construção**.
   - OCCUPY leva ~40 ms (S), ~370 ms (M) e ~0,9–1,5 s (L), só em CPU, sem rede nem Firestore.
   - O congelamento visual não vem daqui, mas a latência atrasa e agrupa as respostas, e o custo cresce rapidamente com o tamanho da cidade.

## 2. Metodologia e ambiente

| Item | Valor |
|---|---|
| Máquina | sandbox Linux, **2 vCPU, ~3–4 GB RAM, sem GPU** |
| Navegador | Chromium 158 headless (pacote `@sparticuz/chromium`), WebGL2 via ANGLE + **SwiftShader** (GPU por software) |
| Builds | produção (`next build` via `scripts/build-offline.mjs`) de **986e8cb** (cópia em `/tmp`) e **4724982**; servidos com `next start` |
| API | rotas reais (`app/api/...`) servidas por `tests/perf/api-harness.perf.ts` sobre o `fakeDb` dos testes de integração; `/api` do navegador redirecionado por `page.route` (Playwright) |
| Cenários | `tests/perf/scenario.ts`: **S** 213 construções/120 cidadãos, **M** 621/480, **L** 1.647/1.452; 60% das casas ocupadas por ações `OCCUPY` reais |
| Relógio | dia às 09:50 (`PERF_GAME_MINUTE=590`) e anoitecer começando às 17:10 (`1030`), atravessando 18:00 durante a medição |
| Instrumentação | intervalo entre quadros (rAF), Long Tasks, WebGL instrumentado (contagem de draws/uniforms, compile/link), commits do React por renderer (gancho DevTools), respostas da API, heap, perfil de CPU (CDP) geral e só nas pausas, censo da cena three.js via store do react-three-fiber |
| Modos | **null-draw** (`PERF_NULL_DRAW=1`): só as chamadas `draw*` viram no-op, para medir CPU sem a GPU por software dominar (shaders continuam sendo compilados de verdade). **raster**: desenho real em 480×270, para observar custo de fragmento e compilação real |

Ferramentas e instruções de reprodução: `tests/perf/README.md`. Elas ficam fora de `pnpm test` e do CI.

## 3. Resultados

### 3.1 Baseline × newArena (null-draw, 100 s; L: 90 s)

| Cenário | Métrica | baseline 986e8cb | newArena 4724982 |
|---|---|---|---|
| M, dia | FPS médio | 11,0 | 9,7 |
| | quadro p50/p95/p99/máx (ms) | 83 / 167 / 233 / 317 | 100 / 167 / 250 / 350 |
| | pausas >250 / >500 ms | 6 / 0 | 8 / 0 |
| | draw calls por quadro | 7.123 | 7.122 |
| | commits React (DOM / three) | 563 / 216 | 552 / 205 |
| M, anoitecer | FPS médio | 7,8 | 7,1 |
| | quadro p50/p95/p99/máx (ms) | 100 / 250 / 633 / 833 | 117 / 250 / 617 / 783 |
| | pausas >250 / >500 ms | 33 / 14 | 35 / 14 |
| | relinks de programa de shader | 48 | 54 |
| | `PointLight` na cena ao final | 80 | 80 |
| L, dia | FPS médio | 4,8 | 5,3 |
| | quadro p50/p95/p99/máx (ms) | 167 / 500 / 667 / 1.050 | 167 / 450 / 567 / 617 |
| | pausas >250 / >500 / >1000 ms | 63 / 20 / 1 | 44 / 15 / 0 |
| | draw calls por quadro | 15.051 | 15.056 |

As diferenças (±15%) estão dentro da variação entre execuções: chegadas de carro aleatórias, servidor da API na mesma máquina e CPU compartilhada. **Nenhuma métrica indica regressão.** Os valores absolutos de FPS não representam uma GPU real (ver §6).

### 3.2 Anoitecer com rasterização real (M, 480×270)

A linha do tempo é por segundo. As janelas são os 25 s antes da resposta `SYNC_TIME_STAGE` e o período depois dela.

| Métrica | baseline | newArena |
|---|---|---|
| FPS antes das 18:00 | 2,9 | 2,1 |
| maior quadro antes (ms) | 817 | 1.217 |
| FPS depois das 18:00 | 0,7 | 0,7 |
| maior quadro depois (ms) | 6.083 | 9.100 (outra execução: 10.616) |
| segundos com **0 quadros** em 100 s | 35 | 38 |
| espera de compilação de shader (`getProgramInfoLog`) | 17,6 s em 21 relinks | 13,5 s em 15 relinks |
| `PointLight` ativas | 65 | 64 |

Trecho da linha do tempo (newArena; quadros/s e maior quadro; L = relinks):

```
3f/383ms 3f/533ms 2f/383ms 3f/467ms[SYNC] 1f/400ms/L2 0f/L2 0f 0f/L1 6f/3950ms/L1 0f/L2 0f/L1 1f/2800ms ...
```

Este é o sintoma relatado: a contagem de FPS vai a zero por vários segundos logo após a troca para a noite, e volta a cair a cada nova luz.

### 3.3 Censo da cena (M; L entre parênteses)

| Item | Valor |
|---|---|
| Malhas | 2.720 (6.136) |
| Geometrias únicas | 2.719 (6.135) |
| Materiais únicos | 2.719 (6.135), sendo 2.717 `MeshStandardMaterial` |
| `InstancedMesh` | 0 |
| Projetam sombra (`castShadow`) | 880 (1.492) |
| Malhas por construção (grupos amostrados no censo) | 11 |
| Draw calls por quadro | ~7.100 (~15.000) |
| Programas de shader | 10 (L, dia); 58–64 (M) depois das trocas de luz |
| Mapa de sombra | ligado, PCF, 2048², `dpr` [1, 2] |

Por tipo de geometria (M): Box 1.236, Plane 659, Cone 397, Cylinder 210, Shape 159, Dodecahedron 58.

### 3.4 Onde vai a CPU

Perfil geral (M, dia): o maior custo próprio em JS é `WebGLBindingStates.setup` do three.js (bind de VAO por draw call), seguido de `renderBufferDirect`, `projectObject`/`renderObjects`, `intersectsObject` (frustum culling por objeto) e uploads de uniforms. É custo **por objeto desenhado**, não lógica do jogo.

Perfil só dentro das pausas diurnas (L):

| Função (minificada → fonte) | Tempo próprio |
|---|---|
| `hw` → `roadKey` (`lib/game/roadAutoTile.ts`) | 2,9–4,1 s |
| `setup` → three.js `WebGLBindingStates.setup` | 1,7–2,6 s |
| `h2` → BFS `findRoadPath` (`lib/game/traffic.ts`) | 1,0–1,5 s |
| `hA` → `createRoadSet` (`lib/game/roadAutoTile.ts`) | 0,5 s |
| `renderBufferDirect`, `updateMatrixWorld`, `intersectsObject` | 0,4–1,0 s cada |

Microbenchmark em Node do que o cliente recalcula a cada resposta (`tests/perf/derive.bench.perf.ts`; mediana):

| Cidade | resposta | `findWorkTripRoutes` | `findReturnTripRoutes` | `findVacantConnectedHouses` | `JSON.parse` |
|---|---|---|---|---|---|
| S (213) | 68 KB | 5,0 ms | 0,2 ms | 0,3 ms | 0,3 ms |
| M (621) | 250 KB | 23,3 ms | 0,4 ms | 0,4 ms | 0,9 ms |
| L (1.647) | 737 KB | 183 ms | 1,2 ms | 1,1 ms | 2,7 ms |

`findWorkTripRoutes` cresce de forma superlinear: para cada cidadão faz `buildings.find`/`buildings.some` e uma BFS (`findRoadPath`) que **reconstrói `createRoadSet(buildings)` a cada chamada**. Os `useMemo` de `TrafficSystem.tsx` (l.96–125) dependem de `[buildings, citizens]`, que mudam de referência a cada resposta.

### 3.5 Servidor (rotas reais, `fakeDb` em memória)

| Cidade | OCCUPY p50 (máx) | resposta | GET cidade |
|---|---|---|---|
| S | ~40 ms (65) | ~85 KB | ~22 ms, 69 KB |
| M | ~340–390 ms (710) | ~310 KB | ~150 ms, 240 KB |
| L | ~0,9 s isolado; ~1,5 s com o navegador rodando (4,4) | ~740 KB | ~960 ms, 690 KB |

Perfil de CPU de 8 OCCUPY em L (`tests/perf/server-profile.perf.ts`; total 7,8 s):

| Caminho | Tempo total |
|---|---|
| `performActionInTransaction` | 7,26 s |
| ↳ `docToState` → `deriveState` (`lib/game/economy.ts` l.127) | **7,09 s (91%)** |
| ↳↳ `hasBuildingUtility` → `getBuildingUtilityComponent` → `getUtilityFlow` + `componentFromTiles` | 6,98 s |
| ↳↳↳ `flood` (`lib/game/utilityNetwork.ts`, `queue.shift()` + chaves string) | 4,72 s próprio |
| escrita no `fakeDb` (`structuredClone`, só do teste) | ~0,3 s |

`deriveState` chama `hasElectricUtility`/`hasSewerUtility` para cada construção consumidora, e cada chamada refaz duas inundações da rede inteira mais uma inundação da componente. Na `OCCUPY`, `hasBuildingUtility` ainda é chamado mais duas vezes (`server.ts` l.1523). O código é idêntico na baseline.

Riscos associados:
- O documento da cidade em L (~700 KB de estado serializado) se aproxima do **limite de 1 MiB por documento do Firestore**.
- ~1 s de CPU por ação em função serverless.

### 3.6 Memória e GC

| Cenário | heap JS (mín–máx) | liberado pelo GC em 100 s | tempo em GC |
|---|---|---|---|
| M, dia | 66–151 MB | ~1,35 GB | 0,8–1,0 s |
| M, anoitecer | 67–220 MB | ~1,36 GB | 1,9–2,1 s |
| L, dia | 133–310 MB | ~1,2 GB | ~1,0 s |

Há churn alto (~13 MB/s), com picos coincidindo com as respostas de 300–740 KB e com a recriação de objetos da cena. **Não foi observado crescimento monotônico** (vazamento) nas janelas de 90–100 s, mas janelas longas não foram medidas (§6).

## 4. Causas, arquivos e evidências

| # | Causa | Onde | Evidência | Impacto |
|---|---|---|---|---|
| C1 | `<pointLight>` por residência ocupada à noite; o número de luzes muda no anoitecer, no amanhecer e a cada ocupação noturna, o que recompila shaders e reavalia o programa de todos os 2.7k–6.1k materiais; à noite cada fragmento soma ~64–80 luzes | `components/game/Building.tsx` (`BuildingMesh`, ~l.1200); `nightIntensity` 0/1 em `CityScene.tsx` l.392–396; three `WebGLRenderer` (`lightsStateVersion`) | §3.1 anoitecer, §3.2, correlação pausa ↔ relink | **Congelamento (0 FPS)** e queda do FPS noturno |
| C2 | Geometria e material próprios por malha, sem instancing; ~2,6 renderizações da cena por quadro | `Building.tsx` (`Model`), `GroundTiles.tsx`, `Tree.tsx`, `Road.tsx`, `Bridge.tsx`; `ContactShadows` em `CityScene.tsx` l.812 (drei: `frames = Infinity`); sombra direcional 2048² em `CityScene.tsx` l.102 | §3.3, §3.4 | Carga de base alta; amplifica C1, C3 e C4 |
| C3 | Estado inteiro substituído a cada ação; `memo` de `BuildingMesh` anulado (`position` é array novo a cada render); `Road`/`Bridge` sem `memo`; `Bridge` recebe `buildings` inteiro | `hooks/useGame.tsx` (`setState(res.state)`); `CityScene.tsx` l.750–790 | commits nas pausas; §3.4 | Pausas diurnas |
| C4 | Rotas recalculadas a cada resposta; BFS reconstrói o conjunto de ruas por chamada; `find`/`some` por cidadão | `components/game/TrafficSystem.tsx` l.96–125; `lib/game/traffic.ts` (`findWorkTripRoutes` l.301, `findRoadPath` l.212) | perfil das pausas; microbench 5/23/183 ms | Pausas diurnas, crescendo com a cidade |
| C5 | `deriveState` O(B × rede); `flood` com `queue.shift()` | `lib/game/economy.ts` l.127–165; `lib/game/utilityNetwork.ts` | perfil do servidor (91%) | Latência e custo do servidor; respostas agrupadas |
| C6 | Respostas de 300–740 KB por ação, alocação alta | `lib/game/server.ts` (estado completo em toda ação) | §3.5, §3.6 | GC e parse; risco do limite de 1 MiB |

### Hipóteses verificadas e descartadas (ou secundárias)

- **Regressão das Sprints 00/00.1:** descartada (§3.1). O único efeito de build é a remoção de `ignoreBuildErrors`, sem impacto em runtime.
- **Vazamento de memória:** não observado nas janelas medidas (§3.6).
- **Timers:** `useGame` (1 s), `useGameClock` (1 s), `GameHUD` (1 s) e `performance.ts` (250 ms) aparecem nos commits do React DOM (~5,5/s), mas com custo pequeno frente a C1–C4.
- **`getUtilityNetwork` no render:** só em `UtilityPipes`, montado apenas com a ferramenta de rede selecionada. Não afeta a jogabilidade comum.
- **Sincronização periódica:** não há polling. As requisições vêm das chegadas de carro e de `SYNC_TIME_STAGE` a cada 12 min reais.

## 5. Correções propostas (NÃO implementadas; dependem de autorização)

Nenhuma reduz qualidade gráfica, veículos, distância ou resolução. As de maior impacto mudam a arquitetura de renderização e precisam de aprovação explícita.

| Prioridade | Proposta | Resolve | Risco / observação |
|---|---|---|---|
| P1 | Número **constante** de luzes. Opções: (a) "brilho" das janelas como decal/sprite aditivo, sem `PointLight` por casa (as janelas já são emissivas); (b) pool fixo de N `PointLight` reposicionadas, ou intensidade 0 em vez de desmontar; (c) pré-aquecer os programas com `gl.compile` antes da troca | C1 | (a)/(b) exigem validação visual do proprietário; (b) mantém luz real, mas com teto de luzes simultâneas |
| P2 | Compartilhar geometrias/materiais por tipo e usar `InstancedMesh`/`<Instances>`/`<Merged>` (drei) para construções, árvores, rochas e água | C2, e reduz o custo de C1 | Mudança estrutural em `Building.tsx`/`GroundTiles.tsx`; precisa de autorização |
| P3 | `ContactShadows` só quando as construções mudam (`frames={1}` + `key` da versão do mapa) | C2 | Sombras de contato dos carros deixariam de se mover (a sombra direcional continua); decisão visual do proprietário |
| P4 | `position` estável (passar `x`/`z` primitivos) para o `memo` de `BuildingMesh` funcionar; `memo` em `Road`/`Bridge`, com `Bridge` recebendo só a máscara calculada | C3 | Baixo; sem mudança visual |
| P5 | Tráfego: `createRoadSet` uma vez por cálculo; índice `Map` id→construção; memo por chaves relevantes (rede viária × cidadãos em trânsito) | C4 | Baixo; coberto por testes de `traffic.ts` |
| P6 | Servidor: calcular `getUtilityFlow` uma vez por `deriveState` e por ação (componentes com rótulos); fila com índice em vez de `shift()` | C5 | Médio; precisa preservar as regras de componente/borda documentadas em `utilityNetwork.ts` (testes existentes) |
| P7 | Respostas parciais (delta) ou merge no cliente, para não substituir o estado inteiro a cada chegada de carro | C3, C6 | Mudança de contrato da API; sprint própria |

Sugestão: P1 e P4/P5 primeiro (alto impacto, baixo risco, sem mudança visual relevante), depois P6. P2, P3 e P7 só com autorização de arquitetura.

## 6. Limitações

- **Sem GPU real.** SwiftShader rasteriza na CPU. Os FPS absolutos não representam a máquina do proprietário; as comparações valem entre execuções equivalentes. Numa GPU real o custo de fragmento das ~80 luzes e a compilação de shaders são menores em tempo, mas o mecanismo (recompilação síncrona com troca de programa em todos os materiais) é o mesmo. Em ANGLE/D3D (Windows), a compilação de shaders com muitas luzes costuma ser especialmente lenta.
- **2 vCPU, com servidor da API e navegador na mesma máquina.** Isso gera ruído de ±15% entre execuções.
- **Modo desenvolvimento (`next dev`) não medido.** O React em modo dev é mais lento; o diagnóstico vale para produção. Recomenda-se validar desempenho com `pnpm build && pnpm start`.
- **Firestore real não medido** (só `fakeDb` em memória): a latência real inclui rede e (de)serialização de documentos de 300–700 KB.
- **Safari/WebKit não medidos.**
- Janelas de 90–100 s. Vazamentos lentos (minutos ou horas) não foram descartados.
- Uma medição L da `newArena` exigiu três tentativas por falha da **ferramenta**: corrida de keep-alive (`ECONNRESET`) no proxy do Playwright, corrigida no harness. O jogo não foi afetado.

## 7. Auditoria de dependências

Executada em 2026-12-04, sem `audit fix` e sem atualizar nada.

### 7.1 Por que os números diferem

- **`npm audit --package-lock-only`** reproduz exatamente o relatado pelo `npm ci`: **36 pacotes, 18 moderados, 14 altos e 4 críticos**. O npm conta **pacotes**, incluindo pais afetados por herança.
- **`pnpm audit`**, sobre o gerenciador principal, conta **avisos**: 117 (10 baixos, 54 moderados, 45 altos, 8 críticos) em 27 pacotes. Com `--prod`: 116.
- **Dois lockfiles divergentes coexistem** (`package-lock.json` e `pnpm-lock.yaml`). Exemplos: `@modelcontextprotocol/sdk` 1.30.0 × 1.29.0; `hono` 4.13.2 × 4.12.25; `undici` 7.29 e `systeminformation` só no `package-lock.json`.
- O pnpm é o gerenciador principal. Recomenda-se o proprietário decidir se o `package-lock.json` deve ser removido ou regenerado. **Não foi alterado.**
- `shadcn` está em `dependencies` (necessário em runtime só pelo `@import 'shadcn/tailwind.css'` em `app/globals.css`). Por isso o pnpm marca como "prod" toda a árvore do CLI (MCP SDK, express, hono...), embora esse código **não entre no bundle nem rode no servidor do jogo**.

### 7.2 Classificação

Legenda: **D** = dependência direta, **T** = transitiva. "Runtime" significa código executado pelo jogo em produção.

| Pacote (versão) | Severidade máx. | D/T | Origem | Runtime? | Risco efetivo para o PolyCity |
|---|---|---|---|---|---|
| `next` 16.3.0 | **crítica** (5) + alta (2) + moderadas | D, prod | — | sim | **Alto: atualizar com prioridade.** RCE em Image Optimization (GHSA-2xp9-vwfh-vxw4, GHSA-2464-fhr4-w9xw) mitigada por `images.unoptimized: true`. RCE em `next/og` (GHSA-vcvr-r3jv-pc5j) e em `use cache` (GHSA-673q-mjm6-r5xr) sem uso no código. RCE só em Windows (GHSA-p293-qw3h-jr36) não se aplica à Vercel. DoS de Server Actions (GHSA-p3m5-59mp-jv5r): sem `"use server"`. Restam avisos de cache e cabeçalhos; vários são só de self-hosting. Correção na mesma major: **≥ 16.4.5** (o npm sugere 16.5.0) |
| `websocket-driver` 0.7.5 | **crítica** + altas | T | `firebase` → `@firebase/database` → `faye-websocket` | não (Realtime Database não é usado) | Baixo. Atualização transitiva via firebase |
| `proxy-addr` 2.0.7 | **crítica** | T | `shadcn` → MCP SDK → express | não | Muito baixo (só `shadcn mcp`) |
| `cross-spawn` 7.0.6 | **crítica** (Windows) + altas | T | `@react-three/drei` → `cross-env`; `shadcn` → execa / MCP SDK / dotenvx; `eslint` (dev) | não (só scripts/CLI) | Baixo; vetores só em Windows |
| `@grpc/grpc-js` 1.9.16 / 1.14.4 | alta | T | `firebase` (Firestore) e `firebase-admin` (google-gax) | sim (cliente) | Baixo: o aviso afeta servidores gRPC; o jogo é cliente |
| `re2js` 2.8.6 | alta | T | `@firebase/firestore` | sim | Baixo (DoS por regex controlada pelo atacante) |
| `sharp` 0.35.3 | alta | T, opcional | `next` | não (`images.unoptimized`) | Baixo |
| `postcss` 8.5.6 / 8.5.19 | alta | **D (dev)** + T | build Tailwind/Next | não (build) | Baixo: exige CSS/source map maliciosos no build |
| `fast-uri`, `ip-address`, `body-parser`, `brace-expansion`, `js-yaml`, `minimatch`, `qs`, `zod` 3.25.76, `hono`, `@hono/node-server`, `@modelcontextprotocol/sdk`, `postcss-selector-parser` | alta / moderada | T | `shadcn` (CLI/MCP), parte em `eslint-config-next` (dev) | não | Muito baixo |
| `browserslist`, `baseline-browser-mapping`, `nanoid`, `source-map-js` | alta / moderada | T | toolchain de build (`next`, tailwind, coverage) | não | Muito baixo |
| `undici` 7.29, `systeminformation` | alta | T | `shadcn` → `@dotenvx/dotenvx` (só no `package-lock.json`) | não | Muito baixo |
| `uuid` 9.0.1, `@fastify/busboy`, `fast-xml-parser`, `gaxios`, `google-gax`, `teeny-request`, `retry-request`, `@google-cloud/*` | moderada / baixa | T | `firebase-admin` (Storage/Firestore) | parcial (só Firestore) | Baixo. A correção sugerida é `firebase-admin` 14.x (**major**): avaliar em tarefa própria |
| `firebase` 12.17.1 | alta (herdada) | D, prod | via `@firebase/firestore` | sim | Herdado de grpc-js/re2js. **Atenção:** o `npm audit fix --force` sugere `firebase@9.14.0`, um **downgrade de 3 majors**, que não deve ser aplicado |
| `firebase-admin` 13.10.0 | moderada (herdada) | D, prod | google-cloud | sim | Herdado; correção só na major 14 |
| `shadcn` 4.10.0 | alta (herdada) | D | ts-morph, zod | só o CSS | Muito baixo |

**Recomendação.** Uma única atualização de produção é justificada agora, e ainda depende de autorização: `next` 16.3.0 → 16.4.5+ (mesma major), com a suíte completa e E2E. As demais podem esperar uma manutenção de dependências. Mover `shadcn` para `devDependencies` exigiria tratar o `@import` de CSS e foge do escopo.

### 7.3 Versão mínima do Node

| Pacote | `engines.node` |
|---|---|
| `jsdom` 31.0.1 (dev) | `^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0` |
| `w3c-xmlserializer` 6.0.0 (dev, via jsdom) | `^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0` |
| `undici` 8.14.1 (dev, via jsdom) | `>=22.19.0` |
| `vitest` 5.1.2 | `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0` |
| `data-urls` 8 / `whatwg-url` 17 | `^22.14.0 \|\| >=24.0.0` |
| `next` 16.3.0 | `>=20.9.0` |

**Mínimo para desenvolver e testar: Node 22.22.2** (linha 22) ou **24.15.0** (linha 24), ou ≥ 26. O Node 22.18.0 local do proprietário não satisfaz `jsdom`/`w3c-xmlserializer`/`undici`. Só a aplicação em produção (`next`) roda a partir de 20.9.0, mas a toolchain de testes exige o mínimo acima. O CI usa `node-version: 22` (última 22.x) e o sandbox usa 22.22.3, ambos compatíveis. O `package.json` não declara `engines`; adicionar ou não é decisão do proprietário (não alterado).

## 8. Comandos executados

```bash
node scripts/build-offline.mjs            # build de produção (atual e cópia da baseline)
pnpm exec vitest run --config tests/perf/vitest.perf.config.ts api-harness     # API real
node tests/perf/measure.mjs               # medições no Chromium (ver README)
pnpm exec vitest run --config tests/perf/vitest.perf.config.ts derive.bench
PERF_SIZE=L pnpm exec vitest run --config tests/perf/vitest.perf.config.ts server-profile
pnpm audit --json; pnpm audit --prod --json; npm audit --package-lock-only --json
pnpm why cross-spawn --prod; pnpm why websocket-driver
```
