# Sprint 02 — Dia/noite e clima visual

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 01 aprovada | **Status:** **AGUARDANDO VALIDAÇÃO** (implementada em 2026-12-14; ver "Registro de implementação")

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Corrigir o escurecimento incompleto por volta das 19h e a diferença visual após F5; preservar relógio funcional.

## Implementação solicitada
Inspecione `clock.ts`, `CityScene.tsx` (`LiveDayNightController`), iluminação, fog, céu, `BuildingMesh`, HUD e `SYNC_TIME_STAGE`. Use a mesma fonte de tempo e fator de iluminação para céu, luzes, sombras e edifícios. Avalie chamada de `clock.getDelta()` dentro de `useFrame`, use delta recebido quando apropriado; evitar dois controladores sobrescrevendo estado visual. Transições contínuas de amanhecer/entardecer, estado noturno coerente sem refresh, sem alterar 1s=1min. Clima aqui significa correção visual relatada, não sistema meteorológico novo. Sincronize estado de trabalho sem depender de render a cada frame.

## Critérios de aceite e validação
Com relógio de teste, observar 18h, 19h, noite plena, amanhecer e virada de dia; F5 em cada etapa deve manter aparência equivalente. Reabrir após período offline e verificar HUD/edifícios/céu. Medir ausência de regressão no relógio, desempenho e viagens dia/noite.

## Defeitos conhecidos atribuídos a esta sprint (consolidação da baseline 0.6.0.2)

Os defeitos abaixo estão reproduzidos em `tests/regression/pending/` com um par
evidência + `it.fails`. Ao corrigi-los, o `it.fails` passa a falhar ("Expect test to
fail"). Mova a regra desejada para `tests/unit` ou `tests/integration` como teste
normal, apague a evidência e atualize `docs/BASELINE_0.6.0.2.md` §9.4,
`docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e `docs/PROGRESSO.md`. Nunca use
`it.skip` nem apague sem promover. Detalhes de cada KD em `docs/BASELINE_0.6.0.2.md`.

| KD | Defeito | Teste atual |
|---|---|---|
| KD-01 | Relógio perde 1 minuto em fronteiras exatas de segundo (divisão em ponto flutuante + `floor`; 21 000 ms → 20 min; 539 de 4321 amostras em 3 dias) | `tests/regression/pending/pure-logic.test.ts` |

A correção deve preservar 1 s real = 1 min de jogo e a sincronização visual desta sprint.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.

---

## Registro de implementação (2026-12-14)

**Base:** `newArena` @ `8df2290`. **Status:** AGUARDANDO VALIDAÇÃO. A versão não muda (0.6.0.2; `package.json` 0.1.0). Não houve migration, deploy, mudança de persistência nem nova dependência.

### Diagnóstico (arquivos, símbolos e evidências)

| # | Causa | Onde | Efeito relatado |
|---|---|---|---|
| D1 | `clock.getDelta()` chamado **dentro** do `useFrame`. O R3F chama `state.clock.getDelta()` no laço antes dos callbacks (`@react-three/fiber`, `events-*.cjs.dev.js` L16179). A segunda chamada devolve microssegundos, e `Math.min(1, delta × 8)` ≈ 0 | `components/game/CityScene.tsx`, `LiveDayNightController` | Céu, neblina e luzes **congelados** no valor do carregamento: escurecimento incompleto às 19h, e o F5 "corrigia" porque reinicializava o valor |
| D2 | Dois controladores: `<color attach="background">` e `<fog>` com args do estágio **do servidor** (binário), mais o controlador reescrevendo o fundo a cada quadro. Com args novos, o R3F recria os objetos | `CityScene.tsx` | Troca brusca e recriação do fundo e da neblina na virada |
| D3 | Janelas, luzes das casas e prédios usavam `state.timeStage`, que só muda depois da resposta do `SYNC_TIME_STAGE` | `CityScene.tsx`, `HouseLightPool.tsx`, `BuildingMesh` | Prédios atrasados em relação ao céu; janelas acendiam de uma vez (0 → 1) |
| D4 | Falha de rede no `SYNC_TIME_STAGE` era ignorada e o estágio local marcado como sincronizado: nunca havia nova tentativa | `hooks/useGame.tsx` | Moradores e tráfego presos no período anterior até o F5 |
| D5 | **KD-01**: `floor(((ms / 60000) / 24) × 1440)`. Em 21 000 ms o cálculo dá 20,999999999999996 e o `floor` resulta em 20 | `lib/game/clock.ts`, `createGameClock` | 539 de 4321 fronteiras de segundo perdiam 1 minuto |

### Solução e contratos

- **Fonte única:** `lib/game/dayNight.ts`.
  - `getDaylightFactor`, `getDayNightLighting`, `getNightIntensity` e `getDayNightState`, todas funções puras do relógio.
  - Curva (05:00–07:00 e 18:00–20:00) e paleta e intensidades **idênticas à baseline** (CLK-17/CLK-18): o visual noturno é preservado.
  - O minuto fracionário vem de `getGameMinuteOfDayPrecise` (`clock.ts`), com a mesma aritmética de `createGameClock` (CLK-22).
- **Controlador da cena:** recalcula o quadro a partir de `clockStartedAt` + `Date.now()`, sem estado acumulado e sem `getDelta`.
  - Fundo e neblina têm valores iniciais constantes e não são mais recriados.
  - Cores reutilizadas, sem alocar `Color` por quadro.
- **Prédios:** `hooks/useDayNightVisual.ts` verifica o relógio a 1 Hz (`useSyncExternalStore` com snapshot primitivo). O React só re-renderiza na troca de estágio e nos degraus de intensidade: 4 degraus de 1/4, no máximo 10 mudanças por dia de jogo (CLK-23, UI-41).
  - As janelas e as luzes do pool acompanham a escuridão do céu.
  - Na noite plena, o brilho é igual ao da baseline (0,9; UI-44).
  - A contagem de PointLights continua dependendo só do estágio, sem recompilar shaders (Sprint 00.2/P1 preservada).
- **Estado de trabalho:** o tráfego continua seguindo o estágio **autoritativo do servidor** (`state.timeStage`).
  - O `SYNC_TIME_STAGE` continua a 1 Hz por `setInterval`, nunca por quadro.
  - Uma falha agora é repetida com espera exponencial (5 s → 60 s; até 20 tentativas por transição, ≈ 16 min), sem pedidos simultâneos (CLK-25..28).
- **KD-01:** `elapsedGameMinutes = floor(elapsedMs × 1440 / msPerGameDay)`, com a multiplicação inteira antes da única divisão. É exato para qualquer instante até cerca de 198 anos. 1 s real = 1 min de jogo preservado.
  - **Contrato:** valores que antes caíam 1 minuto abaixo agora são exatos. As fronteiras DAY/NIGHT (06:00/18:00) **não** mudaram.
- **JSDoc de `getTimeStage`:** corrigido para o comportamento real (18:00 → 05:59 = NIGHT). Só comentário (O-02).
- **Sem mudança de dados nem de API:** `timeStage`, `clockStartedAt` e a ação `SYNC_TIME_STAGE` mantêm o formato. A Sprint 00.3 (Supabase) não é afetada.

### Testes automatizados (resultados reais, sandbox)

| Comando | Resultado |
|---|---|
| `pnpm lint` | 0 problemas |
| `pnpm typecheck` | sem erros |
| `pnpm test` | **450 aprovados + 5 falhas esperadas (455)** |
| `pnpm test:coverage` | aprovado; `lib/game/clock.ts` e `lib/game/dayNight.ts` com 100% de linhas e ramos |
| `CI_GATE_BUILD=offline pnpm test:ci` | **APROVADO** (typecheck, lint, unit + integração 445, regressões 5 + 5 falhas esperadas, `next build`) |
| `pnpm test:matrix` | 455 casos; KD-01 na tabela de promovidos (✅) |
| E2E (Chromium/WebKit), Firebase/Auth Emulator | **não executados no sandbox** (sem browsers Playwright e sem Java); executados pela CI do PR |

- **Protocolo do KD-01:** depois da correção, o `it.fails` passou a falhar ("Expect test to fail") e a evidência também. Só então a regra desejada foi promovida para `tests/unit/clock.test.ts` (CLK-14..16) e a evidência foi apagada.
- **Novos testes:**
  - CLK-17..24 (curva, paleta, equivalência após F5, reabertura após período offline, continuidade, mesma fonte de tempo, degraus, normalização);
  - CLK-25..28 (sincronização);
  - UI-40 (guarda: sem `getDelta` no controlador);
  - UI-41..44 (hook e janelas).
- **Falhas esperadas preservadas:** KD-03, KD-12, KD-19 (03), KD-06 (00.4) e KD-04 (13).

### Roteiro de validação manual

Em `docs/ROTEIRO_VALIDACAO_MANUAL.md` §8.

### Riscos e pendências

- **Relógio do dispositivo:** céu e prédios usam o relógio do navegador, como o HUD já fazia. Um relógio de dispositivo errado desloca o horário visual em relação ao servidor. Isso é preexistente e fica fora do escopo; a correção de offset servidor/cliente pode ser avaliada na 00.4 (motor temporal).
- **Transições:** a aparência das janelas mudou intencionalmente. Antes elas acendiam de uma vez às 18:00; agora sobem em degraus entre 18:27 e 19:34 e apagam às 06:00. Na noite plena o resultado é igual ao da baseline. Se o proprietário preferir o acendimento imediato, basta um ajuste de parâmetro (`getNightIntensity`).
- **GPU real e Safari real:** não verificáveis no sandbox. FPS na virada deve ser observado no painel F3 (roteiro §8.6).
- **Decisões de balanceamento:** nenhuma.
