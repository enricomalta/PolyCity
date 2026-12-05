# Sprint 00.2 — Otimização de desempenho

Inserida antes da Sprint 01, a partir de `docs/DIAGNOSTICO_DESEMPENHO.md`. Base: `newArena` `1f78189`.
A sprint não muda gameplay, regras, versão (0.6.0.2; `package.json` 0.1.0), regras do Firebase nem dependências.

## 1. Escopo autorizado

| Item | Situação |
|---|---|
| P1 — luzes noturnas sem recompilar shaders | **feito** (`cd83b72`) |
| P4 — invalidação de `memo` na cena | **feito** (`db416c4`) |
| P5 — cache da malha viária e das rotas | **feito** (`4f238e1`) |
| P6 — `deriveState` e redes de energia/água/esgoto | **feito** (`42199b9`) |
| Painel F3 (PolyCity DevTools): precisão e histórico | **feito** (`dcb58a5`, commit próprio, não é otimização) |
| P2 (instancing), P3 (sombras), P7 (respostas parciais) | **não implementados** (fora da autorização); ver §5 |

Um commit por otimização, na ordem P6 → P5 → P4 → P1 → F3. Cada um passou por typecheck, lint e `pnpm test` isoladamente.

## 2. O que mudou

### P6 — servidor (`lib/game/utilityNetwork.ts`, `lib/game/economy.ts`)
- `deriveState` calculava a conectividade de energia e de água/esgoto **uma vez por construção** (O(construções × rede)). Agora calcula `getUtilityFlow` uma vez por `deriveState` e consulta o resultado por construção (`hasBuildingUtility` ≡ `touchesTiles(flow.tiles)`).
- A busca em largura usa fila com índice (sem `queue.shift()`).
- Regras de componente/borda, valores econômicos, validação de construção, atomicidade (transações), segurança e autoridade do servidor: **inalterados**.
- Equivalência: `tests/support/legacyUtility.ts` guarda o algoritmo antigo; `tests/unit/utility-equivalence.test.ts` (PERF-01..04) compara os dois em corpus aleatório com semente (rng) e em cenários de borda.

### P5 — tráfego (`lib/game/traffic.ts`)
- O conjunto de ruas era recriado em cada BFS, e as rotas recalculadas a cada resposta do servidor.
- Agora há um índice da malha viária identificado por uma **assinatura** (tiles de rua abertos, ordenados, mais as ruas de borda, incluindo as fechadas). Qualquer mudança na assinatura descarta **todo** o cache: construir, demolir, fechar/abrir via, mudar conectividade.
- Memo de caminhos limitado a 4.096 entradas; os caminhos devolvidos são cópias (o chamador pode mutá-los sem corromper o cache).
- Ocupação e destinos **não** são cacheados (mudam a cada resposta). Quantidade de veículos: inalterada.
- Equivalência: `tests/support/legacyTraffic.ts` + `tests/unit/traffic-cache.test.ts` (PERF-05..09), incluindo "rota não fica obsoleta" após construir/demolir/fechar.

### P4 — cena (`Building.tsx`, `Road.tsx`, `Bridge.tsx`, `CityScene.tsx`, `lib/game/roadRender.ts`)
- `BuildingMesh` recebia `position` como array novo a cada render (anulava o `memo`); `Road`/`Bridge` não tinham `memo`; `Bridge` recebia a lista inteira de construções.
- Agora as props são primitivas (`x`, `z`, máscaras de conexão calculadas por `roadMaskAt`/`bridgeMasksAt`), com `memo` nos três.
- `tests/unit/components/scene-memo.dom.test.tsx` (PERF-10..14), contando renders reais:
  - resposta só econômica → **0** construções re-renderizadas;
  - ocupar uma casa → só essa casa;
  - construir uma rua → 2 ruas (a nova e a vizinha); demolir → 1;
  - anoitecer → só as construções (janelas);
  - máscaras idênticas à lógica antiga.
  Remover o `memo` faz 4 desses testes falharem (verificado e restaurado).

### P1 — iluminação noturna (`lib/game/nightLights.ts`, `components/game/HouseLightPool.tsx`, `Building.tsx`)
- **Causa (C1):** cada residência ocupada montava uma `PointLight` à noite. No three.js o número de luzes faz parte da chave do programa de **todo** material iluminado: cada casa ocupada à noite, o anoitecer e o amanhecer forçavam a recompilação (link) de todos os programas — os congelamentos com 0 FPS e sem Long Task (o link acontece no processo da GPU).
- **Agora:**
  - pool **fixo de 8 `PointLight`** (cor `#ffc46b`, intensidade 0,7, alcance 2,2): invisíveis de dia (contagem igual à da baseline, 0) e sempre 8 à noite. A cada 0,3 s são reposicionadas nas residências ocupadas mais próximas do foco da câmera — só uniforms, sem recompilar;
  - **toda** residência ocupada acende as janelas à noite (emissivo quente `#ffc46b`, intensidade 0,9) — o visual noturno é preservado e passa a valer para todas as casas, não só para as que têm luz;
  - a variante dia/noite que não está em uso é pré-compilada com `compileAsync` (debounce de 1 s quando o conjunto de materiais muda), então a primeira troca também não trava.
- **Prova:** `tests/unit/nightLights.test.ts` (PERF-15..19) usa o `WebGLLights` real do three.js: 40 ocupações noturnas mantêm `state.version` constante; a regra antiga gerava 11 estados distintos em 10 ocupações. `tests/unit/components/night-lights.dom.test.tsx` (PERF-20..21) garante as janelas acesas e a ausência de `PointLight` por casa.
- Ambiente/hemisférica/direcional: inalteradas. A transição contínua dia/noite continua na Sprint 02.

### Painel F3 (`lib/game/performance/tracker.ts`, `performance.ts`, `PerformanceMonitor.ts`, `DevTools.tsx`)

**Por que FPS, frame time e frame máximo zeravam juntos.** O painel publicava a cada 250 ms e zerava a contagem de quadros e o máximo **a cada publicação**. Quando nenhum quadro chegava no intervalo (thread ou GPU parada, aba oculta), os três viravam 0 ao mesmo tempo; quando a pausa terminava, o quadro longo aparecia por uma única publicação e sumia na seguinte. Além disso:
- os indicadores do three.js vinham de `gl.info` com `autoReset`, que guarda só a **última** chamada de render do quadro (sombra, `ContactShadows` ou a cena), não o total;
- sem `rendererInfo` naquela janela, os valores do three.js também zeravam;
- o observador de Long Tasks guardava só a contagem e a última duração.

**Agora:**
- histórico de 60 s (buffer circular); FPS atual, mínimo, médio e máximo; frame time atual, p95, p99 e máximo em 60 s; engasgos ≥ 50 ms;
- estados explícitos: **aguardando** (antes do 1º quadro), **sem amostras** (nenhum quadro desde a última leitura), **aba oculta** e **parado há X ms**. Valor ausente aparece como "—", nunca 0;
- **congelamentos ≥ 200 ms** viram eventos que só o botão de reset apaga, com: duração; Long Task sobreposta (sim/não e duração); shaders criados durante a pausa; atualização do estado da cidade até 1 s antes (por exemplo "ocupação 47→48", "período DAY→NIGHT", "economia");
- draw calls/triângulos = **total do quadro** (`autoReset` desligado, leitura e reset no início do quadro); geometrias, texturas, programas e total de shaders compilados desde o reset;
- histórico de Long Tasks (incluindo as anteriores à abertura do painel), heap atual e pico;
- custo: O(1) por quadro; o snapshot só é calculado com o painel aberto; **nenhum render extra da cena**.
- Testes: `tests/unit/performance-tracker.test.ts` (PERF-22..30, relógio injetado) e `tests/unit/components/devtools.dom.test.tsx` (PERF-31..32: "—" sem quadros; o congelamento continua listado após várias atualizações de 250 ms).

**Correção após a validação manual — FPS mínimo/médio/máximo de 60 s.**
- **Sintoma (proprietário):** renderização estável (FPS atual 74–76, frame 13,3 ms, p95 13,6 ms, p99 ~14 ms, 0 engasgos, 0 congelamentos), mas "FPS mínimo" alternando entre 5 e ~42.
- **Causa confirmada:**
  - os segundos eram alinhados ao início do monitor, e o mais antigo da janela era **cortado** pelo limite móvel de 60 s (agora − 60 s quase nunca cai numa fronteira de segundo);
  - esse segundo truncado só tinha parte dos quadros e virava o mínimo;
  - reprodução determinística a 75 FPS exatos: o mínimo antigo percorria **1 → 18 → 37 → 56 → 74**, conforme a fase da leitura de 250 ms;
  - o médio também caía um pouco (74,4), por causa desse mesmo segundo.
- **Também corrigido:**
  - o primeiro segundo após abrir ou resetar o monitor era incompleto;
  - acima de 240 FPS o buffer descartava o começo da janela;
  - logo após iniciar o monitor, o FPS atual contava quadros de menos de 1 s como se fosse 1 s;
  - os segundos com a aba oculta (o navegador suspende os quadros) entravam como 0 FPS, e o intervalo oculto entrava no p99 e no frame máximo.
- **Correção (só em `lib/game/performance/tracker.ts`):**
  - entram apenas **segundos completos**: inteiramente dentro dos 60 s, depois do primeiro quadro e cobertos pelo histórico retido;
  - FPS do segundo = quadros chegados nele ÷ 1 s;
  - FPS atual = quadros do último segundo ÷ duração real coberta;
  - intervalos com aba oculta ficam fora, mas continuam registrados como evento "aba oculta".
- **Sem filtros nem suavização:** segundos com queda real, inclusive congelamento em andamento (0 quadros), entram com o valor medido.
- **Testes `tests/unit/performance-fps-window.test.ts` (PERF-33..42)**, com timestamps determinísticos:
  - 75 FPS estáveis em 236 leituras de 250 ms;
  - jitter de vsync de ±1,5 ms;
  - consistência FPS × frame time a 30, 60, 75 e 144 FPS;
  - monitor recém-iniciado;
  - queda real de 20 FPS e pausa de 180 ms;
  - limite exato da janela;
  - 300 FPS acima da capacidade do buffer;
  - congelamento em andamento;
  - aba oculta.
  O código anterior falha em 4 deles (PERF-33, 35, 41 e 42).
- Motor de renderização, `PerformanceMonitor` e regras do jogo: inalterados.

**Ajuste final do DevTools (revisão `00.2-r3`) — após a validação do PR #4.**

*Relatos do proprietário:*
1. 75 FPS estáveis. Logo após o reset: mín 74, méd 74,9, máx 75. Depois de completar 60 s: mín 58 e oscilando, méd 74,7, máx 76, com 4.499 quadros, p99 15,3 ms, frame máximo 20,1 ms, 0 engasgos, 0 congelamentos e 0 Long Tasks.
2. Aba oculta ~11 s. Na volta: mín 0, méd 60,2, frame máximo 11.051,7 ms, 1 congelamento "aba oculta · sem long task".

*Investigação (reprodução determinística, relógio simulado):*
- **Consistência interna do relato 1.** Numa mesma leitura, "4.499 quadros nos últimos 60 s" com "média 74,7" é impossível no código do PR #4. Os segundos completos cobrem pelo menos 59 dos 60 s, então teriam ≥ 4.423 quadros, ou seja, média ≥ 74,97. No código do PR #3 (`dcb58a5`) é exatamente o esperado: (59 × 75 + 58) / 60 = 74,7, com o segundo truncado entrando no mínimo e no médio.
- **Consistência interna do relato 2.** No código do PR #4, um evento marcado "aba oculta" implica que o mesmo intervalo foi marcado como oculto e excluído do frame máximo e do FPS. Então "aba oculta" com frame máximo de 11 s e mínimo 0 é impossível no PR #4, e é exatamente o comportamento do PR #3.
- **Replay dos dois cenários nas duas versões:**

| Cenário | PR #3 (`dcb58a5`) | PR #4 (`a1b3557`) | Proprietário |
|---|---|---|---|
| 1: mín antes de 60 s | 73, estável | 74, estável | 74 |
| 1: mín depois de 60 s | **oscila 11–74** (ex.: mín 56, méd 74,7, 4.500 quadros) | 74, estável | **58 oscilando, méd 74,7, 4.499** |
| 2: aba oculta 11 s | **mín 0, méd 61,1, frame máx 11.055, 1 congel. "aba oculta"** | mín 74, frame máx 13,3; **mas 1 congelamento de 11 s** | **mín 0, méd 60,2, máx 11.051,7, 1 congel. "aba oculta"** |
| 2 + último rAF já oculto | mín 0, máx 11.053, evento não oculto | **mín 0, máx 11.053, evento não oculto** | — |

*Causa raiz:*
- **Relato 1:** é o defeito da janela truncada, já corrigido no PR #4. Os números do proprietário coincidem com o código do PR #3, e o código do PR #4 não oscila em nenhum cenário (PERF-43/44/45/49/52 passam nele). O mais provável é que o navegador ainda executava o pacote anterior: cache do navegador, servidor de desenvolvimento não reiniciado ou cópia local não atualizada. Por isso o rodapé do painel passa a mostrar a **revisão do monitor** (`00.2-r3`).
- **Relato 2:** além do PR #3, o código do PR #4 tinha dois defeitos reais:
  - a ocultação era um sinalizador por intervalo que o próprio quadro zerava. Se o navegador executasse um último `requestAnimationFrame` depois do `visibilitychange` (já oculto), o sinalizador sumia e os 11 s até a volta entravam como **um quadro real** (mín 0, frame máximo 11 s, congelamento);
  - mesmo reconhecida, a ocultação contava como congelamento (quantidade e duração acumulada).
- **Capacidade do buffer:** 240 Hz × 60 s era exatamente o limite. Com variação natural, o início da janela podia sair do histórico a 240 Hz. Esses segundos já eram descartados (nunca entravam truncados), mas a capacidade passou a 60 s a 300 Hz.
- **Também revisados, sem defeito no PR #4:** limites inicial e final da janela; segundos parciais; alinhamento dos intervalos; FPS × frame time; leituras de 250 ms (ler mais vezes não altera nada, PERF-53).

*Correção (só `tracker.ts`, `performance.ts` e o painel):*
- **Períodos ocultos registrados por tempo:**
  - `visibilitychange` hidden/visible, mais `pagehide`/`pageshow`;
  - como reserva, a leitura de `document.visibilityState` a cada quadro e a cada leitura do painel.
- **Intervalo que toca um período oculto é suspensão, não quadro.** Inclui o intervalo entre o último quadro antes da ocultação e o primeiro após a volta. Fica fora de:
  - FPS mín/méd/máx e FPS atual;
  - frame time, p95/p99 e frame máximo;
  - engasgos;
  - congelamentos e sua duração acumulada.
  Os segundos que tocam a suspensão não entram no FPS de 60 s.
- **Suspensões registradas à parte:** seção "Renderização suspensa (aba oculta)", com quantidade, tempo e lista.
- **Congelamento real com a aba visível continua entrando em tudo**, inclusive 0 FPS. Sem suavização, filtro ou mínimo fixo.

*Testes (relógio simulado; 300 s rodam em < 1 s):*
- `tests/support/perfSim.ts` simula o navegador:
  - quadros na grade de vsync com atraso de callback reprodutível (semente);
  - leitura do painel a cada 250 ms com deriva de `setInterval`;
  - quatro ordens de eventos de troca de aba.
- `tests/unit/performance-long-run.test.ts` (PERF-43..53):
  - 75 FPS por 30, 60, 120 e 300 s;
  - monitores de 60, 75, 120, 144 e 240 Hz por 150 s, com o buffer enchendo e descartando;
  - replay dos dois relatos;
  - troca de aba antes e depois dos 60 s nas quatro ordens;
  - intervalo da volta não conta como quadro;
  - reset (inclusive com a aba oculta);
  - queda real por vsync perdido, visível por exatamente 60 s;
  - congelamentos reais visíveis;
  - congelamento seguido de ocultação;
  - limite da janela;
  - leituras que não alteram valores.
- `tests/unit/components/devtools.dom.test.tsx` PERF-54: `visibilitychange` real do documento até o painel, mais a revisão exibida.
- Atualizados para a nova regra (definida pelo proprietário: ocultação não é congelamento): PERF-28 e PERF-41. Agora exigem 0 congelamentos e 1 suspensão.

*Detecção nas versões anteriores (os mesmos 43 testes do monitor; só para compilar, as versões antigas receberam `markVisible` vazio e as constantes novas):*

| Versão | Falhas | Por defeito do algoritmo | Só por falta dos campos novos |
|---|---|---|---|
| PR #3 `dcb58a5` | 26 | 22: mínimo a 1–2 FPS em todos os monitores, janela truncada, aba oculta com mín 0 e frame de 11 s, queda real distorcida | 4 (PERF-31, 32, 50, 54) |
| PR #4 `a1b3557` | 13 | 9: aba oculta contada como congelamento; último rAF oculto apaga a ocultação (mín 0, intervalo de 11 s contado como quadro) | 4 (PERF-31, 32, 50, 54) |

Os testes do relato 1 (PERF-43/44/45/49/52) passam no PR #4 e falham no PR #3.

**Como ler os números do proprietário (69 FPS, 1.168 draws etc.).** Os 1.168 draw calls do painel antigo eram só da última chamada de render. O painel novo mostra o total do quadro, então o número **sobe** sem que a cena tenha mudado.

## 3. Medições antes × depois

### 3.1 Método
- Mesmas ferramentas e cenários do diagnóstico (`tests/perf/`; ver `docs/DIAGNOSTICO_DESEMPENHO.md` §2).
- Builds de produção (`scripts/build-offline.mjs`), um por etapa:
  - **antes** = `1f78189`;
  - **P5+P6** = `4f238e1`;
  - **+P4** = `db416c4`;
  - **final** = `dcb58a5` (P1 + F3).
- Chromium headless com SwiftShader, 2 vCPU, sem GPU. Modo **null-draw** (desenho no-op; compilação de shader real), 90 s, 1280×720.
- Relógio de jogo: 1 min de jogo = 1 s real. Horários:
  - dia 10:00;
  - anoitecer 17:10 → atravessa 18:00;
  - noite 19:10, com ocupações noturnas reais (carros chegando e `OCCUPY`);
  - amanhecer 05:10 do dia 2 → atravessa 06:00.
- Cenário: M = 621 construções / 480 cidadãos; L = 1.647 / 1.452.

> **FPS de renderização por software nunca representa uma GPU real.** Os números servem para comparar versões na mesma máquina. Os indicadores que transferem para o hardware do proprietário são as recompilações de shader, as pausas e as latências de CPU/servidor.

### 3.2 Consolidado (antes `1f78189` → final)

| Caso (M salvo indicação) | FPS méd. | p95 / p99 / máx (ms) | pausas >250 ms / >500 ms | relinks de shader | draws/quadro | heap mín–máx (MB) |
|---|---|---|---|---|---|---|
| Dia | 11,5 → **11,9** | 150/217/333 → **133/167/233** | 3/0 → **0/0** | 0 → 0 | 7.125 → 7.124 | 65–152 → 65–141 |
| Anoitecer | 7,1 → **12,4** | 250/667/817 → **133/150/367** | 31/16 → **1/0** | **51 → 0** | 7.125 → 7.121 | 67–203 → 65–153 |
| Noite com ocupações | 6,2 → **13,0** | 433/633/933 → **133/167/200** | 41/20 → **0/0** | **87 → 0** | 7.125 → 7.121 | 71–249 → 65–144 |
| Amanhecer | 8,8 → **11,8** | 217/567/667 → **133/167/250** | 29/14 → **0/0** | **54 → 0** | 7.125 → 7.125 | 70–204 → 68–139 |
| L dia | 5,1 → **6,7** | 483/617/733 → **200/283/383** | 46/16 → **7/0** | 0 → 0 | 15.055 → 15.055 | 135–293 → 131–274 |

Outros resultados:
- `getProgramInfoLog` é onde o Chromium espera o link de programa. O tempo gasto nessa chamada caiu de 1,9 s para 0,02 s no anoitecer, e de 2,8 s para 0 à noite.
- Programas ao final: 61–100 antes; **16** depois, constante (as variantes dia e noite já pré-compiladas).
- A única pausa >250 ms do anoitecer final ocorre no 1º quadro (t = 0,1 s), no carregamento.
- As 7 pausas restantes no L dia (283–333 ms) não coincidem com respostas da API nem com compilação de shader: são o custo de base de ~15 mil draws por quadro (C2) e de GC.

**Anoitecer com rasterização real** (M, 480×270, 100 s; custo de fragmento real em CPU):

| | FPS | p95 / p99 / máx (ms) | pausas >1 s | relinks | tempo em link |
|---|---|---|---|---|---|
| antes | 1,6 | 2.633 / 4.417 / 4.450 | 25 | 21 | 14,7 s |
| final | 2,5 | 667 / 1.183 / 1.617 | 5 | **0** | 0,2 s |

As pausas que restam no modo raster vêm do próprio SwiftShader desenhando ~7 mil draws em CPU, não de compilação.

### 3.3 Por otimização (null-draw)

| Caso | antes | P5+P6 | +P4 | +P1 (final) |
|---|---|---|---|---|
| Anoitecer M: FPS · p99 · pausas >250 · relinks | 7,1 · 667 · 31 · 51 | 8,1 · 600 · 24 · 48 | 8,3 · 550 · 19 · 45 | **12,4 · 150 · 1 · 0** |
| Noite M: FPS · p99 · pausas >250 · relinks | 6,2 · 633 · 41 · 87 | 6,7 · 600 · 38 · 87 | 6,0 · 567 · 38 · 96 | **13,0 · 167 · 0 · 0** |
| L dia: FPS · p95 · p99 · pausas >250 | 5,1 · 483 · 617 · 46 | 6,5 · 217 · 250 · 7 | 6,8 · 183 · 233 · 3 | 6,7 · 200 · 283 · 7 |

Leitura:
- **Congelamentos ao anoitecer, à noite e ao amanhecer:** quem resolve é o P1. P4–P6 quase não mudam esses casos, porque a pausa vinha do link de shader.
- **Pausas diurnas em cidade grande:** P5+P6 resolvem a maior parte, porque tiram o recálculo de rotas e o `deriveState` caro do caminho de cada resposta.
- A variação entre "+P4" e "final" no L dia está dentro do ruído do ambiente (2 vCPU compartilhadas); o P1 não altera nada de dia.
- O número de relinks à noite varia de execução para execução (45–96), porque depende de quantas casas são ocupadas durante a janela de medição.

### 3.4 Servidor, rotas e `deriveState` (CPU, `tests/perf/derive.bench.perf.ts` e `server-profile.perf.ts`)

| Métrica (ms) | S | M | L |
|---|---|---|---|
| `deriveState` | 11,27 → **0,25** | 104,05 → **0,45** | 832,49 → **1,38** |
| ação do servidor (OCCUPY, ponta a ponta sobre `fakeDb`) | 12 → **2** | 150 → **6** | 942 → **17** |
| últimas 10 ocupações | 15 → **5** | 131 → **16** | 962 → **57** |
| rotas de trabalho, malha inalterada (cache) | 11,03 → **0,17** | 21,12 → **0,78** | 191,21 → **0,85** |
| rotas de trabalho, malha nova | 4,31 → **2,07** | 17,92 → **7,79** | 192,54 → **52,88** |

Notas:
- Perfil do servidor L (8 OCCUPY consecutivos): 921–1.083 ms → **60–90 ms**.
- O `JSON.parse` da resposta no cliente não mudou (L ≈ 2,6 ms).
- As contagens de rotas variam entre execuções (cenários aleatórios por execução). Não são dados de equivalência; a equivalência está nos testes PERF-01..09.

### 3.5 Não medido
- GPU real, Safari/WebKit e dispositivos móveis.
- Firestore real e emulador do Firestore (sem Java no ambiente). As latências do servidor são só CPU, sobre o `fakeDb`.
- O FPS na máquina do proprietário. O roteiro da §8 pede a leitura do novo F3.

## 4. Risco do tamanho do documento no Firestore (C6)
- O estado da cidade é um único documento e cada ação devolve o estado inteiro.
- Tamanho medido da resposta: M ≈ 300–365 KB; **L ≈ 760–790 KB**. O limite de documento do Firestore é **1 MiB** (1.048.576 bytes).
- Cidades um pouco maiores que a L (≈ 2.100+ construções com a mesma densidade de cidadãos) podem passar a **falhar na gravação**. O erro vem do Firestore, não do jogo, e a ação é recusada inteira.
- A Sprint 00.2 não muda o modelo de dados (fora do escopo).
- Recomendações para decisão do proprietário:
  1. monitorar o tamanho do documento: alerta acima de ~800 KB;
  2. dividir cidadãos/construções em subcoleções ou documentos por região. É mudança de modelo, exige migração e sprint própria;
  3. o P7 (respostas parciais) reduz o tráfego e o parse, mas **não** resolve o limite, que é de armazenamento.

## 5. P2, P3 e P7 ainda são necessários?

| Proposta | Ainda necessária? | Motivo |
|---|---|---|
| P2 — instancing / geometrias compartilhadas | **Sim, para cidades grandes; não urgente** | Os draws continuam iguais (7.100 no M; 15.000 no L) e são o principal custo restante por quadro: no L as pausas de 283–333 ms não têm outra causa medida. Na cidade do proprietário (menor que o M; 69 FPS em GPU real) o ganho é menor. Recomendo reavaliar com a leitura do F3 novo |
| P3 — `ContactShadows` estático | **Opcional** | Reduz o custo de base (~2,6 renders da cena por quadro), mas muda o visual (as sombras de contato dos carros deixariam de se mover). Decisão visual do proprietário |
| P7 — respostas parciais | **Não por desempenho; sim pelo risco C6** | Depois de P4/P5 uma resposta não re-renderiza a cena nem recalcula rotas; o custo restante é o parse (~2,6 ms no L). O motivo para fazê-lo é o tráfego e o caminho até o limite de 1 MiB (§4), não o FPS |

## 6. Dependências e segurança (proposta separada; nada foi alterado)

### 6.1 Node mínimo e npm
- **Node mínimo para desenvolver e testar: 22.22.2 (linha 22) ou 24.15.0 (linha 24), ou ≥ 26.** A exigência vem de `jsdom` 31, `w3c-xmlserializer` 6 e `undici` 8 (dev).
- Só a aplicação em produção (`next` 16.3.0) roda a partir de 20.9.0.
- O Node 22.18.0 local do proprietário **não** atende a toolchain de testes.
- Nenhum `engines`/`.nvmrc` foi adicionado; é decisão do proprietário.
- Os dois lockfiles foram mantidos e nenhuma dependência mudou nesta sprint, então o `npm ci` continua funcionando como antes.

### 6.2 Vulnerabilidades críticas do `next` 16.3.0 (`pnpm audit`, 2026-12-04)

| ID | Afetadas | Corrigida em | Aplica-se ao PolyCity? |
|---|---|---|---|
| GHSA-2xp9-vwfh-vxw4 — RCE no Image Optimization (AVIF) | ≥16.0.0 <16.3.3 | 16.3.3 | **Mitigada:** `images.unoptimized: true`; `next/image` (login e página inicial) não usa o otimizador |
| GHSA-2464-fhr4-w9xw — RCE no Image Optimization (SVG) | ≥16.0.0 ≤16.4.0 | 16.4.1 | **Mitigada** (idem) |
| GHSA-vcvr-r3jv-pc5j — RCE em `next/og` `ImageResponse` | ≥16.2.0 <16.3.6 | 16.3.6 | **Não:** `next/og` não é usado |
| GHSA-673q-mjm6-r5xr — RCE em funções `use cache` com typed arrays | ≥16.0.0 ≤16.4.0 | 16.4.1 | **Não:** sem `use cache` |
| GHSA-p293-qw3h-jr36 — RCE em servidores Windows | ≥16.0.0 <16.3.3 | 16.3.3 | **Não:** Vercel/Linux |

Também altas:
- GHSA-cjq9-62q9-8jv4 (SSRF no Image Optimization, <16.3.8): mitigada pelo `unoptimized`;
- GHSA-p3m5-59mp-jv5r (DoS com Server Actions, ≤16.4.0): sem `"use server"` no código.

Há ainda 11 moderadas e 1 baixa. A maioria trata de cache/self-hosting/Edge, que o projeto não usa; a mais nova correção exigida é **16.4.5**.

### 6.3 Proposta (não executada; depende de autorização)
1. Branch/PR próprio, separado das otimizações: `next` 16.3.0 → **16.4.5 ou superior na mesma major** (16.5.0 é a mais recente da linha 16), com `eslint-config-next` alinhado. Atualizar os dois lockfiles com `pnpm install` e `npm install --package-lock-only`; **sem** `npm audit fix --force`.
2. Gate: typecheck, lint, `pnpm test`, `test:ci` com build, E2E Chromium e uma validação manual curta (login, carregar cidade, construir, noite).
3. As demais (transitivas de `firebase`, `firebase-admin` e `shadcn`) ficam para uma manutenção de dependências:
   - **não** aplicar a sugestão `firebase@9.14.0` do `npm audit`, que é um downgrade de 3 majors;
   - `firebase-admin` 14 é major e precisa de avaliação própria.

## 7. Testes
- `pnpm test`: 35 arquivos, **388 aprovados + 9 falhas esperadas** (KD pendentes, `it.fails`), já com o ajuste final do DevTools (`00.2-r3`). Correção do PR #4: 366 + 9. Entrega inicial da sprint: 356 + 9. Antes da sprint: 324 + 9.
- Novos testes:
  - PERF-01..09 (equivalência P6/P5);
  - PERF-10..14 (memo P4);
  - PERF-15..21 (P1);
  - PERF-22..32 (F3);
  - PERF-33..42 (FPS mín/méd/máx de 60 s, correção pós-validação);
  - PERF-43..54 (execuções longas, monitores de 60–240 Hz, aba oculta, reset; ajuste final).
- Na matriz, todos ficam na área "Desempenho (equivalência e regressão, Sprint 00.2)".
- Gates executados no ambiente local:

| Gate | Resultado |
|---|---|
| `pnpm typecheck` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm test` | 388 + 9 falhas esperadas (PR #4: 366 + 9; entrega inicial: 356 + 9) |
| `pnpm test:matrix` | 397 casos, exit 0 (PR #4: 375; entrega inicial: 365). Corrigida a regra da área: o prefixo `PER` (perfil) também capturava `PERF` |
| `pnpm test:runner-canary` | OK (o Vitest falha quando deve) |
| `CI_GATE_BUILD=offline pnpm test:ci` | APROVADO (typecheck, lint, unit + integração com cobertura, regressões pendentes, build de produção) |
| `pnpm test:e2e` (Chromium local) | entrega inicial: 12 aprovados, 3 pulados (dependem do Firestore Emulator). No ajuste final (`00.2-r3`) **não executado localmente** (o ambiente recriado não tinha o Chromium local); E2E Chromium e WebKit executados pela CI do GitHub |

- A CI do GitHub roda no PR e no merge (resultado no relatório).

## 8. Roteiro de validação manual (proprietário)
1. `pnpm install` (ou `npm ci`) com Node ≥ 22.22.2 e `pnpm dev`. Abrir a cidade e pressionar **F3**.
2. **De dia**, por ~1 min: o painel mostra FPS atual/mín/méd/máx e frame p95/p99/máx. Os valores não zeram juntos a cada atualização, e "Congelamentos" fica em 0.
3. Esperar o **anoitecer (18:00)**:
   - as casas ocupadas acendem as janelas;
   - perto da câmera algumas casas iluminam o entorno;
   - o jogo **não** congela;
   - "Shaders compilados" sobe no máximo uma vez, ou não sobe.
4. **À noite**, ocupar casas (esperar os carros chegarem ou mover a câmera para outras casas):
   - sem travadas;
   - "Congelamentos" continua 0;
   - as luzes acompanham a câmera.
5. Esperar o **amanhecer (06:00)**: janelas apagam, sem travada.
6. Construir e demolir ruas e casas: o tráfego segue as ruas novas, desvia das demolidas e não some carro.
7. Alternar de aba e voltar:
   - durante a ocultação o painel mostra "Aba em segundo plano";
   - na volta, FPS mín/méd, frame máximo, p99, engasgos e congelamentos **não** mudam;
   - o tempo aparece só em "Renderização suspensa (aba oculta)".
8. **Antes de validar o monitor**, conferir no rodapé do painel a revisão **`monitor 00.2-r3`**. Se aparecer outra revisão, ou nenhuma:
   - atualizar a cópia local (`git pull` na `newArena`);
   - parar o `pnpm dev`, apagar a pasta `.next` e iniciar de novo;
   - recarregar a página sem cache (Ctrl+Shift+R).
9. FPS por mais de 2 min sem mexer em nada: mín/méd/máx ficam a ±1 do FPS atual também **depois** dos 60 s. Uma queda real (ex.: girar a câmera sobre a cidade inteira) aparece no mínimo e sai depois de 60 s.
10. Se houver travada:
   - anotar o que o painel lista (duração, "sem long task"/"long task", "+N shaders", "estado: …");
   - enviar a captura;
   - o botão ↺ zera o histórico.

## 9. Pendências e limites
- **Não executado:**
  - GPU real, WebKit/Safari, Firestore Emulator (sem Java no ambiente);
  - `pnpm build` com rede (as fontes do Google exigem rede; usado `scripts/build-offline.mjs`).
- P2, P3 e P7 não implementados (§5). Atualização do `next`: proposta (§6.3).
- Nenhuma mudança em regras do Firebase, deploy, `main` ou versão.
