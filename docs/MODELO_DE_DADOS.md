# Modelo de dados — PolyCity 0.6.0.2 (baseline)

> Sprint 00, atualizado na Sprint 00.1 (escrita transacional, validação, perfil — **sem mudança de esquema nem migração**). Fonte: `types/city.ts`, `types/game.ts`, `lib/game/server.ts` (`CityDoc`, `docToState`, `docToCity`, `getOrCreateCity`), `lib/game/economy.ts` (`DEFAULT_POLICY`), `lib/game/constants.ts`.
> Legenda: ✅ implementado · 🟡 parcial · 🐞 defeito conhecido (`docs/BASELINE_0.6.0.2.md`) · O-xx observação.

## 1. Coleções Firestore (reais)

| Caminho | Escrito por | Conteúdo |
|---|---|---|
| `cities/{uid}` | `lib/game/server.ts` (Admin SDK) | Documento único e autoritativo da cidade (`CityDoc`) |
| `users/{uid}` | `server.ts` (criação da cidade) e `app/api/profile/route.ts` | Perfil: `uid`, `email`, `displayName`, `photoURL`, `cityId`, `createdAt`, `isRenamed`, `anonymousExpiresAt` |

Não existem outras coleções, subcoleções ou índices no código. Um jogador = uma cidade, com ID do documento igual ao `uid` do Firebase Auth.

~~🐞 KD-20~~ ✅ **corrigido na Sprint 00.1**: a criação da cidade gravava `users/{uid}` com `set()` sem merge, apagando `isRenamed` e `anonymousExpiresAt`. Agora usa `tx.set(ref, campos, {merge: true})` na mesma transação da cidade e só define `displayName`/`createdAt` se ainda não existirem [PRF-I-01..05, AEM-04]. A renomeação (`POST /api/profile`) também é transacional (KD-17) [CON-I-14].

## 2. Documento persistido `CityDoc` (`server.ts`, interface interna)

| Campo | Tipo | Unidade / domínio | Default na criação | Observações |
|---|---|---|---|---|
| `id`, `ownerId` | string | uid | `user.uid` | |
| `name` | string | 2–40 caracteres (validado na criação; `RENAME_CITY` corta em 40) | do payload | |
| `seed` | number | uint32 | hash FNV-1a do uid (`seedFromUid`) | Terreno procedural determinístico (`generateTerrain`) |
| `createdAt`, `updatedAt` | string | ISO 8601 | agora | |
| `money` | number | $ em centavos (`toCents`, Sprint 01) | `STARTING_MONEY` = 5000 | **Sem piso** desde a Sprint 01: pode ficar negativo, e com caixa < 0 construções são recusadas |
| `lastTickAt` | number | ms epoch | agora | Âncora dos ticks de orçamento (resto preservado) |
| `clockStartedAt` | number | ms epoch | agora | Base do relógio do jogo; ausente em save legado → reinicia em "agora" |
| `gameTime` | `{ totalMinutes }` | min | `createGameTime()` | **Legado**: gravado, nunca lido (O-03) |
| `timeStage` | number | `1` = DAY, `0` = NIGHT | `0` | Usado para detectar virada de estágio. Começa em 0 (NIGHT) embora o relógio comece 07:00 (DAY): a primeira leitura sempre registra uma "virada" |
| `policy` | `CityPolicy` | ver §4 | `DEFAULT_POLICY` + modelo/ideologia escolhidos | Normalizada por `sanitizePolicy` |
| `regions` | `CityRegion[]` | | `[]` | Desde a 00.1, `DEMARCATE_REGION` reconstrói a região: tiles inteiros dentro do grid e sem duplicatas, alíquota 0–100 (`TAX_RATE_LIMITS.regional`, retificação da Sprint 01; antes 0–50), zona/classe em listas fechadas (KD-11 corrigido) |
| `buildings` | `Building[]` | | `starterBuildings(seed)`: 2 `HOUSE` vagas, 2 `ROAD`, 1 `SHOP` | Save legado em formato mapa é normalizado para lista (`normalizeBuildings`) |
| `terrainOverrides` | `Record<"x:z", TerrainType>` | | ausente | Edições de terreno sobre o procedural |
| `citizens` | `Citizen[]` | | `[]` | |

Escrita (Sprint 00.1, KD-05 corrigido): **uma transação por requisição**. Na criação, `tx.set(cityRef, doc)` + `tx.set(userRef, …, {merge:true})` no mesmo commit; nas ações e no GET, as mudanças são acumuladas e aplicadas num único `tx.update` (sem `update` quando nada mudou). Conflito → reexecução a partir do estado novo (até 5 tentativas). Antes: `cityRef.set`/`cityRef.update` sem transação (*lost update*).

## 3. Estado entregue ao cliente `CityState` (`types/city.ts`)

`CityState` = `ResourceState` + campos abaixo, montado por `docToState` → `deriveState` (`economy.ts`). **Nada aqui é persistido como valor derivado**; tudo é recalculado a cada resposta.

| Campo | Origem | Unidade / faixa |
|---|---|---|
| `money` | doc | $ (centavos) |
| `population` | Σ `population` do catálogo das residências **ocupadas** | pessoas |
| `happiness` | edificações + serviços − impostos | 0–100 |
| `energy`, `water` | produção conectada − consumo conectado (`utilityNetwork`) | unidades abstratas; pode ser negativo |
| `energyExport`, `waterExport` | excedente de redes ligadas à borda | ≥ 0 |
| `buildings`, `citizens`, `regions`, `policy`, `terrainOverrides` | doc | |
| `services` | `deriveServiceIndices(policy, population)` | 0–100 por serviço |
| `budget` | `computeBudget({ buildings, citizens, regions, policy })` (Sprint 01) | $/dia de jogo, rubricas discriminadas e `netPerTick` (ver `docs/SIMULACAO.md` §2) |
| `timeStage`, `clock` | `createGameClock(clockStartedAt, now)` | `day`≥1, `hour` 0–23, `minute` 0–59 |

`City` (metadados): `id`, `ownerId`, `name`, `seed`, `clockStartedAt`, `createdAt`, `updatedAt`.

## 4. `CityPolicy`

| Campo | Domínio após `sanitizePolicy` | Default (`DEFAULT_POLICY`) |
|---|---|---|
| `taxRate` | média arredondada das 7 alíquotas (3 de classe + 4 seletivas) | 8 |
| `economicModel` | `SANDBOX`, `SOCIAL_MARKET`, `FREE_MARKET`, `PLANNED_ECONOMY`, `WELFARE_STATE` | `SOCIAL_MARKET` |
| `ideology` | 14 valores (`SOCIAL_DEMOCRACY`, …, `TECHNOCRACY`) | `SOCIAL_DEMOCRACY` |
| `classTaxRates` | `{LOW, MIDDLE, HIGH}`, 0–100 (`TAX_RATE_LIMITS`), arredondado | `{3, 8, 14}` |
| `selectiveTaxes` | `{consumption, energy, water, fuel}`, 0–100 | `{4, 3, 2, 5}` |
| `services` | 8 serviços (`education`, `health`, `security`, `prevention`, `waste`, `transit`, `roads`, `sewage`), nível 0–3 | todos 1 |
| `utilityFunding` | `{energy, sewage}`, 0–3 | `{2, 2}` |
| `prices` | `EconomyPrices` (`jobs[]`, `salary`, `rent`, `consumption`) | `DEFAULT_PRICES` |

Regras atuais relevantes:
- Sem oferta positiva de energia/água, `utilityFunding` e `services.sewage` ficam travados em 2 (teste POL-I-03).
- Um `SET_POLICY` **parcial** devolve `economicModel`/`ideology` ao default (risco **POL-I-04**, ver `docs/API_E_SEGURANCA.md`).
- ~~Save com `policy` sem `prices` e com cidadãos quebra o carregamento (HTTP 500)~~ ✅ KD-14 corrigido na Sprint 01: `migratePolicy` completa os campos (idempotente) [PER-06..08].

## 5. `Building` e catálogo

| Campo | Tipo | Domínio |
|---|---|---|
| `id` | string | `b_` + 8 caracteres aleatórios (`makeId`) |
| `type` | `BuildingType` | 42 tipos em `lib/game/buildings.ts` (catálogo com `cost`, `size`, `population`, `jobs`, produção/consumo de energia e água, `happiness`, cores) |
| `x`, `z` | number | 0..31 (`GRID_SIZE` = 32). Desde a 00.1 só inteiros finitos chegam ao servidor (KD-08 corrigido); saves antigos com valores inválidos não são migrados (nenhum encontrado nos testes) |
| `rotation` | number | 0–3 (ROTATE normaliza; BUILD não valida) |
| `level` | number | 1 |
| `occupied` | boolean? | só residências; passa a `true` na ação `OCCUPY` |
| `maintenance` | `{status, wear, degradationRate, lastMaintainedAt}`? | vias: `wear` 0–100; `degradationRate` 0.02 (2 pontos/dia real); status por limiar |
| `roadCondition`, `closed` | redundantes com `maintenance.status` | gravados juntos pelo servidor (O-06) |
| `workerBuildingId` | string? | vínculo auxiliar |

Sobreposição permitida: `ELECTRIC_GRID`, `WATER_PIPE`/`SEWER` podem dividir o tile com `ROAD`. Pontes (`BRIDGE`) exigem água e via adjacente.

`Tile` (`types/game.ts`): `x`, `z`, `terrain` (`GRASS`, `WATER`, `ROCK`, `FOREST`, `SAND`), `occupiedBy`. Não é persistido; é gerado da `seed` + `terrainOverrides`.

## 6. `Citizen`

| Campo | Domínio |
|---|---|
| `id` | `c_` + 8 caracteres aleatórios |
| `name`, `age` | `createHousehold`: 1 adulto 18–64 + demais membros |
| `lifeStage` | `BABY`, `CHILD`, `TEEN`, `ADULT`, `ELDERLY` |
| `education` | `NONE` … `POSTGRADUATE` |
| `homeBuildingId` | id da residência (obrigatório) |
| `workplaceBuildingId`, `employed` | vínculo de emprego (`assignCitizensToWorkplaces`) |
| `workState` | `HOME`, `TO_WORK`, `WORK`, `TO_HOME` (tipado como `string` no `Citizen`) |
| `citizenClass`, `salary`, `monthlyExpenses` | classe `LOW`/`MIDDLE`/`HIGH` e valores de `prices` |
| `opinion` | `CitizenOpinion` — 12 dimensões declaradas, só 6 calculadas 🐞 KD-04 |

`OCCUPY` cria 4 cidadãos por residência; `VACATE` os remove instantaneamente.

## 7. IDs, relações e invariantes

```mermaid
erDiagram
  USER ||--|| CITY : "cities/{uid}"
  CITY ||--o{ BUILDING : buildings
  CITY ||--o{ CITIZEN : citizens
  CITY ||--o{ REGION : regions
  BUILDING ||--o{ CITIZEN : "homeBuildingId"
  BUILDING |o--o{ CITIZEN : "workplaceBuildingId"
```

Invariantes verificadas por testes (ver `docs/MATRIZ_DE_TESTES.md`):
- Um tile tem no máximo uma edificação, exceto as redes sobre via.
- Demolir uma residência remove seus moradores; demolir um local de trabalho reatribui os trabalhadores.
- Demolir uma via remove as redes sobre ela.
- O débito acontece uma vez por construção aceita; rejeição não debita.

## 8. Migrações e compatibilidade de saves (atuais)

| Situação | Tratamento atual | Teste |
|---|---|---|
| `buildings` em formato mapa | convertido para lista, preservando ids e coordenadas | PER-01, PER-03 |
| `clockStartedAt` ausente | reiniciado em "agora" | CLK-I-02 |
| vias sem `maintenance` | bloco default (REGULAR, desgaste 0) | PER-02 |
| `timeStage` não numérico | 0 | — |
| `gameTime` ausente | `createGameTime()` | — |
| `policy` sem `prices` + cidadãos | `migratePolicy` completa campo a campo e normaliza alíquotas a 0–100 (Sprint 01) | PER-06..08, ECO-32..35, ECO-41 |

Não há campo de versão de schema. 📋 Migrações explícitas são tema das sprints de release (16/20).

## 9. Limites

- Grid 32×32; edição de terreno em lote limitada a 900 tiles por ação.
  - Observação (2026-12-14, sem correção): há **dois limites** no código. `validation.ts` aceita até `MAX_TILES_PER_ACTION = GRID_SIZE²` (1024) tiles por ação, e `server.ts` (`SET_TERRAIN`) rejeita lotes acima de 900. O efetivo para terreno é 900 [GRD-I-16]. Os dois dependem do tamanho fixo do mapa e devem ser unificados e desacoplados de `GRID_SIZE` na expansão territorial (`docs/EXPANSAO_TERRITORIAL.md`, Sprints 17/17.1).
- Nome da cidade 2–40 (criação) / corte em 40 (rename); `displayName` do perfil 2–40.
- Documento Firestore tem limite de 1 MiB: a cidade inteira (edificações + cidadãos) está em um documento — risco de crescimento para sprints futuras (não medido na Sprint 00).

> Correção documental (2026-12-14): as linhas de `money`, `budget`, `classTaxRates`, `selectiveTaxes`, `regions` e KD-14 foram alinhadas ao código da Sprint 01 e da retificação (PR #6 e #7). Elas ainda descreviam a baseline.

## 10. Modelo de dados futuro (📋 conceitual — nenhuma tabela ou migration criada)

Proposta de entidades relacionais para PostgreSQL (Sprint 00.3 em diante; `docs/ARQUITETURA_ALVO.md` §5–6). Cada entidade só é modelada de fato na sprint que a usa, para evitar modelagem excessiva antecipada.

**Regras gerais (a validar sprint a sprint):**
- **Isolamento por cidade:** toda tabela de jogo tem `city_id`, com FK para `cities` e `ON DELETE` explícito. A RLS é deny-by-default e só o backend acessa.
- **Integridade referencial:** FKs em todos os vínculos. Demolir ou remover define o destino dos dependentes (cascata, nulo ou bloqueio) e é testado.
- **Propriedade** explícita: `owner_type` + `owner_id`, ou `property_ownership`.
- **Índices:** `(city_id)`, `(city_id, gx, gz)` e `(city_id, chunk_x, chunk_z)` para dados espaciais; `(city_id, at)` para históricos; chaves únicas para idempotência.
- **Retenção:** históricos com política (últimos N registros + agregados diários). Eventos de baixa relevância não são persistidos.
- **Crescimento:** estimar linhas por cidade e por dia na sprint de introdução e medir na 00.5/41.
- **Dinheiro** em centavos inteiros (`bigint`). Tempo em `timestamptz`.

| Entidade | Domínio | Sprint | Chave / relações principais | Observação de volume e retenção |
|---|---|---|---|---|
| `profiles` | Security | 00.3 | `id` = usuário | 1 por jogador |
| `cities` | City | 00.3 | `id`, `owner_id`, `seed`, `schema_version`, `version` (concorrência), `money_cents` | 1 por cidade (hoje 1 por jogador) |
| `city_chunks` | City | 00.3 (contrato) / 17.1 | `(city_id, chunk_x, chunk_z)` único, `price_paid_cents`, `acquired_at` | ≤ dezenas por cidade |
| `terrain_chunks` | City | 17 (opcional) | `(city_id, chunk_x, chunk_z)`, `generator_version` | só metadados; nunca tiles procedurais |
| `terrain_overrides` | City | 00.3 | `(city_id, gx, gz)` único, `terrain`, `elevation?` | só alterações do jogador |
| `buildings` | Buildings | 00.3 | `id`, `city_id`, `type`, `gx`, `gz`, `rotation`, `state` | ~2.000 numa cidade L |
| `infrastructure` | Infrastructure | 00.3/07 | vias, pontes e redes (ou subtipo de `buildings`) | ⏳ decidir na 00.3 |
| `spatial_regions` | City | 00.3 | regiões/bairros (hoje `regions`), com tiles | — |
| `asset_definitions` | Rendering | 00.5 (contrato) / 19.1 | `asset_id`, `version`, metadados e URL | arquivos fora do banco |
| `citizens` | Citizens | 00.3 | `id`, `city_id`, `home_building_id` FK, `workplace_building_id` FK nulo | ~1.000 na L; crescerá |
| `households` | Households | 26 | `id`, `city_id`, `home_building_id` | — |
| `citizen_needs` | Life Simulation | 24 | `citizen_id`, `need`, `value`, `rate`, `since` | escrita só por evento ou checkpoint |
| `citizen_finances` / `financial_accounts` | Personal Economy | 25 | `id`, `owner_type`, `owner_id`, `balance_cents` | 1 por titular |
| `personal_transactions` / `public_transactions` (ou `ledger_entries`) | Economy | 25 | `id` idempotente, `from_account`, `to_account`, `amount_cents`, `kind`, `reason`, `at` | agregação por tick e rubrica; retenção + saldo consolidado |
| `citizen_relationships` | Citizens | 26 | `(citizen_a, citizen_b, kind)` | limite por cidadão |
| `citizen_inventory` | Personal Economy | 23/25 | itens fora de interiores | — |
| `citizen_schedules` | Life Simulation | 24 | rotina por cidadão (S0/S1) | S2 sem linha individual |
| `citizen_life_events` | Citizens | 26 | `citizen_id`, `kind`, `at`, `payload` | só eventos relevantes; retenção |
| `building_interiors` | Interiors | 22 | `building_id` único, `generator_version`, `diff` | só diferenças |
| `interior_rooms` | Interiors | 22 | só se o diff por cômodo for necessário | ⏳ evitar se `diff` bastar |
| `furniture_catalog` | Furniture | 23 | dados estáticos versionados | — |
| `furniture_instances` | Furniture | 23 | `id`, `catalog_id`, `owner`, `interior_id?`, posição, rotação, `condition` | — |
| `property_ownership` | Personal Economy | 25 | `asset_type`, `asset_id`, `owner_type`, `owner_id`, `since` | histórico de propriedade com retenção |
| `businesses` | Business | 11 | `id`, `building_id`, `account_id` | — |
| `employment_contracts` | Business | 11/25 | `citizen_id`, `business_id`, salário, início e fim | — |
| `loans` | Public/Personal Economy | 14 (municipal) / 25 (⏳ pessoal) | contrato e cronograma | — |
| `crime_events` | Crime | 28 | `id`, categoria, autor, vítima, local, `at`, gravidade | retenção + estatísticas agregadas |
| `crime_evidence` | Crime | 28/30 | `crime_event_id` | — |
| `police_reports` | Police | 29 | ocorrências | retenção |
| `investigations` | Police/Justice | 30 | `crime_event_id`, estado | — |
| `court_cases` | Justice | 31 | `investigation_id?`, réu, estado | — |
| `sentences` | Justice | 31 | `court_case_id`, tipo e duração | — |
| `prisons` | Justice | 31 | instituição (ou tipo de building) | — |
| `political_parties` | Politics | 35 | — | — |
| `political_regimes` | Governance | 36 | tabela de regras (dados) | estático + vigente por cidade |
| `elections` | Politics | 15 | ciclo, fase, resultado | histórico limitado |
| `mandates` | Politics | 15/35 | titular, início e fim, origem | — |
| `laws` | Governance | 34 | versão, vigência | — |
| `government_actions` | Governance | 32/34 | ação, alvo, base legal, `at` | registro permanente (auditoria) |
| `military_institutions` | Military | 37 | — | — |
| `political_events` | Governance | 36/37 | transições e crises | — |
| `social_events` | Social Events | 13/38 | protestos, greves, posts (ou `citizen_posts`) | limites de geração e retenção |
| `simulation_checkpoints` | Simulation | 00.4 | `city_id`, `at`, `version` | último N |
| `game_commands` | Persistence | 00.3/00.4 | `(city_id, command_id)` único, resultado | retenção curta (janela de idempotência) |

**Normalização:** 3FN por padrão. `jsonb` só para blocos versionados e pouco consultados (por exemplo `diff` de interior, payload de evento), sempre com validação no backend. Agregações (estatísticas por dia ou bairro) são tabelas derivadas regeneráveis.

