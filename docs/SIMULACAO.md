# Simulação — PolyCity 0.6.0.2 (baseline)

> Sprint 00 (economia reescrita na Sprint 01, §2). Fórmulas **atuais** extraídas do código e fixadas por testes (IDs entre colchetes, ver `docs/MATRIZ_DE_TESTES.md`).
> "Atual" ≠ "desejado": onde o comportamento diverge da regra esperada há um `KD-xx` (`docs/BASELINE_0.6.0.2.md`). Nada aqui é especificação das sprints futuras.

## 1. Tempo

### 1.1 Relógio do jogo — `lib/game/clock.ts` ✅
- Configuração real: `DEFAULT_GAME_CLOCK_CONFIG = { realMinutesPerGameDay: 24, initialGameMinute: 420 }`.
  - 24 min reais = 1440 min de jogo → **1 s real = 1 min de jogo** [CLK-01, CLK-02, CLK-04].
  - O mundo começa no **dia 1, 07:00** (`clockStartedAt` = criação da cidade) [CLK-01]; virada de hora/dia [CLK-05].
  - ✅ O JSDoc dizia "20 minutos reais = 1 dia"; foi corrigido para 24 na Sprint 02 (O-02).
- `createGameClock(clockStartedAt, now)`:
  `elapsedGameMinutes = floor((now − clockStartedAt) × 1440 / (realMinutesPerGameDay × 60000))`; `day = floor(total/1440)+1`; `hour`, `minute` do minuto do dia.
  - ✅ **KD-01 corrigido (Sprint 02)**: a divisão em etapas fazia o `floor` perder 1 minuto em ~12% das fronteiras exatas de segundo (ex.: 21 000 ms → 20 min). A multiplicação inteira antes da única divisão torna o resultado exato [CLK-14..16].
- **Timestamp real × tempo simulado**: o relógio é sempre *derivado* do timestamp real; não há "pausa". Fechar o jogo não congela o tempo (elapsed offline conta) [CLK-06, CLK-I-01, ECO-I-04, ECO-I-08].

### 1.2 Dia/noite — `getTimeStage` ✅
- Código: **DAY = 06:00–17:59**, **NIGHT = 18:00–05:59** [CLK-09].
- ✅ O JSDoc dizia 20:00 → 05:59 (O-02). Foi corrigido na Sprint 02 para o comportamento real (18:00), sem mudar as fronteiras.
- **Aparência (Sprint 02):** céu, neblina, luzes, janelas e luzes das casas usam a curva contínua de `lib/game/dayNight.ts` (05:00–07:00 e 18:00–20:00), derivada do mesmo relógio, sem estado entre quadros, igual após F5 [CLK-17..23, UI-41..44]. Só os prédios e a iluminação seguem essa curva; o estado de trabalho continua no estágio discreto do servidor.
- A partir de 07:00, a primeira virada para NIGHT ocorre após 660 s reais [CLK-11, CLK-I-01].
- O servidor guarda `timeStage` numérico (1 = DAY, 0 = NIGHT) e, quando ele muda numa leitura/ação, atualiza `workState` dos cidadãos (`updateCitizenWorkStates`): na virada para NIGHT, quem está em `WORK` passa a `TO_HOME` [CID-04, CID-05, CID-I-07].
- O cliente (`hooks/useGame.tsx`) roda um `setInterval` de 1 s e envia `SYNC_TIME_STAGE` quando o estágio calculado localmente muda. Desde a Sprint 02, uma falha é repetida com espera exponencial (5 s → 60 s), sem pedidos simultâneos [CLK-25..28].

### 1.3 Modelo legado — `lib/game/time.ts` 🟡
`createGameTime()` ainda é chamado na criação e na reconciliação e o campo `gameTime` é **gravado mas nunca lido** para decisões. A fonte de verdade é `clock.ts`. Mantido por compatibilidade; candidato a remoção futura documentada (O-03) [TIM-01].

## 2. Economia — `lib/game/economy.ts` + `lib/game/balance.ts` (regra da Sprint 01)

> Até a 0.6.0.2 o orçamento era agregado (população/vagas × alíquota média, despesas integrais de todos os serviços) e cobrado **por tick de 30 s** com rótulo "/ mês". A Sprint 01 substituiu essa regra; o registro do "antes" está em §2.7 e em `docs/sprints/SPRINT_01.md`.

### 2.1 Unidades e periodicidade
- **Os valores do orçamento são por dia de jogo** (`budget.period = "GAME_DAY"`). 1 dia de jogo = 24 min reais (relógio inalterado: 1 s real = 1 min de jogo).
- **Tick** = `TICK_MS` = 30 000 ms reais = 30 min de jogo → **48 lançamentos por dia** (`TICKS_PER_GAME_DAY`) [ECO-09].
- Cada tick lança `netPerTick = toCents(net / 48)`: o caixa é guardado **em centavos**, sem arredondar para inteiro [ECO-10, ECO-19].
- O Gabinete rotula "Receitas / dia", "Despesas / dia", "Saldo / dia" e mostra quanto entra a cada 30 s (O-08 resolvida).

### 2.2 Fonte única — `computeBudget({ buildings, citizens, regions, policy })`
Chamada pelo servidor (ticks e resposta do GET/ação, via `deriveState` com o contexto de cidadãos e regiões) **e** pelo Gabinete para a prévia do rascunho. Mesmos dados → mesmo resultado [ECO-I-05, UI-22].

**Bases efetivas** (nada de capacidade nominal):
- *Morador*: cidadão cuja casa existe na cidade [ECO-26].
- *Trabalhador*: `employed`, `lifeStage = ADULT`, local de trabalho existente e aberto. Crianças, idosos, desempregados e vagas vazias não têm renda tributável [ECO-05].
- *Renda*: `prices.salary[classe]` por dia.

**Receitas** (por dia):
```
incomeTax      = Σ_trabalhadores salário × alíquota            alíquota = taxRate da região da casa, senão classTaxRates[classe]  [ECO-04, ECO-24]
consumptionTax = Σ_moradores atendidos por comércio com ≥1 funcionário  prices.consumption.market × seletiva.consumption   [ECO-25]
energyTax      = Σ_moradores em casa ligada à rede elétrica     prices.consumption.energy × seletiva.energy
waterTax       = Σ_moradores em casa ligada à rede de água      prices.consumption.water × seletiva.water
fuelTax        = Σ_trabalhadores atendidos por posto com ≥1 funcionário  prices.consumption.fuel × seletiva.fuel
energyExport   = excedente exportável × ENERGY_EXPORT_PRICE (0,10)     waterExport = × WATER_EXPORT_PRICE (0,08)   [ECO-30]
```
O imposto regional **substitui** o da classe (nunca soma) [ECO-24, ECO-40]. 0% numa alíquota zera exatamente aquela rubrica [ECO-01].

**Limites tributários (retificação da Sprint 01)** — fonte única `TAX_RATE_LIMITS` / `clampTaxRate` em `lib/game/balance.ts`, usada pelo servidor (`sanitizePolicy`, `migratePolicy`), pela validação da API (`region.taxRate`) e pelo Gabinete (campos, slider e normalização do rascunho) [ECO-37, ECO-38, UI-24]:

| Imposto | Base de cálculo | Faixa | Fora da faixa |
|---|---|---|---|
| Renda por classe (`classTaxRates`) | salário efetivo do trabalhador empregado | 0–100% | `SET_POLICY` normaliza (arredonda e limita) [POL-I-02, VAL-I-17] |
| Regional (`region.taxRate`) | salário efetivo (substitui o da classe) | 0–100% | API recusa com 400, sem efeito colateral [VAL-I-11, VAL-I-13] |
| Seletivos (consumo, energia, água, combustível) | preço do consumo efetivo | 0–100% | `SET_POLICY` normaliza [POL-I-02] |

- Não há teto "de segurança" (nem 30%, nem 50%). A liberdade administrativa inclui decisões extremas ou economicamente prejudiciais [POL-I-06].
- 100% significa imposto igual à base, nunca acima dela: a 100% a renda arrecadada é exatamente a soma dos salários efetivos, e a arrecadação dobra em relação a 50% sobre a **mesma** base real [ECO-39, ECO-S-07, UI-25].
- Saves com alíquota fora de 0–100 são normalizados pela migração (idempotente) [ECO-41].
- Nesta sprint o único efeito de alíquota alta, além da receita, continua sendo a felicidade (`− taxRate × 0,8`, inalterada). As consequências populacionais estão descritas em `docs/ROADMAP.md` → "Diretrizes de tributação para sprints futuras" (📋 não implementadas).

**Despesas** (por dia):
```
serviço s  = nível × SERVICE_ADMIN_COST_PER_LEVEL (0,5)                                          (sempre que nível > 0)
           + nível × SERVICE_OPERATION_COST_PER_RESIDENT_PER_LEVEL (0,1) × moradores              (só com prédio de s em operação)  [ECO-27]
manutenção = Σ equipamentos SERVICES/INFRASTRUCTURE abertos × custo × 0,2%                       [ECO-28]
importação = déficit de energia × 0,30 + déficit de água × 0,25 (só redes ligadas à borda)        [ECO-29]
```
- Serviço em operação: `SERVICE_INFRASTRUCTURE` (escolas/universidade, centro médico/hospital, polícia, defesa civil/bombeiros, coleta de lixo, ponto/terminal de ônibus/ponte, estradas/pontes, rede/estação de esgoto).
- `net = totalRevenue − totalExpenses` [ECO-03]. Todos os coeficientes estão em `lib/game/balance.ts` (**proposta** — decisões pendentes em `docs/sprints/SPRINT_01.md`).

**Custo de vida do cidadão** (`computeCitizenFinances`, mesmo cálculo): `aluguel (rent[classe] × fator da zona) + mercado + água + energia + impostos efetivamente pagos`. A soma dos impostos dos cidadãos é igual à arrecadação [ECO-31, ECO-I-06]. Fator de aluguel: COMMERCIAL 1,18 · INDUSTRIAL 0,82 · HIGH 1,35 · LOW 0,8 · demais 1.

### 2.3 Ticks — `applyBudgetTicks(money, input, lastTickAt, now)` ✅
- `ticks = floor((now − lastTickAt) / TICK_MS)`; `money = toCents(money + netPerTick × ticks)`; `lastTickAt += ticks × TICK_MS` (o resto é preservado) [ECO-10, ECO-11].
- Idempotente [ECO-12]; particionar o tempo em várias leituras dá o mesmo saldo [ECO-13]; 48 ticks = saldo diário (± arredondamento de centavos) [ECO-15].
- **Sem piso**: o caixa pode ficar negativo; com caixa < 0 nenhuma construção é aceita (nem de custo zero) até voltar ao positivo [ECO-14, ECO-36, ECO-I-04].
- **Aplicação centralizada** em `applyPendingBudget(doc, now)` (`server.ts`), chamada no GET e em toda ação *dentro da transação* antes de validar custo. Leituras/ações repetidas e duas abas não duplicam ticks [ECO-I-01, ECO-I-07]. Ticks vencidos são cobrados com a política **anterior** a um `SET_POLICY`, inclusive no instante exato da fronteira [POL-I-01, POL-I-05].
- O `net` usa o estado do momento da reconciliação para todos os ticks vencidos (sem histórico): um período offline longo é reconciliado no primeiro acesso [ECO-I-08].
- 📋 **Decisão aprovada, ainda não implementada (D-03, 2026-12-14):** a reconciliação financeira de cada período de ausência ficará limitada a 24 horas reais (2.880 ticks), para receitas e despesas, sem piso negativo e sem perdão de dívida. Implementação na Sprint 00.4 (`docs/sprints/SPRINT_01.md` §10). **Até lá, vale a regra acima, sem limite.**

### 2.4 Migração da política (KD-14) — `migratePolicy(raw)`
Saves antigos sem `prices` (ou com campos ausentes/inválidos) recebem os defaults campo a campo na leitura e na ação; campos válidos são preservados; idempotente (política completa não gera escrita) [ECO-32..35, PER-06..08].

### 2.5 Índices de serviço e felicidade (inalterados)
- `serviceIndex = população ≤ 0 ? cobertura[nível] : clamp(round(min(cobertura[nível], nível × capacidade[serviço] / população × 100)))`, com `cobertura = [0, 30, 50, 100]` e `capacidade` por nível = education 45, health 40, security 55, prevention 70, waste 60, transit 50, roads 70, sewage 55 [ECO-07, ECO-08].
- `happiness = clamp(round(60 + Σ happiness_catálogo + (média_índices − 50) × 0,4 − taxRate × 0,8))` em 0–100 [ECO-20].
- `calculateCitizenOpinion` devolve 6 das 12 dimensões declaradas em `CitizenOpinion` 🐞 KD-04 [ECO-21, ECO-22]. Regras de ideologia não foram alteradas.

### 2.6 Gabinete × servidor (KD-02 corrigido)
Sem rascunho, o Gabinete mostra exatamente `state.budget` do servidor; com rascunho, `computeBudget` com a política do rascunho, sinalizado como **estimativa** [UI-20..23]. A população vem de `state.population` (só casas ocupadas).

### 2.7 Regra anterior (0.6.0.2, só referência)
```
taxRevenue      = round( (population × 9 + jobs × 5) × taxRate / 100 )     por tick de 30 s, jobs = vagas nominais
serviceExpenses = Σ_serviços round( nível × (40 + population × 1,2) )       existindo prédio ou não
money           = max(0, money + net × ticks)
```
Cidade inicial (2 casas vagas + loja): −318 por tick. Cenário relatado: (8 × 9 + 6 × 5) × 50% = **$51**, despesas $400 ($449 com saneamento travado em 2) — tabela antes/depois em `docs/sprints/SPRINT_01.md` [ECO-S-01..06].

## 3. Grid, construção e terreno — `lib/game/grid.ts`, `server.ts`
- Grid 32×32; terreno procedural pela `seed` + `terrainOverrides` [GRD-01..10].
- `BUILD` rejeita água, rocha e fora dos limites ("Não é possível construir aqui."), sem débito [GRD-I-03, GRD-I-04].
- Redes (`ELECTRIC_GRID`, `WATER_PIPE`, `SEWER`) compartilham tile com `ROAD` [GRD-I-06]; `BRIDGE` exige água + via adjacente [VIA-I-01].
- `DEMOLISH` devolve `floor(25% do custo)` [GRD-I-07, GRD-I-08, GRD-I-09].
- `MOVE` rejeita tile ocupado/via, mas **não** água/rocha 🐞 KD-12 [GRD-I-12, GRD-I-13]. `ROTATE` normaliza para 0–3 [GRD-I-14].
- Terreno em lote: até 900 tiles; tiles com edificação são rejeitados [GRD-I-15, GRD-I-16].
- Validação de payload: tipo desconhecido derruba a rota (500) 🐞 KD-07; coordenadas string são aceitas 🐞 KD-08.

## 4. Vias, pontes e conectividade — `roadAutoTile.ts`, `traffic.ts`
- `createRoadSet(buildings)`: conjunto de tiles transitáveis (ROAD/BRIDGE não fechados). Base do BFS de alcance e do auto-tiling [VIA-01..04, VIA-08, VIA-10..12].
- Entrada da cidade: via na **borda** do grid [VIA-05, VIA-06]. Uma ponte nunca é ponto de spawn [VIA-07].
- Caminhos inexistentes → sem rota; trechos `CLOSED` cortam o alcance (inclusive para `OCCUPY`) [VIA-09, VIA-I-03].
- **Regras de pontes para transporte** (decisão do proprietário, 2026-12-14; 📋 a implementar nas Sprints 06/07/12/18/19):
  - a ponte é infraestrutura viária completa para carros, ônibus, caminhões e veículos de serviço, e participa das rotas;
  - não pode ter ponto, terminal ou estação sobre si;
  - não gera cobertura de transporte;
  - sua manutenção conta só em `roads`, sem cobrança duplicada.

  Estado atual: `SERVICE_INFRASTRUCTURE.roads = ["ROAD", "BRIDGE"]`, e cada segmento entra uma única vez na manutenção municipal (✅ no código). O teste ECO-28 cobre vias. **Não há** teste específico para ponte. Teste proposto: `BRG-T-04` (`docs/TESTES.md` §12). O tipo `BUS_BRIDGE` (edificação terrestre de SERVICES, contada em `transit`) tem a reclassificação pendente na Sprint 12.
- Observação O-06: `createRoadSet` checa `closed`/`roadCondition`; `utilityNetwork` também checa `maintenance.status`. O servidor grava os três de forma coerente, então **não há efeito observável hoje**, mas os predicados estão duplicados.

### 4.1 Manutenção e desgaste — `server.ts` (no GET) 🟡
```
elapsedDays = (now − lastTickAt) / 86 400 000          # dias REAIS, âncora = lastTickAt do orçamento
wear        = min(100, wear + elapsedDays × degradationRate × 100)   # padrão 0,02 → 2 pontos/dia real
status      = wear ≥ 85 ? CLOSED : wear ≥ 55 ? IRREGULAR : REGULAR  # CLOSED é terminal
```
- Limiares fixados por [VIA-I-02] (1 dia → 2; 30 dias → 60 IRREGULAR; 45 dias → 90 CLOSED).
- 🐞 **KD-06** (correção antecipada para a Sprint 00.4, D-13): o desgaste só é aplicado no GET e usa como âncora o `lastTickAt` do orçamento, que as **ações** também avançam. Resultado: o desgaste depende do padrão de acesso (com uma ação no meio do período, a via desgasta menos).
- Observação: como `lastTickAt` só avança em múltiplos de 30 s, o resto (< 30 s) é contado de novo no GET seguinte (dupla contagem desprezível, < 0,0007 ponto por leitura).
- Não há ação de reparo no código atual. 📋 Sprint 07.
- 📋 **Decisão aprovada, ainda não implementada (D-10, 2026-12-14):** o desgaste offline fica limitado a 24 horas reais por período contínuo de ausência, preservando o acumulado e sem duplicação por recarga ou várias abas. Implementação na Sprint 00.4. O KD-06 foi antecipado para a mesma sprint (D-13; garantias G-1..G-9 em `docs/sprints/SPRINT_00.4.md` §2). **Até lá, vale a fórmula acima.**

## 5. Água e energia — `utilityNetwork.ts` ✅
- Uma edificação tem utilidade quando está ligada por rede (ELECTRIC_GRID / WATER_PIPE, inclusive sobre vias) a um produtor, ou quando produz localmente [UTL-01..09].
- `energy`/`water` = produção conectada − consumo conectado. **Conectividade ≠ capacidade**: estar ligado não garante oferta suficiente; o saldo pode ficar negativo [UTL-08, ECO-17].
- Excedente exportável só para redes que alcançam a borda [UTL-07, ECO-18]. Uma rede na borda conta como ativa [UTL-03].
- Redes separadas não se somam [UTL-04]; remover um trecho desliga a parte isolada [UTL-05]. Saneamento tem duas fontes válidas [UTL-06].

## 6. Cidadãos e trabalho — `citizens.ts`, `server.ts`
- `OCCUPY` exige energia **e** água ativas na residência **e** alcance viário da borda; cria um domicílio de 4 cidadãos (`createHousehold`) e marca `occupied` [CID-I-01..04].
- `VACATE` remove os moradores imediatamente (sem viagem de saída) [CID-I-08]. 📋 Emigração animada: Sprint 03.
- Emprego: `assignCitizensToWorkplaces` distribui adultos pelas vagas (`jobs` do catálogo). Demolir o local de trabalho desfaz o vínculo [GRD-I-11]; fechar/reabrir desemprega/reemprega [CID-I-09]. Capacidade de vagas [CID-I-05].
- Estados `HOME → TO_WORK → WORK → TO_HOME`, com `ARRIVE_WORK`/`ARRIVE_HOME` [CID-I-06] e viradas de estágio [CID-04, CID-05]; rotas [CID-09, CID-10].
- Sprint 02.1, prompt 18 — **sem rota não há viagem**: o servidor só põe o cidadão em `TO_WORK`/`TO_HOME` se existir o mesmo caminho que o cliente usa para o veículo (`createCommuteRoutes`); sem caminho ele permanece na origem (`TO_WORK` → `HOME`, `TO_HOME` → `WORK`) e tenta de novo em cada virada e após mudanças de infraestrutura. Emprego inalterado, ninguém removido [CID-R-01..06, CID-V-07..08]. `HOME` é estado de deslocamento, **não** prova de moradia válida: a integridade confere `homeBuildingId` contra as construções (órfãos do KD-22 em HOME continuam acusados) [CID-R-07, UI-51].
- 🐞 **KD-03**: o spawn local (`findVacantConnectedHouses`, usado por `TrafficSystem`) **ignora utilidades** e escolhe casas que o servidor recusará no `OCCUPY` (critérios atuais em [CID-06..08]).

## 7. Política e serviços
Normalização em `sanitizePolicy` (`server.ts`): alíquotas 0–100 (`TAX_RATE_LIMITS`, retificação da Sprint 01; antes 0–50) e níveis 0–3 arredondados; trava de utilidades/saneamento em 2 sem oferta positiva [POL-I-02, POL-I-03]. `SET_POLICY` parcial reinicia `economicModel`/`ideology` [POL-I-04, risco]. Os níveis de serviço afetam **apenas** despesa, índices e felicidade: não há serviços operacionais (coleta, saúde etc.) no código atual. 📋 Sprints 07–10.

## 8. Resumo: observado × desejado

| Tema | Observado (testado) | Desejado / pendente | Ref. |
|---|---|---|---|
| Minuto do relógio | ✅ 1 s = 1 min exato (corrigido na S02) | — | KD-01 · S02 |
| Previsão do Gabinete | conta casas vagas | mesma base do servidor | KD-02 · S01 |
| Unidade do orçamento | por tick de 30 s, rotulado "/ mês" | unidade confirmada | O-08 · S01 |
| Saldo inicial | −318/tick | decisão de balanceamento | ECO-06 · S01 |
| Spawn de moradores | ignora utilidades | só casas aceitas pelo servidor | KD-03 · S03 |
| Desgaste de vias | depende do padrão de acesso | proporcional ao tempo efetivamente processado, com limite de 24 h por ausência (D-10/D-13) | KD-06 · S00.4 (antecipado da S07) |
| Opinião | 6 de 12 dimensões | todas | KD-04 · S13 |

## Planejamento: simulação futura (📋 não implementado)

Este documento cobre só a simulação **atual**. O planejamento está nos documentos abaixo:
- **Motor de simulação, persistência inteligente e LOD de simulação (S0–S3):** `docs/ARQUITETURA_ALVO.md` §3–4, Sprint 00.4.
- **Simulação individual** (necessidades, rotinas, interiores, mobília): `docs/SIMULACAO_INDIVIDUAL.md`, Sprints 21–24.
- **Economia privada e familiar:** `docs/ECONOMIA_PRIVADA.md`, Sprint 25.
- **Crime e justiça:** `docs/CRIME_E_JUSTICA.md`, Sprints 28–32.
- **Governança e regimes:** `docs/GOVERNANCA_E_REGIMES.md`, Sprints 34–38.
- **Território e chunks:** `docs/EXPANSAO_TERRITORIAL.md` e `docs/CHUNK_STREAMING.md`, Sprints 17–17.2.

