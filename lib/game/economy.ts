import type {
  Budget,
  BudgetExpenses,
  BudgetRevenue,
  Building,
  CityPolicy,
  CityRegion,
  CityState,
  Citizen,
  CitizenClass,
  EconomyPrices,
  FundingLevel,
  PublicService,
  ResourceState,
  SelectiveTax,
  ServiceIndices,
} from "@/types/city"
import {
  createGameClock,
} from "@/lib/game/clock"
import { getBuilding } from "./buildings"
import { createUtilityConnectivity, type UtilityConnectivity } from "./utilityNetwork"
import {
  FUEL_BUILDINGS,
  MARKET_BUILDINGS,
  SERVICE_INFRASTRUCTURE,
  TICK_MS,
  TICKS_PER_GAME_DAY,
  clampTaxRate,
  resolveBudgetCoefficients,
  type BudgetCoefficients,
  type BudgetFlow,
  type TaxKind,
} from "./balance"

// Preços editáveis pelo prefeito: valores POR DIA DE JOGO (Sprint 01).
// IMPORTANT: economy math here is the SAME code the backend runs. The server
// imports these helpers so the authoritative economy and the optimistic
// client previews never drift apart. The server's result always wins.

export const DEFAULT_PRICES: EconomyPrices = {
  jobs: [
    { title: "Atendente de comércio", sector: "COMMERCE", salary: 14, class: "LOW" },
    { title: "Operário industrial", sector: "INDUSTRY", salary: 22, class: "LOW" },
    { title: "Professor", sector: "PUBLIC", salary: 32, class: "MIDDLE" },
    { title: "Técnico de serviços", sector: "SERVICES", salary: 38, class: "MIDDLE" },
    { title: "Engenheiro de tecnologia", sector: "TECHNOLOGY", salary: 72, class: "HIGH" },
    { title: "Gestor logístico", sector: "LOGISTICS", salary: 58, class: "HIGH" },
  ],
  salary: { LOW: 12, MIDDLE: 28, HIGH: 65 },
  rent: { LOW: 5, MIDDLE: 12, HIGH: 28 },
  consumption: { market: 8, water: 2, energy: 3, fuel: 4, transit: 3 },
}

export const DEFAULT_POLICY: CityPolicy = {
  taxRate: 8,
  economicModel: "SOCIAL_MARKET",
  ideology: "SOCIAL_DEMOCRACY",
  classTaxRates: { LOW: 3, MIDDLE: 8, HIGH: 14 },
  selectiveTaxes: { consumption: 4, energy: 3, water: 2, fuel: 5 },
  services: { education: 1, health: 1, security: 1, prevention: 1, waste: 1, transit: 1, roads: 1, sewage: 1 },
  utilityFunding: { energy: 2, sewage: 2 },
  prices: DEFAULT_PRICES,
}

export const PUBLIC_SERVICES: PublicService[] = ["education", "health", "security", "prevention", "waste", "transit", "roads", "sewage"]

export const SERVICE_LABELS: Record<PublicService, string> = {
  education: "Educação",
  health: "Saúde",
  security: "Segurança",
  prevention: "Prevenção",
  waste: "Coleta de lixo",
  transit: "Transporte",
  roads: "Estradas",
  sewage: "Tratamento de esgoto",
}

// How many citizens one funding "level" can serve for each service.
const SERVICE_CAPACITY_PER_LEVEL: Record<PublicService, number> = {
  education: 45,
  health: 40,
  security: 55,
  prevention: 70,
  waste: 60,
  transit: 50,
  roads: 70,
  sewage: 55,
}

export { TICK_MS, TICKS_PER_GAME_DAY }

// Uma casa (RESIDENTIAL) só soma população e consome energia/água quando
// ocupada — ou seja, quando um NPC já dirigiu até ela pela rede viária (ver
// lib/game/traffic.ts). Prédios não-residenciais (loja, fábrica, parque
// etc.) sempre contam integralmente, não têm esse conceito de ocupação.
function isActiveResident(b: Building, def: ReturnType<typeof getBuilding>): boolean {
  if (def.category !== "RESIDENTIAL") return true
  return b.occupied === true
}

// Sprint 01: com saldo negativo permitido, nenhuma compra é possível enquanto
// o caixa não voltar a cobrir o custo (custo zero inclusive: caixa < 0).
export function affordable(state: ResourceState, cost: number): boolean {
  return state.money >= 0 && state.money >= cost
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n))
}

/** Arredonda para centavos (a economia lança valores em centavos). */
export function toCents(n: number): number {
  return Math.round(n * 100) / 100 || 0
}

// Quality index (0-100) of a single service, from its funding vs. the city's
// demand (population). No population means an empty city, so any funding keeps
// the index healthy.
function serviceIndex(service: PublicService, level: number, population: number): number {
  const fundingCoverage = [0, 30, 50, 100][level] ?? 0
  if (population <= 0) return fundingCoverage
  const capacityCoverage = (level * SERVICE_CAPACITY_PER_LEVEL[service] / population) * 100
  return clamp(Math.round(Math.min(fundingCoverage, capacityCoverage)))
}

export function calculateCitizenOpinion(citizen: Citizen, policy: CityPolicy, services: ServiceIndices, neighborhoodBonus = 0): Citizen["opinion"] {
  const classTax = policy.classTaxRates[citizen.citizenClass]
  const selectiveTax = Object.values(policy.selectiveTaxes).reduce((sum, rate) => sum + rate, 0) / Object.values(policy.selectiveTaxes).length
  const taxScore = clamp(100 - classTax * 3.5 - selectiveTax * 1.5)
  const affordability = clamp(Math.round((citizen.salary - citizen.monthlyExpenses) / Math.max(1, citizen.salary) * 100))
  const serviceScore = Math.round((services.education + services.health + services.security + services.prevention) / 4)
  const government = clamp(Math.round(serviceScore * 0.45 + taxScore * 0.25 + affordability * 0.2 + neighborhoodBonus * 0.1))
  return { score: government, government, economy: affordability, services: serviceScore, taxes: taxScore, housing: clamp(affordability + neighborhoodBonus) }
}

export function deriveServiceIndices(policy: CityPolicy, population: number): ServiceIndices {
  return Object.fromEntries(
    PUBLIC_SERVICES.map((service) => [service, serviceIndex(service, policy.services[service], population)]),
  ) as ServiceIndices
}

// ---------------------------------------------------------------------------
// Balanço de energia e água (produção, consumo, importação e exportação).
// Mesmas regras de conectividade da baseline; calculado uma vez e usado pelo
// estado e pelo orçamento.
// ---------------------------------------------------------------------------
export interface UtilityBalance {
  electric: UtilityConnectivity
  sewer: UtilityConnectivity
  energyProduction: number
  energyConsumption: number
  waterProduction: number
  waterConsumption: number
  energyExport: number
  waterExport: number
  /** Déficit coberto pela borda: consumo ligado à borda acima da produção ligada à borda. */
  energyImport: number
  waterImport: number
}

export function computeUtilityBalance(buildings: Building[]): UtilityBalance {
  // Cada rede é calculada UMA vez por chamada (antes: um fluxo completo por
  // construção consultada, O(construções × rede)). Mesmas regras de
  // conectividade; equivalência em tests/unit/utility-equivalence.test.ts.
  const electric = createUtilityConnectivity(buildings, "ELECTRIC_GRID")
  const sewer = createUtilityConnectivity(buildings, "SEWER_NETWORK")
  const connectedTowers = buildings.filter((building) => building.type === "WATER_TOWER" && sewer.hasUtility(building))
  let energyProduction = 0
  let edgeEnergyProduction = 0
  let energyConsumption = 0
  let edgeEnergyConsumption = 0
  let waterProduction = 0
  let edgeWaterProduction = 0
  let waterConsumption = 0
  let edgeWaterConsumption = 0

  for (const b of buildings) {
    const def = getBuilding(b.type)
    if (def.energyConsumption > 0 && electric.hasUtility(b)) {
      energyConsumption += def.energyConsumption
      if (electric.hasUtilityToEdge(b)) edgeEnergyConsumption += def.energyConsumption
    }
    if (def.waterConsumption > 0 && sewer.hasUtility(b)) {
      waterConsumption += def.waterConsumption
      if (sewer.hasUtilityToEdge(b)) edgeWaterConsumption += def.waterConsumption
    }
    if (b.type === "POWER_PLANT" && electric.hasUtility(b)) {
      energyProduction += def.energyProduction
      if (electric.hasUtilityToEdge(b)) edgeEnergyProduction += def.energyProduction
    }
    if (b.type === "WATER_TOWER" && sewer.hasUtility(b)) {
      waterProduction += def.waterProduction
      if (sewer.hasUtilityToEdge(b)) edgeWaterProduction += def.waterProduction
    }
    if (b.type === "SEWAGE_TREATMENT_PLANT" && sewer.hasUtility(b) && connectedTowers.length > 0) {
      waterConsumption = Math.max(0, waterConsumption - def.waterConsumption)
      if (sewer.hasUtilityToEdge(b)) edgeWaterConsumption = Math.max(0, edgeWaterConsumption - def.waterConsumption)
    }
  }

  return {
    electric,
    sewer,
    energyProduction,
    energyConsumption,
    waterProduction,
    waterConsumption,
    // Só a produção ligada a uma rede que alcança a borda pode ser exportada.
    // O consumo total é descontado uma única vez, pois o saldo interno já o
    // considera independentemente de qual componente atende cada prédio.
    energyExport: Math.max(0, edgeEnergyProduction - energyConsumption),
    waterExport: Math.max(0, edgeWaterProduction - waterConsumption),
    // Só redes ligadas à borda conseguem comprar de fora. Redes isoladas com
    // déficit ficam sem atendimento (regra de conectividade inalterada).
    energyImport: Math.max(0, edgeEnergyConsumption - edgeEnergyProduction),
    waterImport: Math.max(0, edgeWaterConsumption - edgeWaterProduction),
  }
}

// ---------------------------------------------------------------------------
// Orçamento (Sprint 01). Fonte única: servidor (ticks e resposta) e previsão
// do Gabinete chamam esta função com os mesmos dados. Valores por dia de jogo.
// ---------------------------------------------------------------------------
export interface BudgetInput {
  buildings: Building[]
  citizens: Citizen[]
  regions: CityRegion[]
  policy: CityPolicy
  /** Balanço de utilidades já calculado (opcional; evita refazer as redes). */
  utility?: UtilityBalance
  /**
   * Sprint 02.1: substituições explícitas dos coeficientes (só cenários
   * experimentais do DebugTools). Ausente = coeficientes padrão de balance.ts.
   */
  coefficients?: Partial<BudgetCoefficients>
}

export interface CitizenTaxes {
  income: number
  consumption: number
  energy: number
  water: number
  fuel: number
  total: number
}

export interface CitizenFinance {
  /** Renda efetiva: salário da classe se empregado, senão 0. */
  income: number
  rent: number
  taxes: CitizenTaxes
  /** Custo de vida por dia: aluguel + mercado + água + energia + impostos pagos. */
  costOfLiving: number
}

const tileKey = (x: number, z: number) => `${x}:${z}`

/** Fator de aluguel da região (regra preexistente, movida de server.ts). */
export function regionRentFactor(region: CityRegion | undefined): number {
  if (region?.zone === "COMMERCIAL") return 1.18
  if (region?.zone === "INDUSTRIAL") return 0.82
  if (region?.citizenClass === "HIGH") return 1.35
  if (region?.citizenClass === "LOW") return 0.8
  return 1
}

interface EconomyContext {
  input: BudgetInput
  utility: UtilityBalance
  residents: Array<{ citizen: Citizen; home: Building; region: CityRegion | undefined; employed: boolean }>
  workersByBuilding: Map<string, number>
  marketAvailable: boolean
  fuelAvailable: boolean
}

function createEconomyContext(input: BudgetInput): EconomyContext {
  const utility = input.utility ?? computeUtilityBalance(input.buildings)
  const buildingById = new Map(input.buildings.map((b) => [b.id, b]))
  // Primeira região que contém o tile vence (mesma regra de `find` da baseline).
  const regionByTile = new Map<string, CityRegion>()
  for (const region of input.regions ?? []) {
    for (const tile of region.tiles ?? []) {
      const k = tileKey(tile.x, tile.z)
      if (!regionByTile.has(k)) regionByTile.set(k, region)
    }
  }
  const workersByBuilding = new Map<string, number>()
  const residents: EconomyContext["residents"] = []
  for (const citizen of input.citizens ?? []) {
    const home = buildingById.get(citizen.homeBuildingId)
    if (!home) continue // sem casa na cidade: não mora aqui, não consome nem paga
    const workplace = citizen.workplaceBuildingId ? buildingById.get(citizen.workplaceBuildingId) : undefined
    // Só adultos com local de trabalho existente e aberto têm renda. Crianças,
    // idosos e desempregados não são tributados (sem vaga fictícia).
    const employed = citizen.employed === true && citizen.lifeStage === "ADULT" && workplace !== undefined && !workplace.closed
    if (employed && workplace) workersByBuilding.set(workplace.id, (workersByBuilding.get(workplace.id) ?? 0) + 1)
    residents.push({ citizen, home, region: regionByTile.get(tileKey(home.x, home.z)), employed })
  }
  const staffed = (types: readonly string[]) =>
    input.buildings.some((b) => types.includes(b.type) && !b.closed && (workersByBuilding.get(b.id) ?? 0) > 0)
  return {
    input,
    utility,
    residents,
    workersByBuilding,
    marketAvailable: staffed(MARKET_BUILDINGS),
    fuelAvailable: staffed(FUEL_BUILDINGS),
  }
}

/** Alíquota de renda: a da região substitui a da classe (nunca as duas). */
export function incomeTaxRate(policy: CityPolicy, citizenClass: CitizenClass, region: CityRegion | undefined): number {
  return typeof region?.taxRate === "number" && Number.isFinite(region.taxRate) ? region.taxRate : policy.classTaxRates[citizenClass]
}

function residentFinance(ctx: EconomyContext, resident: EconomyContext["residents"][number]): CitizenFinance {
  const { policy } = ctx.input
  const { citizen, home, region, employed } = resident
  const prices = policy.prices
  const income = employed ? prices.salary[citizen.citizenClass] : 0
  const hasEnergy = ctx.utility.electric.hasUtility(home)
  const hasWater = ctx.utility.sewer.hasUtility(home)
  const rate = (tax: SelectiveTax) => policy.selectiveTaxes[tax] / 100
  const taxes = {
    income: income * (incomeTaxRate(policy, citizen.citizenClass, region) / 100),
    consumption: ctx.marketAvailable ? prices.consumption.market * rate("consumption") : 0,
    energy: hasEnergy ? prices.consumption.energy * rate("energy") : 0,
    water: hasWater ? prices.consumption.water * rate("water") : 0,
    fuel: employed && ctx.fuelAvailable ? prices.consumption.fuel * rate("fuel") : 0,
  }
  const total = taxes.income + taxes.consumption + taxes.energy + taxes.water + taxes.fuel
  const rent = Math.round(prices.rent[citizen.citizenClass] * regionRentFactor(region))
  return {
    income,
    rent,
    taxes: { ...taxes, total },
    costOfLiving: toCents(rent + prices.consumption.market + prices.consumption.water + prices.consumption.energy + total),
  }
}

/** Finanças de cada morador (renda, impostos pagos, custo de vida), por id. */
export function computeCitizenFinances(input: BudgetInput): Map<string, CitizenFinance> {
  const ctx = createEconomyContext(input)
  return new Map(ctx.residents.map((resident) => [resident.citizen.id, residentFinance(ctx, resident)]))
}

export function computeBudget(input: BudgetInput): Budget {
  const ctx = createEconomyContext(input)
  const { policy, buildings } = input
  const residents = ctx.residents.length
  const k = resolveBudgetCoefficients(input.coefficients)

  const revenueRaw = { incomeTax: 0, consumptionTax: 0, energyTax: 0, waterTax: 0, fuelTax: 0 }
  let workers = 0
  let taxedIncome = 0
  let marketConsumers = 0
  let fuelConsumers = 0
  let energyConsumers = 0
  let waterConsumers = 0
  for (const resident of ctx.residents) {
    const finance = residentFinance(ctx, resident)
    revenueRaw.incomeTax += finance.taxes.income
    revenueRaw.consumptionTax += finance.taxes.consumption
    revenueRaw.energyTax += finance.taxes.energy
    revenueRaw.waterTax += finance.taxes.water
    revenueRaw.fuelTax += finance.taxes.fuel
    if (resident.employed) {
      workers += 1
      taxedIncome += finance.income
      if (ctx.fuelAvailable) fuelConsumers += 1
    }
    if (ctx.marketAvailable) marketConsumers += 1
    if (ctx.utility.electric.hasUtility(resident.home)) energyConsumers += 1
    if (ctx.utility.sewer.hasUtility(resident.home)) waterConsumers += 1
  }

  const revenue: BudgetRevenue = {
    incomeTax: toCents(revenueRaw.incomeTax),
    consumptionTax: toCents(revenueRaw.consumptionTax),
    energyTax: toCents(revenueRaw.energyTax),
    waterTax: toCents(revenueRaw.waterTax),
    fuelTax: toCents(revenueRaw.fuelTax),
    energyExport: toCents(ctx.utility.energyExport * k.energyExportPrice),
    waterExport: toCents(ctx.utility.waterExport * k.waterExportPrice),
  }

  const services = {} as Record<PublicService, number>
  const servicesInOperation: PublicService[] = []
  let serviceAdmin = 0
  let serviceOperation = 0
  for (const service of PUBLIC_SERVICES) {
    const level = policy.services[service]
    const admin = level * k.serviceAdminCostPerLevel
    const infrastructure = SERVICE_INFRASTRUCTURE[service]
    const inOperation = buildings.some((b) => infrastructure.includes(b.type) && !b.closed)
    if (inOperation) servicesInOperation.push(service)
    const operation = inOperation ? level * k.serviceOperationCostPerResidentPerLevel * residents : 0
    services[service] = toCents(admin + operation)
    serviceAdmin += admin
    serviceOperation += operation
  }

  let upkeep = 0
  for (const b of buildings) {
    if (b.closed) continue
    const def = getBuilding(b.type)
    if (def.category === "SERVICES" || def.category === "INFRASTRUCTURE") upkeep += def.cost * k.municipalUpkeepRatePerDay
  }

  const expenses: BudgetExpenses = {
    services,
    serviceAdmin: toCents(serviceAdmin),
    serviceOperation: toCents(serviceOperation),
    upkeep: toCents(upkeep),
    energyImport: toCents(ctx.utility.energyImport * k.energyImportPrice),
    waterImport: toCents(ctx.utility.waterImport * k.waterImportPrice),
  }

  const taxRevenue = toCents(revenue.incomeTax + revenue.consumptionTax + revenue.energyTax + revenue.waterTax + revenue.fuelTax)
  const otherRevenue = toCents(revenue.energyExport + revenue.waterExport)
  const totalRevenue = toCents(taxRevenue + otherRevenue)
  const serviceExpenses = toCents(PUBLIC_SERVICES.reduce((sum, service) => sum + services[service], 0))
  const upkeepExpenses = expenses.upkeep
  const importExpenses = toCents(expenses.energyImport + expenses.waterImport)
  const totalExpenses = toCents(serviceExpenses + upkeepExpenses + importExpenses)
  const net = toCents(totalRevenue - totalExpenses)

  return {
    period: "GAME_DAY",
    ticksPerDay: TICKS_PER_GAME_DAY,
    taxRevenue,
    otherRevenue,
    totalRevenue,
    serviceExpenses,
    upkeepExpenses,
    importExpenses,
    totalExpenses,
    net,
    netPerTick: toCents(net / TICKS_PER_GAME_DAY),
    revenue,
    expenses,
    bases: {
      residents,
      workers,
      taxedIncome: toCents(taxedIncome),
      marketConsumers,
      fuelConsumers,
      energyConsumers,
      waterConsumers,
      servicesInOperation,
      energyImported: ctx.utility.energyImport,
      waterImported: ctx.utility.waterImport,
      energyExported: ctx.utility.energyExport,
      waterExported: ctx.utility.waterExport,
    },
  }
}

export interface StateContext {
  citizens?: Citizen[]
  regions?: CityRegion[]
  /** Sprint 02.1: ver BudgetInput.coefficients. */
  coefficients?: Partial<BudgetCoefficients>
}

// Recompute the full authoritative city state from the building list, the
// treasury and the mayor's policy. Os cidadãos e as regiões entram no
// orçamento (renda e consumo efetivos); sem eles, a cidade não tem receita.
export function deriveState(buildings: Building[], money: number, policy: CityPolicy, clockStartedAt: number, now: number = Date.now(), context: StateContext = {}): CityState {
  let population = 0
  let buildingHappiness = 0

  const utility = computeUtilityBalance(buildings)

  for (const b of buildings) {
    const def = getBuilding(b.type)
    if (isActiveResident(b, def)) population += def.population
    buildingHappiness += def.happiness
  }

  const citizens = context.citizens ?? []
  const regions = context.regions ?? []
  const services = deriveServiceIndices(policy, population)
  const budget = computeBudget({ buildings, citizens, regions, policy, utility, coefficients: context.coefficients })

  // Policy effects on civic mood: taxes hurt, well-funded services help.
  const avgServiceIndex =
    PUBLIC_SERVICES.reduce((sum, s) => sum + services[s], 0) / PUBLIC_SERVICES.length
  const taxPenalty = policy.taxRate * 0.8
  const serviceBonus = (avgServiceIndex - 50) * 0.4

  const happiness = clamp(Math.round(60 + buildingHappiness + serviceBonus - taxPenalty))

  const clock = createGameClock(
    clockStartedAt,
    now,
  )

  return {
    // Sprint 01: o caixa é guardado em centavos (lançamentos de saldo/48) e
    // exposto sem arredondar para inteiro — senão $99,92 apareceria como $100
    // (cliente "pode comprar", servidor recusa) e −$0,30 como $0.
    money: toCents(Number.isFinite(money) ? money : 0),
    population,
    happiness,
    energy: utility.energyProduction - utility.energyConsumption,
    water: utility.waterProduction - utility.waterConsumption,
    energyExport: utility.energyExport,
    waterExport: utility.waterExport,
    buildings,
    // Cidadãos e regiões vivem no documento; docToState (server.ts) os repassa.
    citizens,
    policy,
    regions,
    services,
    budget,
    timeStage: clock.stage,
    clock,
  }
}

// Avança o caixa pelos ticks inteiros vencidos desde `lastTickAt`. Cada tick
// lança `budget.netPerTick` (1/48 do saldo diário, em centavos), com o estado
// do momento da reconciliação. O resto parcial fica em `lastTickAt`.
// Sprint 01: sem piso — o caixa pode ficar negativo (decisão do proprietário);
// com caixa negativo, construções ficam bloqueadas (`affordable`).
export function applyBudgetTicks(
  money: number,
  input: BudgetInput,
  lastTickAt: number,
  now: number,
  flow?: BudgetFlow,
): { money: number; lastTickAt: number; ticks: number } {
  const elapsed = now - lastTickAt
  if (elapsed < TICK_MS) return { money, lastTickAt, ticks: 0 }
  const ticks = Math.floor(elapsed / TICK_MS)
  const budget = computeBudget(input)
  // Sprint 02.1: `flow` só é informado por cenários experimentais do
  // DebugTools (receitas ou despesas congeladas). Sem ele: Sprint 01 intacta.
  const netPerTick = !flow || (flow.revenue && flow.expenses)
    ? budget.netPerTick
    : toCents(((flow.revenue ? budget.totalRevenue : 0) - (flow.expenses ? budget.totalExpenses : 0)) / TICKS_PER_GAME_DAY)
  return { money: toCents(money + netPerTick * ticks), lastTickAt: lastTickAt + ticks * TICK_MS, ticks }
}

// ---------------------------------------------------------------------------
// Migração da política salva (KD-14). Retrocompatível e idempotente: só
// preenche campos ausentes ou inválidos com defaults explícitos; valores
// válidos (inclusive fora das faixas atuais da UI) são preservados.
// ---------------------------------------------------------------------------
const ECONOMIC_MODELS: CityPolicy["economicModel"][] = ["SANDBOX", "SOCIAL_MARKET", "FREE_MARKET", "PLANNED_ECONOMY", "WELFARE_STATE"]
const IDEOLOGIES: CityPolicy["ideology"][] = ["SOCIAL_DEMOCRACY", "LIBERALISM", "CONSERVATISM", "ECOLOGISM", "LIBERTARIANISM", "SOCIALISM", "NEOLIBERALISM", "WELFARE_STATE", "FISCAL_AUSTERITY", "DEVELOPMENTALISM", "ECO_SOCIALISM", "STATE_CAPITALISM", "PROGRESSIVISM", "TECHNOCRACY"]

export function migratePolicy(raw: unknown): { policy: CityPolicy; changed: boolean } {
  let changed = false
  const source = (typeof raw === "object" && raw !== null && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  if (source !== raw) changed = true
  const record = (value: unknown): Record<string, unknown> => {
    if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>
    changed = true
    return {}
  }
  const finite = (value: unknown, fallback: number): number => {
    if (typeof value === "number" && Number.isFinite(value)) return value
    changed = true
    return fallback
  }
  const numbers = <K extends string>(value: unknown, defaults: Record<K, number>): Record<K, number> => {
    const map = record(value)
    const out = {} as Record<K, number>
    for (const key of Object.keys(defaults) as K[]) out[key] = finite(map[key], defaults[key])
    return out
  }
  const level = (value: unknown, fallback: FundingLevel): FundingLevel => {
    if (value === 0 || value === 1 || value === 2 || value === 3) return value
    changed = true
    return fallback
  }

  const economicModel = ECONOMIC_MODELS.includes(source.economicModel as CityPolicy["economicModel"])
    ? (source.economicModel as CityPolicy["economicModel"])
    : ((changed = true), DEFAULT_POLICY.economicModel)
  const ideology = IDEOLOGIES.includes(source.ideology as CityPolicy["ideology"])
    ? (source.ideology as CityPolicy["ideology"])
    : ((changed = true), DEFAULT_POLICY.ideology)
  // Alíquotas fora de TAX_RATE_LIMITS (0–100%) são normalizadas com a mesma
  // função do servidor e da interface.
  const taxRates = <K extends string>(map: Record<K, number>, kind: TaxKind): Record<K, number> => {
    for (const key of Object.keys(map) as K[]) {
      const bounded = clampTaxRate(map[key], kind)
      if (bounded !== map[key]) {
        map[key] = bounded
        changed = true
      }
    }
    return map
  }
  const classTaxRates = taxRates(numbers(source.classTaxRates, DEFAULT_POLICY.classTaxRates), "income")
  const selectiveTaxes = taxRates(numbers(source.selectiveTaxes, DEFAULT_POLICY.selectiveTaxes), "selective")
  const rawServices = record(source.services)
  const services = {} as Record<PublicService, FundingLevel>
  for (const service of PUBLIC_SERVICES) services[service] = level(rawServices[service], DEFAULT_POLICY.services[service])
  const rawUtility = record(source.utilityFunding)
  const utilityFunding = {
    energy: level(rawUtility.energy, DEFAULT_POLICY.utilityFunding.energy),
    sewage: level(rawUtility.sewage, DEFAULT_POLICY.utilityFunding.sewage),
  }
  const rawPrices = record(source.prices)
  const jobs = Array.isArray(rawPrices.jobs)
    ? (rawPrices.jobs as EconomyPrices["jobs"])
    : ((changed = true), DEFAULT_PRICES.jobs.map((job) => ({ ...job })))
  const prices: EconomyPrices = {
    jobs,
    salary: numbers(rawPrices.salary, DEFAULT_PRICES.salary),
    rent: numbers(rawPrices.rent, DEFAULT_PRICES.rent),
    consumption: numbers(rawPrices.consumption, DEFAULT_PRICES.consumption),
  }
  const averageTax = Math.round([...Object.values(classTaxRates), ...Object.values(selectiveTaxes)].reduce((sum, value) => sum + value, 0) / 7)
  const taxRate = finite(source.taxRate, averageTax)

  return { policy: { taxRate, economicModel, ideology, classTaxRates, selectiveTaxes, services, utilityFunding, prices }, changed }
}
