import "server-only"

import type { DecodedIdToken } from "firebase-admin/auth"

import type {
  City,
  CityPolicy,
  CityState,
  Building,
  Citizen,
  FundingLevel,
  CityRegion,
} from "@/types/city"

import type {
  GameAction,
  GameResponse,
} from "@/types/game"

import type { DocumentData, DocumentReference, Firestore, Transaction, UpdateData } from "firebase-admin/firestore"
import { adminDb } from "@/lib/firebase/admin"

import { getBuilding } from "./buildings"
import { hasBuildingUtility } from "./utilityNetwork"
import { clampTaxRate, type BudgetCoefficients, type BudgetFlow } from "./balance"

import {
  applyBudgetTicks,
  computeCitizenFinances,
  deriveState,
  deriveServiceIndices,
  DEFAULT_POLICY,
  DEFAULT_PRICES,
  migratePolicy,
  PUBLIC_SERVICES,
  calculateCitizenOpinion,
  toCents,
} from "./economy"

import {
  generateTerrain,
  applyOccupancy,
} from "./grid"

import {
  commuteInfrastructureSignature,
  createCommuteRoutes,
  isHouseReachable,
} from "./traffic"

import {
  GRID_SIZE,
  STARTING_MONEY,
} from "./constants"

import {
  createGameTime,
  type GameTime,
} from "./time"

import {
  createGameClock,
} from "@/lib/game/clock"

import {
  canCitizenWork,
  createCitizen,
  resolveCommuteStates,
  updateCitizenWorkStates,
} from "./citizens"

// The authoritative game state, stored one document per city (keyed by the
// owner's Firebase uid). This module is the ONLY place that mutates game data.

export interface CityDoc {
  id: string
  ownerId: string
  name: string
  seed: number
  createdAt: string
  updatedAt: string
  money: number
  lastTickAt: number
  clockStartedAt: number
  gameTime: GameTime
  timeStage: number
  policy: CityPolicy
  regions: CityRegion[]
  buildings: Building[]
  terrainOverrides?: Record<string, import("@/types/game").TerrainType>
  citizens: Citizen[]
}

// Sprint 02.1 — opções do motor usadas APENAS pelos cenários experimentais do
// DebugTools (lib/debug/server). Rotas de jogador nunca as informam, então os
// valores padrão (todos ausentes) reproduzem exatamente a Sprint 02.
export interface EngineOptions {
  /** Coeficientes de balanceamento substituídos no cenário (balance.ts). */
  coefficients?: Partial<BudgetCoefficients>
  /** Fluxos do caixa nos lançamentos (receitas/despesas congeladas). */
  budgetFlow?: BudgetFlow
  /** false = desgaste de vias congelado. */
  processWear?: boolean
  /** false = estados de trabalho dos cidadãos congelados na troca de estágio. */
  processCitizens?: boolean
  /**
   * Fonte de aleatoriedade das famílias novas (idades/ids). Padrão:
   * Math.random — o jogo real não muda. O DebugTools passa um gerador com
   * semente para que o replay de cenários seja reproduzível.
   */
  random?: () => number
}

function terrainWithOverrides(seed: number, overrides?: Record<string, import("@/types/game").TerrainType>) {
  const terrain = generateTerrain(seed)
  for (const [key, value] of Object.entries(overrides ?? {})) {
    const [x, z] = key.split(":").map(Number)
    if (terrain[x]?.[z]) terrain[x][z] = { ...terrain[x][z], terrain: value }
  }
  return terrain
}

function normalizeBuildings(input: unknown): Building[] {
  if (Array.isArray(input)) {
    return input as Building[]
  }

  if (input && typeof input === "object") {
    return Object.values(input).filter(
      (building): building is Building =>
        Boolean(building) && typeof building === "object",
    )
  }

  return []
}

function makeId(): string {
  return `b_${Math.random()
    .toString(36)
    .slice(2, 10)}`
}

// Deterministic seed from the user id so each player gets a unique but stable
// procedural world.
function seedFromUid(
  uid: string,
): number {
  let h = 2166136261

  for (
    let i = 0;
    i < uid.length;
    i++
  ) {
    h ^= uid.charCodeAt(i)
    h = Math.imul(
      h,
      16777619,
    )
  }

  return h >>> 0
}

// Find a handful of buildable tiles near the center to seed a starter town so
// the world never opens completely empty (and never on water/rock).
function starterBuildings(
  seed: number,
): Building[] {
  const terrain =
    generateTerrain(seed)

  const center =
    Math.floor(
      GRID_SIZE / 2,
    )

  const wanted: {
    type: Building["type"]
    dx: number
    dz: number
  }[] = [
      {
        type: "HOUSE",
        dx: 0,
        dz: 0,
      },
      {
        type: "HOUSE",
        dx: 1,
        dz: 0,
      },
      {
        type: "ROAD",
        dx: 0,
        dz: 1,
      },
      {
        type: "ROAD",
        dx: 1,
        dz: 1,
      },
      {
        type: "SHOP",
        dx: 2,
        dz: 0,
      },
    ]

  const placed: Building[] = []

  for (const w of wanted) {
    // spiral out from the desired offset until we hit a buildable tile
    for (
      let r = 0;
      r < 8;
      r++
    ) {
      const tx =
        center +
        w.dx +
        (r % 2 === 0
          ? r
          : -r)

      const tz =
        center +
        w.dz

      const tile =
        terrain[tx]?.[tz]

      if (
        tile &&
        tile.terrain !== "WATER" &&
        tile.terrain !== "ROCK" &&
        !placed.some(
          (p) =>
            p.x === tx &&
            p.z === tz,
        )
      ) {
        placed.push({
          id: makeId(),
          type: w.type,
          x: tx,
          z: tz,
          rotation: 0,
          level: 1,
        })

        break
      }
    }
  }

  return placed
}

function sanitizePolicy(
  input: unknown,
): CityPolicy {
  const p =
    (input ?? {}) as Partial<CityPolicy>

  const economicModel = ["SANDBOX", "SOCIAL_MARKET", "FREE_MARKET", "PLANNED_ECONOMY", "WELFARE_STATE"].includes(String(p.economicModel))
    ? (String(p.economicModel) as CityPolicy["economicModel"])
    : DEFAULT_POLICY.economicModel

  const ideology = ["SOCIAL_DEMOCRACY", "LIBERALISM", "CONSERVATISM", "ECOLOGISM", "LIBERTARIANISM", "SOCIALISM", "NEOLIBERALISM", "WELFARE_STATE", "FISCAL_AUSTERITY", "DEVELOPMENTALISM", "ECO_SOCIALISM", "STATE_CAPITALISM", "PROGRESSIVISM", "TECHNOCRACY"].includes(String(p.ideology))
    ? (String(p.ideology) as CityPolicy["ideology"])
    : DEFAULT_POLICY.ideology

  const services = {
    ...DEFAULT_POLICY.services,
  }

  for (const s of PUBLIC_SERVICES) {
    const raw =
      Number(
        (
          p.services as
          | Record<string, number>
          | undefined
        )?.[s] ??
        DEFAULT_POLICY.services[s],
      )

    services[s] =
      Math.max(
        0,
        Math.min(
          3,
          Math.round(raw),
        ),
      ) as FundingLevel
  }

  const classTaxRates = { ...DEFAULT_POLICY.classTaxRates }
  const selectiveTaxes = { ...DEFAULT_POLICY.selectiveTaxes }
  const prices = {
    jobs: DEFAULT_PRICES.jobs.map((job) => ({ ...job })),
    salary: { ...DEFAULT_PRICES.salary },
    rent: { ...DEFAULT_PRICES.rent },
    consumption: { ...DEFAULT_PRICES.consumption },
  }
  const rawPolicy = p as CityPolicy & { classTaxRates?: Record<string, number>; selectiveTaxes?: Record<string, number>; prices?: typeof DEFAULT_PRICES }
  // Limites centralizados em lib/game/balance.ts (0–100% da base de cada imposto).
  for (const key of ["LOW", "MIDDLE", "HIGH"] as const) classTaxRates[key] = clampTaxRate(Number(rawPolicy.classTaxRates?.[key] ?? classTaxRates[key]), "income")
  for (const key of ["consumption", "energy", "water", "fuel"] as const) selectiveTaxes[key] = clampTaxRate(Number(rawPolicy.selectiveTaxes?.[key] ?? selectiveTaxes[key]), "selective")
  for (const key of ["LOW", "MIDDLE", "HIGH"] as const) {
    prices.salary[key] = Math.max(1, Number(rawPolicy.prices?.salary?.[key] ?? prices.salary[key]))
    prices.rent[key] = Math.max(0, Number(rawPolicy.prices?.rent?.[key] ?? prices.rent[key]))
  }
  for (const key of ["market", "water", "energy", "fuel", "transit"] as const) {
    prices.consumption[key] = Math.max(0, Number(rawPolicy.prices?.consumption?.[key] ?? prices.consumption[key]))
  }
  const averageTax = Math.round([...Object.values(classTaxRates), ...Object.values(selectiveTaxes)].reduce((sum, value) => sum + value, 0) / 7)
  const rawUtilityFunding = p.utilityFunding as Partial<CityPolicy["utilityFunding"]> | undefined
  const utilityFunding = {
    energy: Math.max(0, Math.min(3, Math.round(Number(rawUtilityFunding?.energy ?? DEFAULT_POLICY.utilityFunding.energy)))) as FundingLevel,
    sewage: Math.max(0, Math.min(3, Math.round(Number(rawUtilityFunding?.sewage ?? DEFAULT_POLICY.utilityFunding.sewage)))) as FundingLevel,
  }
  return { taxRate: averageTax, economicModel, ideology, classTaxRates, selectiveTaxes, services, utilityFunding, prices }
}

function docToState(
  doc: CityDoc,
  now: number = Date.now(),
  options: EngineOptions = {},
): CityState {
  // Firestore can return legacy maps (or an absent field) for buildings.
  // Normalize at the final serialization boundary so every API response is safe,
  // including responses created before the migration in getCity/performAction.
  const buildings = normalizeBuildings(doc.buildings)
  doc.buildings = buildings

  const state =
    deriveState(
      buildings,
      doc.money,
      doc.policy,
      doc.clockStartedAt,
      now,
      { citizens: doc.citizens ?? [], regions: doc.regions ?? [], coefficients: options.coefficients },
    )

  return {
    ...state,
    terrainOverrides: doc.terrainOverrides ?? {},
    regions: doc.regions ?? [],
    citizens:
      doc.citizens ?? [],
  }
}

// ---------------------------------------------------------------------------
// Sprint 01 — reconciliação central do orçamento, usada pelo GET e por todas
// as ações (antes: duas cópias). Roda dentro da transação da requisição
// (KD-05): uma releitura concorrente reexecuta tudo a partir do documento
// novo, então nenhum tick é lançado duas vezes nem se perde saldo.
// ---------------------------------------------------------------------------
function applyPendingBudget(doc: CityDoc, now: number, options: EngineOptions = {}): boolean {
  const lastTickAt = typeof doc.lastTickAt === "number" && Number.isFinite(doc.lastTickAt) ? doc.lastTickAt : now
  const ticked = applyBudgetTicks(
    doc.money,
    { buildings: doc.buildings, citizens: doc.citizens, regions: doc.regions ?? [], policy: doc.policy, coefficients: options.coefficients },
    lastTickAt,
    now,
    options.budgetFlow,
  )
  const changed = ticked.money !== doc.money || ticked.lastTickAt !== doc.lastTickAt
  doc.money = ticked.money
  doc.lastTickAt = ticked.lastTickAt
  return changed
}

// KD-14: saves antigos (política sem `prices`, sem alíquotas etc.) recebem
// defaults explícitos na leitura. Idempotente: uma política completa não muda
// e não gera escrita.
function migrateStoredPolicy(doc: CityDoc, writes: PendingCityWrites): void {
  const { policy, changed } = migratePolicy(doc.policy)
  doc.policy = policy
  if (changed) writes.update({ policy })
}

function docToCity(
  doc: CityDoc,
): City {
  return {
    id: doc.id,
    ownerId: doc.ownerId,
    name: doc.name,
    seed: doc.seed,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    clockStartedAt:
      doc.clockStartedAt,
  }
}

function createHousehold(
  size: number,
  homeBuildingId: string,
  random: () => number = Math.random,
): Citizen[] {
  const citizens: Citizen[] = []

  const adultAge =
    18 +
    Math.floor(
      random() * 47,
    )

  citizens.push(
    createCitizen(
      `c_${random()
        .toString(36)
        .slice(2, 10)}`,
      "Cidadão 1",
      adultAge,
      homeBuildingId,
    ),
  )

  for (
    let i = 1;
    i < size;
    i++
  ) {
    let age: number

    const roll =
      random()

    if (roll < 0.15) {
      age = Math.floor(
        random() * 4,
      )
    } else if (roll < 0.4) {
      age =
        4 +
        Math.floor(
          random() * 8,
        )
    } else if (roll < 0.65) {
      age =
        12 +
        Math.floor(
          random() * 6,
        )
    } else if (roll < 0.92) {
      age =
        18 +
        Math.floor(
          random() * 47,
        )
    } else {
      age =
        65 +
        Math.floor(
          random() * 25,
        )
    }

    citizens.push(
      createCitizen(
        `c_${random()
          .toString(36)
          .slice(2, 10)}`,
        `Cidadão ${i + 1}`,
        age,
        homeBuildingId,
      ),
    )
  }

  return citizens
}

function assignCitizensToWorkplaces(
  citizens: Citizen[],
  buildings: Building[],
): Citizen[] {
  const workplaces =
    buildings.filter(
      (building) => {
        const def =
          getBuilding(
            building.type,
          )

        return (
          !building.closed &&
          def.category !==
          "RESIDENTIAL" &&
          def.jobs > 0
        )
      },
    )

  const employedByWorkplace =
    new Map<
      string,
      number
    >()

  return citizens.map(
    (citizen) => {
      if (
        !canCitizenWork(
          citizen,
        )
      ) {
        const {
          workplaceBuildingId:
          _oldWorkplaceBuildingId,
          ...citizenWithoutWorkplace
        } = citizen

        return {
          ...citizenWithoutWorkplace,
          employed: false,
          workState: "HOME",
        }
      }

      let selectedWorkplace:
        | Building
        | undefined

      for (
        const workplace of workplaces
      ) {
        const current =
          employedByWorkplace.get(
            workplace.id,
          ) ?? 0

        const capacity =
          getBuilding(
            workplace.type,
          ).jobs

        if (
          current <
          capacity
        ) {
          selectedWorkplace =
            workplace

          break
        }
      }

      if (
        !selectedWorkplace
      ) {
        const {
          workplaceBuildingId:
          _oldWorkplaceBuildingId,
          ...citizenWithoutWorkplace
        } = citizen

        return {
          ...citizenWithoutWorkplace,
          employed: false,
          workState: "HOME",
        }
      }

      const current =
        employedByWorkplace.get(
          selectedWorkplace.id,
        ) ?? 0

      employedByWorkplace.set(
        selectedWorkplace.id,
        current + 1,
      )

      const workplaceChanged =
        citizen.workplaceBuildingId !==
        selectedWorkplace.id

      return {
        ...citizen,
        employed: true,
        workplaceBuildingId:
          selectedWorkplace.id,
        workState:
          workplaceChanged
            ? "HOME"
            : citizen.workState,
      }
    },
  )
}

// Sprint 02.1 — montagem do documento de uma cidade NOVA, extraída sem mudança
// de getOrCreateCityInTransaction para que o DebugTools crie cenários
// experimentais em branco com exatamente o mesmo estado inicial do jogo.
export function buildNewCityDoc(input: {
  id: string
  ownerId: string
  name: string
  seed: number
  economicModel: CityPolicy["economicModel"]
  ideology: CityPolicy["ideology"]
  now: number
}): CityDoc {
  const now = input.now
  const nowIso = new Date(now).toISOString()
  return {
      id: input.id,
      ownerId: input.ownerId,
      name: input.name.trim(),
      seed: input.seed,
      createdAt: nowIso,
      updatedAt: nowIso,
      money:
        STARTING_MONEY,
      lastTickAt: now,
      clockStartedAt: now,
      gameTime:
        createGameTime(),
      timeStage: 0,
      policy: {
        ...DEFAULT_POLICY,
        economicModel: input.economicModel,
        ideology: input.ideology,
  services: { ...DEFAULT_POLICY.services },
  utilityFunding: { ...DEFAULT_POLICY.utilityFunding },
  classTaxRates: { ...DEFAULT_POLICY.classTaxRates },
        selectiveTaxes: { ...DEFAULT_POLICY.selectiveTaxes },
        prices: {
          jobs: DEFAULT_POLICY.prices.jobs.map((job) => ({ ...job })),
          salary: { ...DEFAULT_POLICY.prices.salary },
          rent: { ...DEFAULT_POLICY.prices.rent },
          consumption: { ...DEFAULT_POLICY.prices.consumption },
        },
      },
      regions: [],
      buildings:
        starterBuildings(input.seed),
      citizens: [],
    }
}

// Sprint 02.1 — efeito da mudança de uma família para a residência `idx`,
// extraído sem mudança da ação OCCUPY (que continua validando acesso viário e
// redes ANTES de chamar). O DebugTools usa a mesma função para população
// sintética, com integridade referencial garantida pelo próprio motor.
export function settleHousehold(doc: CityDoc, idx: number, random: () => number = Math.random): Citizen[] {
  const building = doc.buildings[idx]
  doc.buildings[idx] = {
    ...building,
    occupied: true,
  }
  const household = createHousehold(getBuilding(building.type).population, building.id, random)
  doc.citizens = [...doc.citizens, ...household]
  doc.citizens = assignCitizensToWorkplaces(doc.citizens, doc.buildings)
  doc.citizens = updateCitizenWorkStates(doc.citizens, doc.timeStage, createCommuteRoutes(doc.buildings))
  return household
}

/** Sprint 02.1 — serialização pública do estado (mesma de todas as rotas). */
export function cityDocToState(doc: CityDoc, now: number, options: EngineOptions = {}): CityState {
  return docToState(doc, now, options)
}

export class CityNotCreatedError extends Error {
  constructor() {
    super("CITY_NOT_CREATED")
    this.name = "CityNotCreatedError"
  }
}

// ---------------------------------------------------------------------------
// KD-05 (Sprint 00.1): toda leitura/escrita de cities/{uid} (e users/{uid} na
// criação) acontece dentro de UMA transação do Firestore por requisição.
//  - Leituras primeiro (tx.get); as escritas são acumuladas aqui e aplicadas
//    em um único tx.update no commit → dinheiro, construções, cidadãos e
//    ticks mudam juntos ou não mudam.
//  - Cada chamada a `update` guarda um CLONE dos valores naquele instante
//    (mesma semântica das antigas chamadas sequenciais a cityRef.update).
//  - Se outra requisição alterar o documento antes do commit, o SDK reexecuta
//    a função inteira a partir do estado novo: nada é cobrado/criado duas
//    vezes porque nenhum efeito sai da função antes do commit.
// ---------------------------------------------------------------------------
type CityDocWrite = Partial<Record<keyof CityDoc, unknown>>

export interface PendingCityWrites {
  update(data: CityDocWrite): void
  flush(tx: Transaction, ref: DocumentReference): void
}

function createPendingCityWrites(): PendingCityWrites {
  const pending: UpdateData<DocumentData> = {}
  return {
    update(data) {
      Object.assign(pending, structuredClone(data))
    },
    flush(tx, ref) {
      if (Object.keys(pending).length > 0) tx.update(ref, pending)
    },
  }
}

function cityRefFor(db: Firestore, uid: string) {
  return db.collection("cities").doc(uid)
}

// Sprint 02.1 — LEITURA (somente) da cidade do próprio usuário para o DebugTools
// criar um cenário experimental a partir dela. Nenhuma escrita: a transação do
// DebugTools grava apenas em debugSandboxes/*. Devolve uma cópia profunda.
export async function readOwnCityDocForClone(tx: Transaction, uid: string): Promise<CityDoc | null> {
  const snap = await tx.get(cityRefFor(adminDb(), uid))
  if (!snap.exists) return null
  return structuredClone(snap.data() as CityDoc)
}

// Limites de estado das vias pelo desgaste (fórmula preservada; extraída na
// Sprint 02.1 para o DebugTools usar a MESMA regra ao editar desgaste).
export function roadStatusForWear(wear: number): "REGULAR" | "IRREGULAR" | "CLOSED" {
  return wear >= 85 ? "CLOSED" : wear >= 55 ? "IRREGULAR" : "REGULAR"
}

export interface CityCreationOptions {
  name: string
  economicModel: CityPolicy["economicModel"]
  ideology: CityPolicy["ideology"]
}

// Loads the caller's city. Creation is explicit so the mayor chooses the city
// name and governing ideology before the world is persisted.
export async function getOrCreateCity(
  user: DecodedIdToken,
  creation?: CityCreationOptions,
): Promise<{
  city: City
  state: CityState
}> {
  const db = adminDb()
  const cityRef = cityRefFor(db, user.uid)
  return db.runTransaction(async (tx) => {
    const writes = createPendingCityWrites()
    const result = await getOrCreateCityInTransaction(tx, db, cityRef, writes, user, creation)
    writes.flush(tx, cityRef)
    return result
  })
}

async function getOrCreateCityInTransaction(
  tx: Transaction,
  db: Firestore,
  cityRef: DocumentReference,
  writes: PendingCityWrites,
  user: DecodedIdToken,
  creation?: CityCreationOptions,
): Promise<{
  city: City
  state: CityState
}> {
  const snap =
    await tx.get(cityRef)

  // Instante lido a cada tentativa da transação (uma reexecução usa o relógio novo).
  const now =
    Date.now()

  if (!snap.exists) {
    if (!creation) throw new CityNotCreatedError()

    const seed =
      seedFromUid(
        user.uid,
      )

    const nowIso =
      new Date(
        now,
      ).toISOString()

    const displayName =
      (user.name as
        | string
        | undefined) ??
      user.email
        ?.split("@")[0] ??
      "Prefeito"

    const doc: CityDoc = buildNewCityDoc({
      id: user.uid,
      ownerId: user.uid,
      name: creation.name,
      seed,
      economicModel: creation.economicModel,
      ideology: creation.ideology,
      now,
    })

    // KD-20: o perfil pode já existir (renomeação única, expiração da conta
    // anônima). A criação da cidade só acrescenta campos, com merge, e nunca
    // substitui o nome escolhido nem a marca isRenamed.
    const userRef = db.collection("users").doc(user.uid)
    const profileSnap = await tx.get(userRef)
    const profile = (profileSnap.data() ?? {}) as { displayName?: unknown; createdAt?: unknown }
    const profileFields: Record<string, unknown> = {
      uid: user.uid,
      email:
        user.email ??
        null,
      photoURL:
        user.picture ??
        null,
      cityId: user.uid,
      createdAt: typeof profile.createdAt === "string" ? profile.createdAt : nowIso,
    }
    if (typeof profile.displayName !== "string" || !profile.displayName.trim()) {
      profileFields.displayName = displayName
    }

    tx.set(userRef, profileFields, { merge: true })
    tx.set(cityRef, doc)

    return {
      city:
        docToCity(doc),
      state:
        docToState(doc),
    }
  }

  const doc =
    snap.data() as CityDoc

  reconcileCityDoc(doc, now, writes)

  return {
    city:
      docToCity(doc),
    state:
      docToState(doc),
  }
}

// ---------------------------------------------------------------------------
// Sprint 02.1 — reconciliação de uma cidade JÁ CARREGADA, extraída sem mudança
// de comportamento de getOrCreateCityInTransaction. `now` é injetável para que
// os cenários experimentais do DebugTools usem o MESMO motor com o seu relógio
// virtual. `options` só é informado pelo DebugTools; vazio = Sprint 02 intacta.
// Nunca recebe documentos de `cities/` vindos do DebugTools (isolamento).
// ---------------------------------------------------------------------------
export function reconcileCityDoc(
  doc: CityDoc,
  now: number,
  writes: PendingCityWrites,
  options: EngineOptions = {},
): void {

  const rawBuildings = doc.buildings
  doc.buildings = normalizeBuildings(rawBuildings)
  if (!Array.isArray(rawBuildings)) {
    writes.update({ buildings: doc.buildings })
  }
  migrateStoredPolicy(doc, writes)

  if (
    !Array.isArray(
      doc.citizens,
    )
  ) {
    doc.citizens = []
  }

  if (
    typeof doc.clockStartedAt !==
    "number" ||
    !Number.isFinite(
      doc.clockStartedAt,
    )
  ) {
    doc.clockStartedAt =
      now

    writes.update({
      clockStartedAt:
        doc.clockStartedAt,
    })
  }

  if (
    !Number.isFinite(
      doc.timeStage,
    )
  ) {
    doc.timeStage =
      0
  }

  if (!doc.gameTime) {
    doc.gameTime =
      createGameTime()
  }

  const currentClock =
    createGameClock(
      doc.clockStartedAt,
      now,
    )

  const currentTimeStage =
    currentClock.stage ===
      "DAY"
      ? 1
      : 0

  const previousTimeStage =
    doc.timeStage

  const stageChanged =
    currentTimeStage !==
    previousTimeStage

  doc.timeStage =
    currentTimeStage

  if (stageChanged && options.processCitizens !== false) {
    doc.citizens =
      updateCitizenWorkStates(
        doc.citizens,
        doc.timeStage,
        createCommuteRoutes(doc.buildings),
      )

    doc.citizens =
      assignCitizensToWorkplaces(
        doc.citizens,
        doc.buildings,
      )
  }

  // KD-06 (Sprint 00.4, antecipado da 07; fórmula preservada): o desgaste usa a âncora
  // lastTickAt ANTES da reconciliação do orçamento.
  const elapsedDays = Math.max(0, (now - (doc.lastTickAt ?? now)) / (1000 * 60 * 60 * 24))

  const economyChanged = applyPendingBudget(doc, now, options)
  let roadsChanged = false
  // Sprint 02.1: `processWear: false` só vem de cenários do DebugTools (desgaste congelado).
  if (options.processWear !== false) doc.buildings = doc.buildings.map((building) => {
    if (building.type !== "ROAD" && building.type !== "BRIDGE") return building
    const current = building.maintenance ?? { status: building.closed ? "CLOSED" as const : "REGULAR" as const, wear: 0, degradationRate: 0.02, lastMaintainedAt: new Date(now).toISOString() }
    if (current.status === "CLOSED") return { ...building, closed: true, maintenance: current }
    const wear = Math.min(100, current.wear + elapsedDays * current.degradationRate * 100)
    const status = roadStatusForWear(wear)
    if (wear !== current.wear || status !== current.status || !building.maintenance) roadsChanged = true
    return { ...building, closed: status === "CLOSED", roadCondition: status, maintenance: { ...current, status, wear } }
  })

  const serviceIndices = deriveServiceIndices(
    doc.policy,
    doc.citizens.length,
  )
  // Custo de vida pela MESMA fonte do orçamento (computeCitizenFinances):
  // impostos efetivamente pagos — renda só para empregados, seletivos só sobre
  // consumo efetivo. Morador sem casa na cidade mantém o valor salvo.
  const finances = computeCitizenFinances({ buildings: doc.buildings, citizens: doc.citizens, regions: doc.regions ?? [], policy: doc.policy })
  doc.citizens = doc.citizens.map((citizen) => {
    const salary = doc.policy.prices.salary[citizen.citizenClass]
    const monthlyExpenses = finances.get(citizen.id)?.costOfLiving ?? citizen.monthlyExpenses
    const updatedCitizen = { ...citizen, salary, monthlyExpenses }
    return { ...updatedCitizen, opinion: calculateCitizenOpinion(updatedCitizen, doc.policy, serviceIndices) }
  })

  const shouldPersist =
    economyChanged ||
    stageChanged ||
    roadsChanged

  if (
    shouldPersist
  ) {
    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      money:
        doc.money,
      lastTickAt:
        doc.lastTickAt,
      timeStage:
        doc.timeStage,
      citizens:
        doc.citizens,
      buildings: doc.buildings,
      updatedAt:
        doc.updatedAt,
    })
  }

}

// Apply a player INTENTION authoritatively and return the new state.
// A ação deve ter passado por validateGameAction (lib/game/validation.ts).
export async function performAction(
  user: DecodedIdToken,
  action: GameAction,
): Promise<GameResponse> {
  const db = adminDb()
  const cityRef = cityRefFor(db, user.uid)
  return db.runTransaction(async (tx) => {
    const writes = createPendingCityWrites()
    const result = await performActionInTransaction(tx, cityRef, writes, action)
    writes.flush(tx, cityRef)
    return result
  })
}

async function performActionInTransaction(
  tx: Transaction,
  cityRef: DocumentReference,
  writes: PendingCityWrites,
  action: GameAction,
): Promise<GameResponse> {
  const fresh =
    await tx.get(cityRef)

  // KD-10: ação sem cidade criada → CityNotCreatedError (a rota responde 404),
  // sem nenhuma escrita (antes: getOrCreateCity lançava a mesma exceção e a
  // rota respondia 500).
  if (!fresh.exists) {
    throw new CityNotCreatedError()
  }

  return applyActionToCityDoc(fresh.data() as CityDoc, action, Date.now(), writes)
}

// ---------------------------------------------------------------------------
// Sprint 02.1 — aplicação de uma intenção a uma cidade JÁ CARREGADA, extraída
// sem mudança de regra de performActionInTransaction. `now` injetável e
// `options` (coeficientes/fluxos) existem para os cenários experimentais do
// DebugTools reutilizarem o motor real em vez de duplicá-lo.
// ---------------------------------------------------------------------------
export async function applyActionToCityDoc(
  doc: CityDoc,
  action: GameAction,
  now: number,
  writes: PendingCityWrites,
  options: EngineOptions = {},
): Promise<GameResponse> {
  const infrastructureBefore = commuteInfrastructureSignature(doc.buildings)
  const result = await applyActionRules(doc, action, now, writes, options)
  if (!result.success || options.processCitizens === false || !Array.isArray(doc.citizens) || !Array.isArray(doc.buildings)) return result
  // Prompt 18 — cidadãos sem rota: depois de cada ação aceita, ninguém fica
  // em trânsito sem caminho viário; se a infraestrutura mudou (rua construída,
  // reaberta, demolida…), quem não pôde viajar tenta de novo.
  const retry = commuteInfrastructureSignature(doc.buildings) !== infrastructureBefore
  const citizens = resolveCommuteStates(doc.citizens, doc.timeStage, createCommuteRoutes(doc.buildings), { retry })
  if (citizens === doc.citizens) return result
  doc.citizens = citizens
  writes.update({ citizens: doc.citizens })
  return { ...result, state: docToState(doc, now, options) }
}

/**
 * Prompt 18 — o mesmo ajuste para mudanças de infraestrutura feitas FORA de
 * uma ação do jogo (DebugTools: estado de rua forçado). Devolve true se algum
 * cidadão mudou.
 */
export function refreshCommuteStates(doc: CityDoc, options: { retry: boolean }): boolean {
  if (!Array.isArray(doc.citizens) || !Array.isArray(doc.buildings)) return false
  const citizens = resolveCommuteStates(doc.citizens, doc.timeStage, createCommuteRoutes(doc.buildings), options)
  if (citizens === doc.citizens) return false
  doc.citizens = citizens
  return true
}

async function applyActionRules(
  doc: CityDoc,
  action: GameAction,
  now: number,
  writes: PendingCityWrites,
  options: EngineOptions = {},
): Promise<GameResponse> {
  const rawBuildings = doc.buildings
  doc.buildings = normalizeBuildings(rawBuildings)
  if (!Array.isArray(rawBuildings)) {
    writes.update({ buildings: doc.buildings })
  }
  migrateStoredPolicy(doc, writes)

  if (
    !Array.isArray(
      doc.citizens,
    )
  ) {
    doc.citizens = []
  }

  if (
    typeof doc.clockStartedAt !==
    "number" ||
    !Number.isFinite(
      doc.clockStartedAt,
    )
  ) {
    doc.clockStartedAt =
      now
  }

  if (!doc.gameTime) {
    doc.gameTime =
      createGameTime()
  }

  const previousClock =
    createGameClock(
      doc.clockStartedAt,
      doc.lastTickAt ??
      now,
    )

  const currentClock =
    createGameClock(
      doc.clockStartedAt,
      now,
    )

  const currentTimeStage =
    currentClock.stage ===
      "DAY"
      ? 1
      : 0

  const stageChanged =
    currentTimeStage !==
    doc.timeStage

  const dayCompleted =
    currentClock.day >
    previousClock.day

  if (
    stageChanged
  ) {
    doc.timeStage =
      currentTimeStage

    doc.citizens =
      updateCitizenWorkStates(
        doc.citizens,
        doc.timeStage,
        createCommuteRoutes(doc.buildings),
      )

    doc.citizens =
      assignCitizensToWorkplaces(
        doc.citizens,
        doc.buildings,
      )
  }

  applyPendingBudget(doc, now, options)

  const reject = (
    message: string,
  ): GameResponse => ({
    success: false,
    state:
      docToState(doc, now, options),
    message,
  })

  const commitAction = async (message: string): Promise<GameResponse> => {
    doc.updatedAt = new Date(now).toISOString()
    writes.update({
      terrainOverrides: doc.terrainOverrides ?? {},
      buildings: doc.buildings,
      citizens: doc.citizens,
      timeStage: doc.timeStage,
      lastTickAt: doc.lastTickAt,
      money: doc.money,
      updatedAt: doc.updatedAt,
    })
    return { success: true, state: docToState(doc, now, options), message }
  }

  if (
    stageChanged ||
    dayCompleted
  ) {
    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      buildings:
        doc.buildings,
      citizens:
        doc.citizens,
      timeStage:
        doc.timeStage,
      lastTickAt:
        doc.lastTickAt,
      money:
        doc.money,
      updatedAt:
        doc.updatedAt,
    })
  }

  if (
    action.type ===
    "SYNC_TIME_STAGE"
  ) {
    return {
      success: true,
      state:
        docToState(doc, now, options),
      message: null,
    }
  }

  if (action.type === "SET_TERRAIN" || action.type === "SET_TERRAIN_BATCH") {
    const allowed = ["GRASS", "WATER", "ROCK", "FOREST", "SAND"] as const
    if (!allowed.includes(action.terrain)) return reject("Tipo de terreno inválido.")
    const selectedTiles = action.type === "SET_TERRAIN" ? [{ x: action.x, z: action.z }] : action.tiles
    if (!selectedTiles.length || selectedTiles.length > 900) return reject("Seleção de terreno inválida.")
    const terrain = terrainWithOverrides(doc.seed, doc.terrainOverrides)
    for (const tile of selectedTiles) {
      if (!terrain[tile.x]?.[tile.z]) return reject("Um dos tiles selecionados é inválido.")
      if (doc.buildings.some((building) => building.x === tile.x && building.z === tile.z)) return reject("Remova as construções antes de alterar o terreno.")
    }
    doc.terrainOverrides = { ...(doc.terrainOverrides ?? {}), ...Object.fromEntries(selectedTiles.map((tile) => [`${tile.x}:${tile.z}`, action.terrain])) }
    return commitAction(selectedTiles.length === 1 ? "Terreno alterado." : `${selectedTiles.length} tiles alterados.`)
  }

  if (
    action.type ===
    "BUILD"
  ) {
    const def =
      getBuilding(
        action.buildingType,
      )

    const terrain = terrainWithOverrides(doc.seed, doc.terrainOverrides)
    const tile = terrain[action.x]?.[action.z]
    const sharedRoadNetwork = action.buildingType === "ELECTRIC_GRID" || action.buildingType === "SEWER_NETWORK"
    const isBridge = action.buildingType === "BRIDGE"
    const occupiedBuilding = doc.buildings.find((building) => building.x === action.x && building.z === action.z && building.type !== "ELECTRIC_GRID" && building.type !== "SEWER_NETWORK")
    const roadAtTile = doc.buildings.some((building) => building.x === action.x && building.z === action.z && (building.type === "ROAD" || building.type === "BRIDGE"))
    const canShareRoad = sharedRoadNetwork && roadAtTile
    const sameNetworkExists = sharedRoadNetwork && doc.buildings.some((building) => building.x === action.x && building.z === action.z && building.type === action.buildingType)
    const bridgeHasRoadConnection = doc.buildings.some((building) =>
      (building.type === "ROAD" || building.type === "BRIDGE") &&
      Math.abs(building.x - action.x) + Math.abs(building.z - action.z) === 1,
    )
    const bridgeTouchesWater = [
      [action.x, action.z - 1], [action.x + 1, action.z], [action.x, action.z + 1], [action.x - 1, action.z],
    ].some(([neighborX, neighborZ]) => terrain[neighborX]?.[neighborZ]?.terrain === "WATER")

    if (!tile || (isBridge ? (tile.terrain !== "WATER" && !bridgeTouchesWater) || !bridgeHasRoadConnection : tile.terrain === "WATER" || tile.terrain === "ROCK") || (isBridge && occupiedBuilding) || (sharedRoadNetwork && !roadAtTile) || (occupiedBuilding && !canShareRoad) || sameNetworkExists) {
      return reject("Não é possível construir aqui.")
    }

    // Sprint 01: o caixa pode ficar negativo; enquanto estiver, nada é
    // construído (nem de custo zero).
    if (doc.money < 0) {
      return reject(
        "Caixa negativo: construções bloqueadas até o saldo voltar ao positivo.",
      )
    }

    if (
      doc.money <
      def.cost
    ) {
      return reject(
        "Dinheiro insuficiente.",
      )
    }

    doc.buildings = [
      ...doc.buildings,
      {
        id: makeId(),
        type:
          action.buildingType,
        x: action.x,
        z: action.z,
        rotation:
          action.rotation,
        level: 1,
        occupied: false,
        closed: false,
        ...((action.buildingType === "ROAD" || action.buildingType === "BRIDGE") ? { maintenance: { status: "REGULAR" as const, wear: 0, degradationRate: 0.02, lastMaintainedAt: new Date(now).toISOString() } } : {}),
      },
    ]

    doc.citizens =
      assignCitizensToWorkplaces(
        doc.citizens,
        doc.buildings,
      )

    doc.money = toCents(doc.money - def.cost)

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      buildings:
        doc.buildings,
      citizens:
        doc.citizens,
      money:
        doc.money,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        `${def.name} construída.`,
    }
  }

  if (action.type === "MOVE") {
    const idx =
      doc.buildings.findIndex(
        (b) =>
          b.x === action.x &&
          b.z === action.z,
      )

    if (idx === -1) {
      return reject(
        "Nenhuma construç����o encontrada aqui.",
      )
    }

    const building =
      doc.buildings[idx]

    if (
      building.type === "ROAD" || building.type === "BRIDGE"
    ) {
      return reject(
        "Estradas não podem ser movidas por este modo.",
      )
    }

    const terrain =
      applyOccupancy(
        terrainWithOverrides(doc.seed, doc.terrainOverrides),
        doc.buildings,
      )

    const targetTile =
      terrain[action.toX]?.[
        action.toZ
      ]

    if (!targetTile) {
      return reject(
        "Não é possível mover a construção para esse local.",
      )
    }

    const occupiedByOther =
      doc.buildings.some(
        (b, buildingIndex) =>
          buildingIndex !== idx &&
          b.x === action.toX &&
          b.z === action.toZ,
      )

    if (occupiedByOther) {
      return reject(
        "Esse terreno já está ocupado.",
      )
    }

    const normalizedRotation =
      ((action.rotation % 4) + 4) %
      4

    doc.buildings[idx] = {
      ...building,
      x: action.toX,
      z: action.toZ,
      rotation:
        normalizedRotation,
    }

    doc.updatedAt =
      new Date(now).toISOString()

    writes.update({
      buildings: doc.buildings,
      citizens: doc.citizens,
      money: doc.money,
      lastTickAt: doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        "Construção movida.",
    }
  }

  if (
    action.type ===
    "DEMOLISH"
  ) {
    const idx = doc.buildings.findIndex((b) =>
      b.x === action.x &&
      b.z === action.z &&
      (action.buildingType ? b.type === action.buildingType : b.type !== "ELECTRIC_GRID" && b.type !== "SEWER_NETWORK"),
    )

    if (idx === -1) {
      return reject(
        "Nada para demolir aqui.",
      )
    }

    const removed = doc.buildings[idx]
    const removedTypes = new Set([removed.type])
    doc.buildings.splice(idx, 1)

    if (removed.type === "ROAD" || removed.type === "BRIDGE") {
      const utilityBuildings = doc.buildings.filter(
        (building) => building.x === action.x && building.z === action.z && (building.type === "ELECTRIC_GRID" || building.type === "SEWER_NETWORK"),
      )
      for (const utility of utilityBuildings) removedTypes.add(utility.type)
      doc.buildings = doc.buildings.filter(
        (building) => !(building.x === action.x && building.z === action.z && (building.type === "ELECTRIC_GRID" || building.type === "SEWER_NETWORK")),
      )
    }

    doc.money = toCents(doc.money + Array.from(removedTypes).reduce(
      (refund, buildingType) => refund + Math.floor(getBuilding(buildingType).cost * 0.25),
      0,
    ))

    doc.citizens =
      assignCitizensToWorkplaces(
        doc.citizens,
        doc.buildings,
      )

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      buildings:
        doc.buildings,
      citizens:
        doc.citizens,
      money:
        doc.money,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        "Construção demolida.",
    }
  }

  if (
    action.type ===
    "ROTATE"
  ) {
    const idx =
      doc.buildings.findIndex(
        (b) =>
          b.x === action.x &&
          b.z === action.z,
      )

    if (idx === -1) {
      return reject(
        "Nenhuma construção encontrada aqui.",
      )
    }

    const normalizedRotation =
      ((action.rotation % 4) +
        4) %
      4

    doc.buildings[idx] = {
      ...doc.buildings[idx],
      rotation:
        normalizedRotation,
    }

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      buildings:
        doc.buildings,
      money:
        doc.money,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        "Construção rotacionada.",
    }
  }

  if (action.type === "DEMARCATE_REGION") {
    const region = action.region
    if (!region || !region.id || !region.name.trim() || !Array.isArray(region.tiles) || region.tiles.length === 0) {
      return reject("A região precisa de nome e pelo menos um tile.")
    }
    const safeRegion = { ...region, name: region.name.trim().slice(0, 40), tiles: region.tiles.slice(0, 400), createdAt: region.createdAt || new Date(now).toISOString() }
    doc.regions = [...(doc.regions ?? []).filter((item) => item.id !== safeRegion.id), safeRegion]
    doc.updatedAt = new Date(now).toISOString()
    writes.update({ regions: doc.regions, updatedAt: doc.updatedAt })
    return { success: true, state: docToState(doc, now, options), message: `Região ${safeRegion.name} salva.` }
  }

  if (action.type === "DELETE_REGION") {
    const region = (doc.regions ?? []).find((item) => item.id === action.regionId)
    if (!region) return reject("Região não encontrada.")
    doc.regions = (doc.regions ?? []).filter((item) => item.id !== action.regionId)
    doc.updatedAt = new Date(now).toISOString()
    writes.update({ regions: doc.regions, updatedAt: doc.updatedAt })
    return { success: true, state: docToState(doc, now, options), message: `Região ${region.name} excluída.` }
  }

  if (
  action.type ===
  "SET_POLICY"
  ) {
    const requestedPolicy = sanitizePolicy(action.policy)
    const currentState = deriveState(doc.buildings, doc.money, requestedPolicy, doc.clockStartedAt, now)
    doc.policy = {
      ...requestedPolicy,
      utilityFunding: {
        energy: currentState.energy <= 0 ? 2 : requestedPolicy.utilityFunding.energy,
        sewage: currentState.water <= 0 ? 2 : requestedPolicy.utilityFunding.sewage,
      },
      services: {
        ...requestedPolicy.services,
        sewage: currentState.water <= 0 ? 2 : requestedPolicy.services.sewage,
      },
    }

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      policy:
        doc.policy,
      money:
        doc.money,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        "Política municipal atualizada.",
    }
  }

  if (action.type === "RENAME_CITY") {
    const name = action.name.trim().slice(0, 40)
    if (!name) {
      return { success: false, state: docToState(doc, now, options), message: "O nome da cidade não pode ficar vazio." }
    }
    doc.updatedAt = new Date(now).toISOString()
    writes.update({ name, updatedAt: doc.updatedAt })
    return { success: true, state: docToState(doc, now, options), message: "Nome da cidade atualizado." }
  }

  if (
    action.type ===
    "OCCUPY"
  ) {
    const idx =
      doc.buildings.findIndex(
        (b) =>
          b.x === action.x &&
          b.z === action.z,
      )

    if (idx === -1) {
      return reject(
        "Nenhuma construção encontrada aqui.",
      )
    }

    const building =
      doc.buildings[idx]

    const def =
      getBuilding(
        building.type,
      )

    if (
      def.category !==
      "RESIDENTIAL"
    ) {
      return reject(
        "Esta construção não é residencial.",
      )
    }

    if (
      building.occupied
    ) {
      return reject(
        "Esta casa já está ocupada.",
      )
    }

    if (
      building.closed
    ) {
      return reject(
        "Esta residência está fechada.",
      )
    }

    if (
      !isHouseReachable(
        action.x,
        action.z,
        doc.buildings,
      )
    ) {
      return reject(
        "Esta casa não está conectada à rede viária da cidade.",
      )
    }

    if (!hasBuildingUtility(doc.buildings, building, "ELECTRIC_GRID") || !hasBuildingUtility(doc.buildings, building, "SEWER_NETWORK")) {
      return reject(
        "Esta residência precisa de energia e água por uma rede ativa.",
      )
    }

    settleHousehold(doc, idx, options.random)

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      buildings:
        doc.buildings,
      citizens:
        doc.citizens,
      money:
        doc.money,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        `Uma família se mudou para ${def.name.toLowerCase()}.`,
    }
  }

  if (
    action.type ===
    "ARRIVE_WORK"
  ) {
    const citizen =
      doc.citizens.find(
        (c) =>
          c.id ===
          action.citizenId,
      )

    if (!citizen) {
      return reject(
        "Cidadão não encontrado.",
      )
    }

    if (
      citizen.lifeStage !==
      "ADULT" ||
      !citizen.employed ||
      !citizen.workplaceBuildingId
    ) {
      return reject(
        "Este cidadão não possui um emprego válido.",
      )
    }

    if (
      citizen.workState !==
      "TO_WORK"
    ) {
      return reject(
        "Este cidadão não está indo para o trabalho.",
      )
    }

    const workplace =
      doc.buildings.find(
        (b) =>
          b.id ===
          citizen.workplaceBuildingId,
      )

    if (!workplace) {
      return reject(
        "Local de trabalho não encontrado.",
      )
    }

    if (
      workplace.closed
    ) {
      return reject(
        "O local de trabalho está fechado.",
      )
    }

    doc.citizens =
      doc.citizens.map(
        (c) =>
          c.id ===
            citizen.id
            ? {
              ...c,
              workState:
                "WORK",
            }
            : c,
      )

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      citizens:
        doc.citizens,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        "Cidadão chegou ao trabalho.",
    }
  }

  if (
    action.type ===
    "ARRIVE_HOME"
  ) {
    const citizen =
      doc.citizens.find(
        (c) =>
          c.id ===
          action.citizenId,
      )

    if (!citizen) {
      return reject(
        "Cidadão não encontrado.",
      )
    }

    if (
      citizen.lifeStage !==
      "ADULT" ||
      !citizen.employed ||
      !citizen.workplaceBuildingId
    ) {
      return reject(
        "Este cidadão não possui um emprego válido.",
      )
    }

    if (
      citizen.workState !==
      "TO_HOME"
    ) {
      return reject(
        "Este cidadão não está retornando para casa.",
      )
    }

    const home =
      doc.buildings.find(
        (b) =>
          b.id ===
          citizen.homeBuildingId,
      )

    if (!home) {
      return reject(
        "Residência do cidadão não encontrada.",
      )
    }

    doc.citizens =
      doc.citizens.map(
        (c) =>
          c.id ===
            citizen.id
            ? {
              ...c,
              workState:
                "HOME",
            }
            : c,
      )

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      citizens:
        doc.citizens,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        "Cidadão chegou em casa.",
    }
  }

  if (
    action.type ===
    "VACATE"
  ) {
    const idx =
      doc.buildings.findIndex(
        (b) =>
          b.x === action.x &&
          b.z === action.z,
      )

    if (idx === -1) {
      return reject(
        "Nenhuma construção encontrada aqui.",
      )
    }

    const building =
      doc.buildings[idx]

    const def =
      getBuilding(
        building.type,
      )

    if (
      def.category !==
      "RESIDENTIAL" &&
      def.category !==
      "COMMERCIAL" &&
      def.category !==
      "INDUSTRIAL"
    ) {
      return reject(
        "Esta construção não possui ocupação.",
      )
    }

    if (
      !building.occupied
    ) {
      return reject(
        "Esta construção já está desocupada.",
      )
    }

    if (
      building.closed
    ) {
      return reject(
        "Esta construção está fechada.",
      )
    }

    doc.buildings[idx] = {
      ...building,
      occupied: false,
    }

    doc.citizens =
      doc.citizens.filter(
        (citizen) =>
          citizen.homeBuildingId !==
          building.id,
      )

    doc.citizens =
      assignCitizensToWorkplaces(
        doc.citizens,
        doc.buildings,
      )

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      buildings:
        doc.buildings,
      citizens:
        doc.citizens,
      money:
        doc.money,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        def.category ===
          "RESIDENTIAL"
          ? "Os moradores deixaram a residência."
          : "Os trabalhadores deixaram a construção.",
    }
  }

  if (
    action.type ===
    "CLOSE"
  ) {
    const idx =
      doc.buildings.findIndex(
        (b) =>
          b.x === action.x &&
          b.z === action.z,
      )

    if (idx === -1) {
      return reject(
        "Nenhuma construção encontrada aqui.",
      )
    }

    const building =
      doc.buildings[idx]

    if (
      building.closed
    ) {
      return reject(
        "Esta construção já está fechada.",
      )
    }

    doc.buildings[idx] = {
      ...building,
      closed: true,
    }

    doc.citizens =
      assignCitizensToWorkplaces(
        doc.citizens,
        doc.buildings,
      )

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      buildings:
        doc.buildings,
      citizens:
        doc.citizens,
      money:
        doc.money,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        "Construção fechada.",
    }
  }

  if (
    action.type ===
    "OPEN"
  ) {
    const idx =
      doc.buildings.findIndex(
        (b) =>
          b.x === action.x &&
          b.z === action.z,
      )

    if (idx === -1) {
      return reject(
        "Nenhuma construção encontrada aqui.",
      )
    }

    const building =
      doc.buildings[idx]

    if (
      !building.closed
    ) {
      return reject(
        "Esta construção já está aberta.",
      )
    }

    doc.buildings[idx] = {
      ...building,
      closed: false,
    }

    doc.citizens =
      assignCitizensToWorkplaces(
        doc.citizens,
        doc.buildings,
      )

    doc.updatedAt =
      new Date(
        now,
      ).toISOString()

    writes.update({
      buildings:
        doc.buildings,
      citizens:
        doc.citizens,
      money:
        doc.money,
      lastTickAt:
        doc.lastTickAt,
      updatedAt:
        doc.updatedAt,
    })

    return {
      success: true,
      state:
        docToState(doc, now, options),
      message:
        "Construção reaberta.",
    }
  }

  return reject(
    "Ação desconhecida.",
  )
}
