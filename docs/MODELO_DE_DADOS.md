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
| `money` | number | $ (inteiro após ticks) | `STARTING_MONEY` = 5000 | Piso 0 nos ticks |
| `lastTickAt` | number | ms epoch | agora | Âncora dos ticks de orçamento (resto preservado) |
| `clockStartedAt` | number | ms epoch | agora | Base do relógio do jogo; ausente em save legado → reinicia em "agora" |
| `gameTime` | `{ totalMinutes }` | min | `createGameTime()` | **Legado**: gravado, nunca lido (O-03) |
| `timeStage` | number | `1` = DAY, `0` = NIGHT | `0` | Usado para detectar virada de estágio. Começa em 0 (NIGHT) embora o relógio comece 07:00 (DAY): a primeira leitura sempre registra uma "virada" |
| `policy` | `CityPolicy` | ver §4 | `DEFAULT_POLICY` + modelo/ideologia escolhidos | Normalizada por `sanitizePolicy` |
| `regions` | `CityRegion[]` | | `[]` | Desde a 00.1, `DEMARCATE_REGION` reconstrói a região: tiles inteiros dentro do grid e sem duplicatas, alíquota 0–50, zona/classe em listas fechadas (KD-11 corrigido) |
| `buildings` | `Building[]` | | `starterBuildings(seed)`: 2 `HOUSE` vagas, 2 `ROAD`, 1 `SHOP` | Save legado em formato mapa é normalizado para lista (`normalizeBuildings`) |
| `terrainOverrides` | `Record<"x:z", TerrainType>` | | ausente | Edições de terreno sobre o procedural |
| `citizens` | `Citizen[]` | | `[]` | |

Escrita (Sprint 00.1, KD-05 corrigido): **uma transação por requisição**. Na criação, `tx.set(cityRef, doc)` + `tx.set(userRef, …, {merge:true})` no mesmo commit; nas ações e no GET, as mudanças são acumuladas e aplicadas num único `tx.update` (sem `update` quando nada mudou). Conflito → reexecução a partir do estado novo (até 5 tentativas). Antes: `cityRef.set`/`cityRef.update` sem transação (*lost update*).

## 3. Estado entregue ao cliente `CityState` (`types/city.ts`)

`CityState` = `ResourceState` + campos abaixo, montado por `docToState` → `deriveState` (`economy.ts`). **Nada aqui é persistido como valor derivado**; tudo é recalculado a cada resposta.

| Campo | Origem | Unidade / faixa |
|---|---|---|
| `money` | doc | $ arredondado |
| `population` | Σ `population` do catálogo das residências **ocupadas** | pessoas |
| `happiness` | edificações + serviços − impostos | 0–100 |
| `energy`, `water` | produção conectada − consumo conectado (`utilityNetwork`) | unidades abstratas; pode ser negativo |
| `energyExport`, `waterExport` | excedente de redes ligadas à borda | ≥ 0 |
| `buildings`, `citizens`, `regions`, `policy`, `terrainOverrides` | doc | |
| `services` | `deriveServiceIndices(policy, population)` | 0–100 por serviço |
| `budget` | `deriveBudget(policy, population, jobs)` | $/tick (ver `docs/SIMULACAO.md`) |
| `timeStage`, `clock` | `createGameClock(clockStartedAt, now)` | `day`≥1, `hour` 0–23, `minute` 0–59 |

`City` (metadados): `id`, `ownerId`, `name`, `seed`, `clockStartedAt`, `createdAt`, `updatedAt`.

## 4. `CityPolicy`

| Campo | Domínio após `sanitizePolicy` | Default (`DEFAULT_POLICY`) |
|---|---|---|
| `taxRate` | média arredondada das 7 alíquotas (3 de classe + 4 seletivas) | 8 |
| `economicModel` | `SANDBOX`, `SOCIAL_MARKET`, `FREE_MARKET`, `PLANNED_ECONOMY`, `WELFARE_STATE` | `SOCIAL_MARKET` |
| `ideology` | 14 valores (`SOCIAL_DEMOCRACY`, …, `TECHNOCRACY`) | `SOCIAL_DEMOCRACY` |
| `classTaxRates` | `{LOW, MIDDLE, HIGH}`, 0–50, arredondado | `{3, 8, 14}` |
| `selectiveTaxes` | `{consumption, energy, water, fuel}`, 0–50 | `{4, 3, 2, 5}` |
| `services` | 8 serviços (`education`, `health`, `security`, `prevention`, `waste`, `transit`, `roads`, `sewage`), nível 0–3 | todos 1 |
| `utilityFunding` | `{energy, sewage}`, 0–3 | `{2, 2}` |
| `prices` | `EconomyPrices` (`jobs[]`, `salary`, `rent`, `consumption`) | `DEFAULT_PRICES` |

Regras atuais relevantes:
- Sem oferta positiva de energia/água, `utilityFunding` e `services.sewage` ficam travados em 2 (teste POL-I-03).
- Um `SET_POLICY` **parcial** devolve `economicModel`/`ideology` ao default (risco **POL-I-04**, ver `docs/API_E_SEGURANCA.md`).
- Save com `policy` sem `prices` e com cidadãos quebra o carregamento (HTTP 500) 🐞 KD-14.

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
| `policy` sem `prices` + cidadãos | **HTTP 500** | 🐞 KD-14 |

Não há campo de versão de schema. 📋 Migrações explícitas são tema das sprints de release (16/20).

## 9. Limites

- Grid 32×32; edição de terreno em lote limitada a 900 tiles por ação.
- Nome da cidade 2–40 (criação) / corte em 40 (rename); `displayName` do perfil 2–40.
- Documento Firestore tem limite de 1 MiB: a cidade inteira (edificações + cidadãos) está em um documento — risco de crescimento para sprints futuras (não medido na Sprint 00).
