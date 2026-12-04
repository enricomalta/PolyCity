# Simulação — PolyCity 0.6.0.2 (baseline)

> Sprint 00. Fórmulas **atuais** extraídas do código e fixadas por testes (IDs entre colchetes, ver `docs/MATRIZ_DE_TESTES.md`).
> "Atual" ≠ "desejado": onde o comportamento diverge da regra esperada há um `KD-xx` (`docs/BASELINE_0.6.0.2.md`). Nada aqui é especificação das sprints futuras.

## 1. Tempo

### 1.1 Relógio do jogo — `lib/game/clock.ts` ✅
- Configuração real: `DEFAULT_GAME_CLOCK_CONFIG = { realMinutesPerGameDay: 24, initialGameMinute: 420 }`.
  - 24 min reais = 1440 min de jogo → **1 s real = 1 min de jogo** [CLK-01, CLK-02, CLK-04].
  - O mundo começa no **dia 1, 07:00** (`clockStartedAt` = criação da cidade) [CLK-01]; virada de hora/dia [CLK-05].
  - ⚠️ O JSDoc diz "20 minutos reais = 1 dia"; o valor efetivo é 24 (O-02).
- `createGameClock(clockStartedAt, now)`:
  `elapsedGameMinutes = floor(((now − clockStartedAt)/60000) / realMinutesPerGameDay × 1440)`; `day = floor(total/1440)+1`; `hour`, `minute` do minuto do dia.
  - 🐞 **KD-01**: a divisão em ponto flutuante faz o `floor` perder 1 minuto em ~12% das fronteiras exatas de segundo (ex.: 21 000 ms → 20 min). Nos testes normais, a amostragem é feita no meio do segundo [CLK-02].
- **Timestamp real × tempo simulado**: o relógio é sempre *derivado* do timestamp real; não há "pausa". Fechar o jogo não congela o tempo (elapsed offline conta) [CLK-06, CLK-I-01, ECO-I-04].

### 1.2 Dia/noite — `getTimeStage` ✅ (com divergência documental)
- Código: **DAY = 06:00–17:59**, **NIGHT = 18:00–05:59** [CLK-09].
- ⚠️ JSDoc diz 20:00 → 05:59 em casa e 06:00 → 19:59 trabalhando. **Código e JSDoc divergem** (O-02). O comportamento testado é o do código (18:00).
- A partir de 07:00, a primeira virada para NIGHT ocorre após 660 s reais [CLK-11, CLK-I-01].
- O servidor guarda `timeStage` numérico (1 = DAY, 0 = NIGHT) e, quando ele muda numa leitura/ação, atualiza `workState` dos cidadãos (`updateCitizenWorkStates`): na virada para NIGHT, quem está em `WORK` passa a `TO_HOME` [CID-04, CID-05, CID-I-07].
- O cliente (`hooks/useGame.tsx`) roda um `setInterval` de 1 s e envia `SYNC_TIME_STAGE` quando o estágio calculado localmente muda.

### 1.3 Modelo legado — `lib/game/time.ts` 🟡
`createGameTime()` ainda é chamado na criação e na reconciliação e o campo `gameTime` é **gravado mas nunca lido** para decisões. A fonte de verdade é `clock.ts`. Mantido por compatibilidade; candidato a remoção futura documentada (O-03) [TIM-01].

## 2. Economia — `lib/game/economy.ts`

### 2.1 Unidades
- **Tick de orçamento** = `TICK_MS` = **30 000 ms reais** (= 30 min de jogo) [ECO-09].
- `budget.taxRevenue`, `budget.serviceExpenses` e `budget.net` são valores **por tick**.
- ⚠️ O Gabinete (`MayorPanel`) rotula esses números como "/ mês". Pela configuração atual, 1 mês de jogo (30 dias) = 1440 ticks. A Sprint 01 deve confirmar a unidade desejada (O-08 em `docs/BASELINE_0.6.0.2.md`).

### 2.2 Fórmulas atuais
```
taxRevenue      = round( (population × 9 + jobs × 5) × taxRate / 100 )           [ECO-04]
serviceExpenses = Σ_serviços round( nível × (40 + population × 1,2) )             [ECO-05]
net             = taxRevenue − serviceExpenses                                     [ECO-03]
```
- `population` = Σ `population` do catálogo das residências **ocupadas** (`isActiveResident`) [ECO-15, ECO-16].
- `jobs` = Σ `jobs` do catálogo de **todas** as edificações, ocupadas ou não, conectadas ou não (assimetria com `population`, O-09).
- `taxRate` = média arredondada das 7 alíquotas (3 por classe + 4 seletivas) [POL-I-02].
- Propriedades verificadas: alíquota 0 → receita 0 [ECO-01]; receita monotônica na alíquota [ECO-02].

Evidências numéricas para a Sprint 01:
- Cidade inicial (2 casas vagas + loja; política padrão, `taxRate` 8): **+2 − 320 = −318 por tick** [ECO-06]. Sem ação do jogador, a cidade inicial perde dinheiro desde o início; 2 h offline zeram o tesouro [ECO-I-04].
- Cenário relatado (≈ $51 de receita a 50%): **reproduzido exatamente** com população 8 (2 casas ocupadas) + 6 vagas (loja): `(72 + 30) × 0,5 = 51` [ECO-23]. A despesa relatada (~$500) **não** é reproduzida exatamente: dá $400 com os níveis padrão e $449 com saneamento travado em 2.

### 2.3 Ticks — `applyBudgetTicks` ✅
- `ticks = floor((now − lastTickAt) / TICK_MS)`; `money = max(0, money + net × ticks)`; `lastTickAt += ticks × TICK_MS` (o resto é preservado) [ECO-10, ECO-11].
- Idempotente no mesmo instante [ECO-12]. Particionar o tempo em várias leituras dá o mesmo saldo [ECO-13].
- **Piso em 0** [ECO-14].
- O `net` é calculado com o estado **do momento da reconciliação** e aplicado a todos os ticks vencidos (não há histórico). Num `SET_POLICY`, os ticks vencidos são cobrados com a política **anterior** [POL-I-01].
- Executado em toda leitura (GET) e em toda ação.

### 2.4 Índices de serviço e felicidade
- `serviceIndex = população ≤ 0 ? cobertura[nível] : clamp(round(min(cobertura[nível], nível × capacidade[serviço] / população × 100)))`, com `cobertura = [0, 30, 50, 100]` e `capacidade` por nível = education 45, health 40, security 55, prevention 70, waste 60, transit 50, roads 70, sewage 55 [ECO-07, ECO-08].
- `happiness = clamp(round(60 + Σ happiness_catálogo + (média_índices − 50) × 0,4 − taxRate × 0,8))` em 0–100 [ECO-20].
- `calculateCitizenOpinion` devolve 6 das 12 dimensões declaradas em `CitizenOpinion` 🐞 KD-04 [ECO-21, ECO-22].

### 2.5 Divergência Gabinete × servidor 🐞 KD-02
O `MayorPanel` recalcula a previsão de arrecadação somando a população de **todas** as residências (inclusive vagas), enquanto o servidor conta só as ocupadas. Com 1 casa ocupada + 1 vaga a 50%, o servidor calcula $18 e o Gabinete mostra $36. Além disso, o `useMemo` de vagas de emprego do painel depende apenas de `salary.MIDDLE` (O-10).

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
- Observação O-06: `createRoadSet` checa `closed`/`roadCondition`; `utilityNetwork` também checa `maintenance.status`. O servidor grava os três de forma coerente, então **não há efeito observável hoje**, mas os predicados estão duplicados.

### 4.1 Manutenção e desgaste — `server.ts` (no GET) 🟡
```
elapsedDays = (now − lastTickAt) / 86 400 000          # dias REAIS, âncora = lastTickAt do orçamento
wear        = min(100, wear + elapsedDays × degradationRate × 100)   # padrão 0,02 → 2 pontos/dia real
status      = wear ≥ 85 ? CLOSED : wear ≥ 55 ? IRREGULAR : REGULAR  # CLOSED é terminal
```
- Limiares fixados por [VIA-I-02] (1 dia → 2; 30 dias → 60 IRREGULAR; 45 dias → 90 CLOSED).
- 🐞 **KD-06**: o desgaste só é aplicado no GET e usa como âncora o `lastTickAt` do orçamento, que as **ações** também avançam. Resultado: o desgaste depende do padrão de acesso (com uma ação no meio do período, a via desgasta menos).
- Observação: como `lastTickAt` só avança em múltiplos de 30 s, o resto (< 30 s) é contado de novo no GET seguinte (dupla contagem desprezível, < 0,0007 ponto por leitura).
- Não há ação de reparo no código atual. 📋 Sprint 07.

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
- 🐞 **KD-03**: o spawn local (`findVacantConnectedHouses`, usado por `TrafficSystem`) **ignora utilidades** e escolhe casas que o servidor recusará no `OCCUPY` (critérios atuais em [CID-06..08]).

## 7. Política e serviços
Normalização em `sanitizePolicy` (`server.ts`): alíquotas 0–50 e níveis 0–3 arredondados; trava de utilidades/saneamento em 2 sem oferta positiva [POL-I-02, POL-I-03]. `SET_POLICY` parcial reinicia `economicModel`/`ideology` [POL-I-04, risco]. Os níveis de serviço afetam **apenas** despesa, índices e felicidade: não há serviços operacionais (coleta, saúde etc.) no código atual. 📋 Sprints 07–10.

## 8. Resumo: observado × desejado

| Tema | Observado (testado) | Desejado / pendente | Ref. |
|---|---|---|---|
| Minuto do relógio | perde 1 min em fronteiras exatas | 1 s = 1 min exato | KD-01 · S02 |
| Previsão do Gabinete | conta casas vagas | mesma base do servidor | KD-02 · S01 |
| Unidade do orçamento | por tick de 30 s, rotulado "/ mês" | unidade confirmada | O-08 · S01 |
| Saldo inicial | −318/tick | decisão de balanceamento | ECO-06 · S01 |
| Spawn de moradores | ignora utilidades | só casas aceitas pelo servidor | KD-03 · S03 |
| Desgaste de vias | depende do padrão de acesso | depende só do tempo | KD-06 · S07 |
| Opinião | 6 de 12 dimensões | todas | KD-04 · S13 |
