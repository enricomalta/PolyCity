# DebugTools — matriz de módulos, comandos, parâmetros e eventos

> Sprint 02.1. Reflete o registro `lib/debug/registry/` na versão **02.1.2** (tabela de compatibilidade: `lib/debug/compatibility.ts`; arquivos 02.1.0 e 02.1.1 continuam importáveis). O teste DBG-25 falha se um módulo, comando, parâmetro ou evento do registro não aparecer aqui.
> Regra permanente (`docs/PROMPT_MESTRE.md`, "Integração com DebugTools"): cada sprint atualiza o registro **e** esta matriz, desbloqueando só o que implementou.

## 1. Módulos

| Categoria | Id | Módulo | Estado | Sprint | Versão | Dependências | Comandos | Critério de desbloqueio / controles bloqueados |
|---|---|---|---|---|---|---|---|---|
| DebugTools | `debug.sandboxes` | Cenários experimentais | ✅ implementado | 02.1 | 0.7.0 | 01, 02 | `sandbox.create`, `sandbox.rename`, `sandbox.recalculate`, `sandbox.delete`, `game.action`, `traffic.completeTrips` | — |
| DebugTools | `debug.godmode` | God Mode | ✅ implementado | 02.1 | 0.7.0 | debug.sandboxes | `godMode.set` | — |
| DebugTools | `debug.events` | Eventos experimentais | 🟡 parcial | 02.1 | 0.7.0 | debug.sandboxes | `event.trigger` | Cada sprint desbloqueia os eventos da sua mecânica. |
| DebugTools | `debug.snapshots` | Snapshots, desfazer e refazer | 🟡 parcial | 02.1 | 0.7.0 | debug.sandboxes | `snapshot.create`, `snapshot.restore`, `snapshot.delete`, `history.undo`, `history.redo` | Rebobinar por replay exige o log de eventos e os contratos temporais da 00.4.<br>🔒 Rebobinar para instante simulado arbitrário (replay) (00.4) |
| DebugTools | `debug.scenarios` | Cenários (JSON B) e presets | ✅ implementado | 02.1 | 0.7.0 | debug.sandboxes | `scenario.import`, `scenario.applyPreset` | — |
| DebugTools | `debug.regression` | Perfis de regressão (JSON C) | ✅ implementado | 02.1 | 0.7.0 | debug.scenarios | `regression.run` | — |
| Simulação | `simulation.time` | Controle de tempo | 🟡 parcial | 02.1 | 0.7.0 | 01, 02 | `time.pause`, `time.resume`, `time.setSpeed`, `time.advance`, `time.step`, `time.setTimeOfDay`, `time.advanceToDay` | Retroceder por replay, limites offline (D-03/D-10) e relógio autoritativo sincronizado: 00.4.<br>🔒 Retroceder o relógio por replay (00.4)<br>🔒 Testes do KD-06 sob salto de tempo (00.4)<br>🔒 Limite offline de 24 h (D-03/D-10) (00.4) |
| Simulação | `simulation.engine` | Motor de simulação e persistência inteligente | 🔒 bloqueado | 00.4 | técnica | 00.3 | — | Motor da 00.4 aprovado com contratos de tempo autoritativo. |
| Economia | `economy.treasury` | Tesouro e política fiscal | ✅ implementado | 02.1 | 0.7.0 | 01 | `economy.adjustBalance`, `economy.runBudgetCycles`, `economy.setFlowFreeze`, `economy.setTaxRate`, `economy.setServiceFunding` | — |
| Economia | `economy.balancing` | Balanceamento | ✅ implementado | 02.1 | 0.7.0 | 01 | `balance.setParameter`, `balance.resetParameter`, `balance.resetAll`, `balance.applyPatch` | — |
| Economia | `economy.industry` | Indústria, comércio e importações | 🔒 bloqueado | 11 | 0.7.0 | 10 | — | Sprint 11 aprovada. |
| Economia | `economy.banks` | Bancos e empréstimos | 🔒 bloqueado | 14 | 0.7.0 | 13 | — | Sprint 14 aprovada. |
| Economia | `economy.private` | Economia pessoal e familiar | 🔒 bloqueado | 25 | 0.9.0 | 22, 11, 14 | — | Sprint 25 aprovada. |
| População | `population.core` | População | 🟡 parcial | 02.1 | 0.7.0 | 01 | `population.fill`, `population.evictHouseholds`, `population.evictBuilding` | 10 mil–100 mil cidadãos exigem a 00.3 (PostgreSQL) e chunks; imigração/emigração reais na 03.<br>🔒 População sintética de 10 mil a 100 mil (00.3)<br>🔒 Imigração/emigração animadas (03) |
| População | `population.happiness` | Felicidade | ✅ implementado | 02.1 | 0.7.0 | 01 | `happiness.setOverride`, `happiness.clearOverride` | — |
| População | `population.migration` | Imigração e emigração | 🔒 bloqueado | 03 | 0.7.0 | 01, 02, 00.3, 00.4, 00.5 | — | Sprint 03 aprovada com KDs promovidos. |
| Recursos | `utilities.resources` | Energia, água e esgoto | 🟡 parcial | 02.1 | 0.7.0 | 01 | `buildings.build`, `buildings.demolish`, `buildings.setClosed` | Falhas de rede e operação de serviços: Sprint 07.<br>🔒 Falhas aleatórias e capacidade operacional das redes (07) |
| Cidade | `buildings.core` | Construções | ✅ implementado | 02.1 | 0.7.0 | 01 | `buildings.build`, `buildings.demolish`, `buildings.setClosed` | — |
| Cidade | `roads.maintenance` | Vias e manutenção | 🟡 parcial | 02.1 | 0.7.0 | 01 | `roads.setWear` | Reparo e testes do KD-06: Sprints 00.4 (KD-06) e 07 (reparo).<br>🔒 Reparo de vias (07)<br>🔒 Testes do KD-06 (00.4) |
| Cidade | `regions.neighborhoods` | Bairros (regiões) | 🟡 parcial | 02.1 | 0.7.0 | 01 | — | Sprint 04. |
| Cidade | `traffic.core` | Tráfego e transporte | 🔒 bloqueado | 12 | 0.7.0 | 11, 00.4 | — | Sprint 12 aprovada; densidade nunca reduzida para mascarar FPS. |
| Cidade | `bridges` | Pontes contínuas | 🔒 bloqueado | 06 | 0.7.0 | 05 | — | Sprint 06 aprovada. |
| Serviços | `services.operations` | Operação de serviços e verbas | 🔒 bloqueado | 07 | 0.7.0 | 06, 00.4 | — | Sprint 07 aprovada. |
| Serviços | `services.waste` | Resíduos | 🔒 bloqueado | 08 | 0.7.0 | 07 | — | Sprint 08 aprovada. |
| Serviços | `services.health` | Saúde | 🔒 bloqueado | 09 | 0.7.0 | 08 | — | Sprint 09 aprovada. |
| Serviços | `services.education` | Educação, segurança e prevenção | 🔒 bloqueado | 10 | 0.7.0 | 09 | — | Sprint 10 aprovada. |
| Visual | `rendering.lod` | LOD e otimização gráfica | 🔒 bloqueado | 17.3 | 0.8.0 | 17.2, 00.5 | — | Sprint 17.3 aprovada. |
| Visual | `assets.pipeline` | Pipeline de assets | 🔒 bloqueado | 19.1 | 0.8.0 | 19, 17.3, 00.5 | — | Sprint 19.1 aprovada. |
| Visual | `visual.daynight` | Relógio visual e dia/noite | ✅ implementado | 02.1 | 0.7.0 | 02 | `visual.setClock` | — |
| Visual | `visual.rendering` | Renderização (métricas reais) | 🟡 parcial | 02.1 | 0.7.0 | 00.2 | — | Orçamento gráfico: 00.5; LOD: 17.3. |
| Visual | `visual.camera` | Câmera | ✅ implementado | 02.1 | 0.7.0 | — | `camera.focus`, `camera.reset` | — |
| Sociedade | `social.identity` | Identidade, opinião e rede social | 🔒 bloqueado | 13 | 0.7.0 | 12 | — | Sprint 13 aprovada. |
| Cidadão | `citizen.needs` | Necessidades e rotinas | 🔒 bloqueado | 24 | 0.9.0 | 23 | — | Sprint 24 aprovada. |
| Cidadão | `citizen.families` | Famílias e relações | 🔒 bloqueado | 26 | 0.9.0 | 24, 25 | — | Sprint 26 aprovada. |
| Cidadão | `citizen.mode` | Modo cidadão | 🔒 bloqueado | 21 | 0.9.0 | 20, 00.4, 13 | — | Sprint 21 aprovada. |
| Cidadão | `citizen.interiors` | Interiores procedurais e mobília | 🔒 bloqueado | 22–23 | 0.9.0 | 21, 19.1, 25 | — | Sprints 22 e 23 aprovadas. |
| Território | `territory.relief` | Relevo e contrato territorial | 🔒 bloqueado | 17 | 0.8.0 | 16 | — | Sprint 17 aprovada. |
| Território | `territory.chunks` | Chunks: compra e streaming | 🔒 bloqueado | 17.1–17.2 | 0.8.0 | 17, 00.3, 00.4, 00.5 | — | Sprints 17.1 e 17.2 aprovadas. |
| Política | `politics.elections` | Eleições | 🔒 bloqueado | 13/15/34–39 | 0.7.0–0.11.0 | 14 | — | Sprint 15 aprovada (relógio injetável). |
| Política | `politics.institutions` | Instituições e legislação | 🔒 bloqueado | 34 | 0.11.0 | 33 | — | Sprint 34 aprovada. |
| Política | `politics.parties` | Partidos e oposição | 🔒 bloqueado | 35 | 0.11.0 | 34, 15 | — | Sprint 35 aprovada. |
| Política | `politics.regimes` | Regimes políticos | 🔒 bloqueado | 36 | 0.11.0 | 35 | — | Sprint 36 aprovada. |
| Política | `politics.military` | Instituições militares | 🔒 bloqueado | 37 | 0.11.0 | 36 | — | Sprint 37 aprovada. |
| Política | `politics.protests` | Protestos e crises sociais | 🔒 bloqueado | 38 | 0.11.0 | 37, 13, 25 | — | Sprint 38 aprovada. |
| Ordem | `order.crime` | Criminalidade | 🔒 bloqueado | 28 | 0.10.0 | 27, 25, 10 | — | Sprint 28 aprovada. |
| Ordem | `order.police` | Polícia e investigações | 🔒 bloqueado | 29–30 | 0.10.0 | 28 | — | Sprints 29 e 30 aprovadas. |
| Ordem | `order.justice` | Justiça e sistema prisional | 🔒 bloqueado | 31 | 0.10.0 | 30 | — | Sprint 31 aprovada. |
| Ordem | `order.corruption` | Corrupção e abuso de poder | 🔒 bloqueado | 32 | 0.10.0 | 31, 25, 23 | — | Sprint 32 aprovada. |
| Plataforma | `platform.persistence` | Persistência PostgreSQL (Supabase) | 🔒 bloqueado | 00.3 | técnica | 01, 02 | — | Paridade total Firebase ↔ PostgreSQL aprovada. |
| Plataforma | `platform.observability` | Escalabilidade e observabilidade | 🔒 bloqueado | 00.5 | técnica | 00.4 | — | Relatório de benchmarks aprovado. |

Total: 50 módulos — 10 implementados, 8 parciais, 32 bloqueados.

## 2. Comandos

Executor `server` = rota `/api/debug`, só em cenário experimental. Executor `client` = só a visualização local (sem rede, sem escrita).

| Id | Módulo | Executor | Escopo | Permissão | Altera estado | Desfazível | Argumentos |
|---|---|---|---|---|---|---|---|
| `sandbox.create` | `debug.sandboxes` | server | GLOBAL | `debug:sandbox` | sim | não | name: string; origin: select; seed?: integer [1..2147483647] |
| `sandbox.rename` | `debug.sandboxes` | server | SANDBOX | `debug:sandbox` | sim | sim | name: string |
| `sandbox.delete` | `debug.sandboxes` | server | SANDBOX | `debug:sandbox` | sim | não | — |
| `sandbox.recalculate` | `debug.sandboxes` | server | SANDBOX | `debug:read` | não | não | — |
| `game.action` | `debug.sandboxes` | server | SANDBOX | `debug:sandbox` | sim | sim | action: json (GameAction validada por `lib/game/validation.ts`; OCCUPY/ARRIVE_*/SYNC_TIME_STAGE recusadas) — usado pelo próprio jogo com cenário ativo, sem formulário no F4 |
| `traffic.completeTrips` | `debug.sandboxes` | server | SANDBOX | `debug:sandbox` | sim | não | batch: json `{ "trips": [...] }` (1–40 ações OCCUPY / ARRIVE_WORK / ARRIVE_HOME validadas por `lib/game/validation.ts`, aplicadas pelo motor real) — lote de chegadas do tráfego do jogo com cenário ativo (prompt 17); recusado com o relógio pausado; lotes consecutivos viram uma entrada no histórico; sem formulário no F4 |
| `time.pause` | `simulation.time` | server | SANDBOX | `debug:sandbox` | sim | não | — |
| `time.resume` | `simulation.time` | server | SANDBOX | `debug:sandbox` | sim | não | — |
| `time.setSpeed` | `simulation.time` | server | SANDBOX | `debug:sandbox` | sim | não | speed: select |
| `time.advance` | `simulation.time` | server | SANDBOX | `debug:sandbox` | sim | sim | minutes: integer [1..5256000]; granularity?: select; processEconomy?: boolean; processWear?: boolean; processCitizens?: boolean |
| `time.step` | `simulation.time` | server | SANDBOX | `debug:sandbox` | sim | sim | ticks: integer [1..480]; processEconomy?: boolean; processWear?: boolean; processCitizens?: boolean |
| `time.setTimeOfDay` | `simulation.time` | server | SANDBOX | `debug:sandbox` | sim | sim | hour: integer [0..23]; minute: integer [0..59]; granularity?: select; processEconomy?: boolean; processWear?: boolean; processCitizens?: boolean |
| `time.advanceToDay` | `simulation.time` | server | SANDBOX | `debug:sandbox` | sim | sim | day: integer [1..3651]; granularity?: select; processEconomy?: boolean; processWear?: boolean; processCitizens?: boolean |
| `economy.adjustBalance` | `economy.treasury` | server | SANDBOX | `debug:sandbox` | sim | sim | mode: select; amount?: number [-1000000000..1000000000] |
| `economy.runBudgetCycles` | `economy.treasury` | server | SANDBOX | `debug:sandbox` | sim | sim | cycles: integer [1..480] |
| `economy.setFlowFreeze` | `economy.treasury` | server | SANDBOX | `debug:godmode` | sim | sim | freezeRevenue: boolean; freezeExpenses: boolean |
| `economy.setTaxRate` | `economy.treasury` | server | SANDBOX | `debug:sandbox` | sim | sim | tax: select; rate: integer [0..100] |
| `economy.setServiceFunding` | `economy.treasury` | server | SANDBOX | `debug:sandbox` | sim | sim | service: select; level: integer [0..3] |
| `balance.setParameter` | `economy.balancing` | server | SANDBOX | `debug:balance` | sim | sim | parameterId: select; value: number [0..1000000] |
| `balance.resetParameter` | `economy.balancing` | server | SANDBOX | `debug:balance` | sim | sim | parameterId: select |
| `balance.resetAll` | `economy.balancing` | server | SANDBOX | `debug:balance` | sim | sim | — |
| `balance.applyPatch` | `economy.balancing` | server | SANDBOX | `debug:balance` | sim | sim | patch: json |
| `population.fill` | `population.core` | server | SANDBOX | `debug:sandbox` | sim | sim | targetPopulation: integer [1..2500]; respectInfrastructure?: boolean |
| `population.evictHouseholds` | `population.core` | server | SANDBOX | `debug:sandbox` | sim | sim | households: integer [1..1000] |
| `population.evictBuilding` | `population.core` | server | SANDBOX | `debug:sandbox` | sim | sim | buildingId: string |
| `happiness.setOverride` | `population.happiness` | server | SANDBOX | `debug:godmode` | sim | sim | value: integer [0..100] |
| `happiness.clearOverride` | `population.happiness` | server | SANDBOX | `debug:godmode` | sim | sim | — |
| `buildings.build` | `buildings.core` | server | SANDBOX | `debug:sandbox` | sim | sim | buildingType: select; x: integer [0..31]; z: integer [0..31]; rotation?: integer [0..3] |
| `buildings.demolish` | `buildings.core` | server | SANDBOX | `debug:sandbox` | sim | sim | x: integer [0..31]; z: integer [0..31] |
| `buildings.setClosed` | `buildings.core` | server | SANDBOX | `debug:sandbox` | sim | sim | x: integer [0..31]; z: integer [0..31]; closed: boolean |
| `roads.setWear` | `roads.maintenance` | server | SANDBOX | `debug:sandbox` | sim | sim | buildingId: string; wear: number [0..100] |
| `godMode.set` | `debug.godmode` | server | SANDBOX | `debug:godmode` | sim | sim | option: select; enabled: boolean |
| `event.trigger` | `debug.events` | server | SANDBOX | `debug:godmode` | sim | sim | eventId: select; magnitude: number [-1000000..1000000] |
| `snapshot.create` | `debug.snapshots` | server | SANDBOX | `debug:sandbox` | não | não | label: string |
| `snapshot.restore` | `debug.snapshots` | server | SANDBOX | `debug:sandbox` | sim | sim | snapshotId: string |
| `snapshot.delete` | `debug.snapshots` | server | SANDBOX | `debug:sandbox` | não | não | snapshotId: string |
| `history.undo` | `debug.snapshots` | server | SANDBOX | `debug:sandbox` | sim | não | — |
| `history.redo` | `debug.snapshots` | server | SANDBOX | `debug:sandbox` | sim | não | — |
| `scenario.import` | `debug.scenarios` | server | GLOBAL | `debug:sandbox` | sim | não | scenario: json; replay?: boolean |
| `scenario.applyPreset` | `debug.scenarios` | server | SANDBOX | `debug:sandbox` | sim | sim | presetId: select |
| `regression.run` | `debug.regression` | server | GLOBAL | `debug:sandbox` | sim | não | profile: json |
| `visual.setClock` | `visual.daynight` | client | LOCAL_VIEW | `debug:visual` | não | não | mode: select; hour?: integer [0..23]; minute?: integer [0..59]; speed?: select |
| `camera.focus` | `visual.camera` | client | LOCAL_VIEW | `debug:visual` | não | não | x: integer [0..31]; z: integer [0..31] |
| `camera.reset` | `visual.camera` | client | LOCAL_VIEW | `debug:visual` | não | não | — |

## 3. Parâmetros

| Id | Tipo | Valor do código | Unidade | Substituível no cenário | Fonte |
|---|---|---|---|---|---|
| `balance.serviceAdminCostPerLevel` | BALANCING | 0.5 | $/dia por nível | sim | `lib/game/balance.ts` · `SERVICE_ADMIN_COST_PER_LEVEL` |
| `balance.serviceOperationCostPerResidentPerLevel` | BALANCING | 0.1 | $/dia por morador e nível | sim | `lib/game/balance.ts` · `SERVICE_OPERATION_COST_PER_RESIDENT_PER_LEVEL` |
| `balance.municipalUpkeepRatePerDay` | BALANCING | 0.002 | fração/dia | sim | `lib/game/balance.ts` · `MUNICIPAL_UPKEEP_RATE_PER_DAY` |
| `balance.energyImportPrice` | BALANCING | 0.3 | $/unidade/dia | sim | `lib/game/balance.ts` · `ENERGY_IMPORT_PRICE` |
| `balance.waterImportPrice` | BALANCING | 0.25 | $/unidade/dia | sim | `lib/game/balance.ts` · `WATER_IMPORT_PRICE` |
| `balance.energyExportPrice` | BALANCING | 0.1 | $/unidade/dia | sim | `lib/game/balance.ts` · `ENERGY_EXPORT_PRICE` |
| `balance.waterExportPrice` | BALANCING | 0.08 | $/unidade/dia | sim | `lib/game/balance.ts` · `WATER_EXPORT_PRICE` |
| `balance.startingMoney` | BALANCING | 5000 | $ | não (somente leitura) | `lib/game/constants.ts` · `STARTING_MONEY` |
| `balance.taxDiscontentReference` | BALANCING | 30 | % | não (somente leitura) | `lib/game/balance.ts` · `TAX_DISCONTENT_REFERENCE` |
| `time.tickMs` | ENGINE_LIMIT | 30000 | ms reais | não (somente leitura) | `lib/game/balance.ts` · `TICK_MS` |
| `time.ticksPerGameDay` | ENGINE_LIMIT | 48 | ticks/dia | não (somente leitura) | `lib/game/balance.ts` · `TICKS_PER_GAME_DAY` |
| `time.realMinutesPerGameDay` | ENGINE_LIMIT | 24 | min reais | não (somente leitura) | `lib/game/clock.ts` · `DEFAULT_GAME_CLOCK_CONFIG.realMinutesPerGameDay` |
| `economy.taxLimitMax` | ENGINE_LIMIT | 100 | % | não (somente leitura) | `lib/game/balance.ts` · `TAX_RATE_LIMITS.income.max` |
| `economy.defaultIncomeTaxMiddle` | SIMULATION_STATE | 8 | % | não (somente leitura) | `lib/game/economy.ts` · `DEFAULT_POLICY.classTaxRates.MIDDLE` |
| `population.maxSandboxCitizens` | ENGINE_LIMIT | 2500 | cidadãos | não (somente leitura) | `lib/debug/registry/parameters.ts` · `SANDBOX_MAX_CITIZENS` |
| `world.gridSize` | ENGINE_LIMIT | 32 | tiles por lado | não (somente leitura) | `lib/game/constants.ts` · `GRID_SIZE` |

## 4. Eventos experimentais

| Id | Módulo | Estado | Efeito / sprint |
|---|---|---|---|
| `budgetShock` | `debug.events` | ✅ implementado | Soma a intensidade (±$) ao caixa do cenário. |
| `roadDamage` | `debug.events` | ✅ implementado | Soma a intensidade (pontos) ao desgaste; estado pelos limites do motor. |
| `migrationWave` | `debug.events` | ✅ implementado | Até N famílias pelo motor (regra do OCCUPY). |
| `exodus` | `debug.events` | ✅ implementado | Remove N famílias inteiras e desocupa as casas. |
| `crimeWave` | `order.crime` | 🔒 bloqueado | Sprint 28 |
| `corruptionScandal` | `order.corruption` | 🔒 bloqueado | Sprint 32 |
| `protest` | `politics.protests` | 🔒 bloqueado | Sprint 38 |
| `epidemic` | `services.health` | 🔒 bloqueado | Sprint 09 |
| `fire` | `services.education` | 🔒 bloqueado | Sprint 10 |
| `bankCrisis` | `economy.banks` | 🔒 bloqueado | Sprint 14 |
| `election` | `politics.elections` | 🔒 bloqueado | Sprint 15 |
| `coup` | `politics.military` | 🔒 bloqueado | Sprint 37 |

Crime, corrupção, protesto e golpe são **comandos abstratos de simulação** e continuam bloqueados até as sprints responsáveis.

## 5. Inspetores de entidade

| Id | Entidade | Estado | Campos | Comandos |
|---|---|---|---|---|
| `citizen` | Cidadãos | ✅ implementado | id, name, age, citizenClass, employed, workState, homeBuildingId, workplaceBuildingId, salary, monthlyExpenses, opinion.score | `population.evictBuilding` |
| `building` | Construções | ✅ implementado | id, type, x, z, rotation, occupied, closed | `buildings.demolish`, `buildings.setClosed`, `population.evictBuilding`, `camera.focus` |
| `road` | Vias | ✅ implementado | id, type, x, z, maintenance.wear, maintenance.status | `roads.setWear` |
| `region` | Bairros | 🟡 parcial (04) | id, name, zone, citizenClass, tiles | — |
| `chunk` | Chunks | 🔒 bloqueado (17.1) | — | — |

## 6. Presets de cenário

| Id | Nome | Descrição | Passos |
|---|---|---|---|
| `insolvency` | Insolvência | Caixa negativo: construções bloqueadas pela regra da Sprint 01. | `economy.adjustBalance` |
| `night1800` | Entardecer (18:00) | Leva o relógio virtual às 18:00 sem processar economia (validação da Sprint 02). | `time.setTimeOfDay` |
| `wornRoads` | Vias desgastadas | Aplica 60 pontos de desgaste a todas as vias. | `event.trigger` |
| `frozenRevenue` | Receitas congeladas | Somente despesas entram no caixa. | `economy.setFlowFreeze` |

## 7. God Mode

| Opção | Regras suspensas | Escopo | Como encerrar |
|---|---|---|---|
| `freeConstruction` | Custo de construção não é cobrado; Bloqueio de construção com caixa negativo é ignorado | Somente comandos buildings.build deste cenário | Desligar a opção, restaurar um snapshot anterior ou excluir o cenário |
| `unlimitedMoney` | Caixa fixado em $1.000.000.000 após cada comando; Insolvência e lançamentos não alteram o caixa | Somente este cenário experimental | Desligar a opção (o caixa anterior é restaurado) ou excluir o cenário |
| `freezeWear` | Desgaste das vias não avança com o tempo | Saltos e reconciliações deste cenário | Desligar a opção |
| `freezeCitizens` | Estados de trabalho dos cidadãos não mudam na troca dia/noite | Saltos e reconciliações deste cenário | Desligar a opção |
