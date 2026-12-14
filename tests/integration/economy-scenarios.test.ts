import { describe, expect, it } from "vitest"
import { getCity, postAction } from "../support/api"
import { freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { seedCity } from "../support/seed"
import { building, clonePolicy, policyWith, roadLine } from "../fixtures/cities"
import { DEFAULT_POLICY, PUBLIC_SERVICES, TICKS_PER_GAME_DAY } from "@/lib/game/economy"
import { getBuilding } from "@/lib/game/buildings"
import type { Budget, Building, CityPolicy, FundingLevel, PublicService } from "@/types/city"

// Matriz: Economia (ECO-S-xx) — cenários de balanceamento da Sprint 01 de
// ponta a ponta no servidor real (rota → server.ts → Firestore em memória).
// As famílias nascem pela ação OCCUPY (createHousehold, sorteio com seed fixa);
// cada cenário roda 20 seeds e compara com a fórmula ANTIGA (0.6.0.2), que é
// recalculada aqui só como referência do "antes".
// Tabela legível: ECONOMY_REPORT=1 pnpm exec vitest run --project integration tests/integration/economy-scenarios.test.ts

const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1)

// Rede ligada à borda oeste: estrada + rede elétrica + rede de água em z=10.
const network = () => [
  ...roadLine([0, 10], [16, 10]),
  ...Array.from({ length: 17 }, (_, x) => [building("ELECTRIC_GRID", x, 10), building("SEWER_NETWORK", x, 10)]).flat(),
]
const houses = (count: number) => Array.from({ length: count }, (_, index) => building("HOUSE", 1 + index, 11))
const withShop = () => [building("SHOP", 9, 11)]

const levels = (level: FundingLevel) => Object.fromEntries(PUBLIC_SERVICES.map((service) => [service, level])) as Record<PublicService, FundingLevel>
const allRates = (rate: number): CityPolicy =>
  policyWith({ taxRate: rate, classTaxRates: { LOW: rate, MIDDLE: rate, HIGH: rate }, selectiveTaxes: { consumption: rate, energy: rate, water: rate, fuel: rate } })

interface Scenario {
  id: string
  label: string
  buildings: () => Building[]
  policy?: CityPolicy
}

const SCENARIOS: Scenario[] = [
  { id: "empty", label: "Cidade vazia (rede + 2 casas vagas + loja)", buildings: () => [...network(), ...houses(2), ...withShop()] },
  { id: "initial", label: "Inicial: 2 casas ocupadas + loja, política padrão", buildings: () => [...network(), ...houses(2), ...withShop()] },
  { id: "initial50", label: "Inicial com todas as alíquotas a 50%", buildings: () => [...network(), ...houses(2), ...withShop()], policy: allRates(50) },
  { id: "initial100", label: "Inicial com todas as alíquotas a 100% (retificação: sem teto)", buildings: () => [...network(), ...houses(2), ...withShop()], policy: allRates(100) },
  { id: "initial0", label: "Inicial com todas as alíquotas a 0%", buildings: () => [...network(), ...houses(2), ...withShop()], policy: allRates(0) },
  { id: "town", label: "Vila: 6 casas + loja + mercado", buildings: () => [...network(), ...houses(6), ...withShop(), building("GROCERY_STORE", 10, 11)] },
  { id: "town-l3", label: "Vila com todos os serviços no nível 3", buildings: () => [...network(), ...houses(6), ...withShop(), building("GROCERY_STORE", 10, 11)], policy: policyWith({ services: levels(3) }) },
  { id: "town-hospital", label: "Vila + hospital", buildings: () => [...network(), ...houses(6), ...withShop(), building("GROCERY_STORE", 10, 11), building("HOSPITAL", 12, 9)] },
  { id: "town-utilities", label: "Vila + usina + caixa d'água (exporta)", buildings: () => [...network(), ...houses(6), ...withShop(), building("GROCERY_STORE", 10, 11), building("POWER_PLANT", 13, 9), building("WATER_TOWER", 14, 9)] },
]

// Fórmula antiga (0.6.0.2): por tick de 30 s, população/vagas × alíquota média;
// despesas integrais de todos os serviços, existindo prédio ou não.
function legacyNetPerTick(population: number, buildings: Building[], policy: CityPolicy) {
  const jobs = buildings.reduce((sum, item) => sum + getBuilding(item.type).jobs, 0)
  const revenue = Math.round((population * 9 + jobs * 5) * (policy.taxRate / 100))
  const expenses = PUBLIC_SERVICES.reduce((sum, service) => sum + Math.round(policy.services[service] * (40 + population * 1.2)), 0)
  return { revenue, expenses, net: revenue - expenses }
}

interface Run {
  budget: Budget
  population: number
  legacy: ReturnType<typeof legacyNetPerTick>
}

async function runScenario(scenario: Scenario, seed: number): Promise<Run> {
  freezeTime(T0)
  seedMathRandom(seed)
  const uid = `${scenario.id}-${seed}`
  const policy = scenario.policy ?? clonePolicy()
  const buildings = scenario.buildings()
  const { authorization } = seedCity(uid, { buildings, policy })
  if (scenario.id !== "empty") {
    for (const house of buildings.filter((item) => item.type === "HOUSE")) {
      const res = await postAction(authorization, { type: "OCCUPY", x: house.x, z: house.z })
      expect(res.body.success, `${uid} OCCUPY ${house.x},${house.z}: ${res.body.message}`).toBe(true)
    }
  }
  const { body } = await getCity(authorization)
  return { budget: body.state.budget, population: body.state.population, legacy: legacyNetPerTick(body.state.population, body.state.buildings, policy) }
}

const results = new Map<string, Run[]>()
async function runsOf(id: string) {
  const cached = results.get(id)
  if (cached) return cached
  const scenario = SCENARIOS.find((item) => item.id === id)!
  const runs: Run[] = []
  for (const seed of SEEDS) runs.push(await runScenario(scenario, seed))
  results.set(id, runs)
  return runs
}
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const avgNet = async (id: string) => average((await runsOf(id)).map((run) => run.budget.net))

describe("cenários de balanceamento (20 seeds, servidor real)", () => {
  it("ECO-S-01: cidade vazia não arrecada nada; paga só administração e manutenção reais", async () => {
    for (const run of await runsOf("empty")) {
      expect(run.population).toBe(0)
      expect(run.budget.taxRevenue).toBe(0)
      expect(run.budget.expenses.serviceOperation).toBe(0)
      expect(run.budget.net).toBeLessThan(0)
      // Antes: −$318 por tick de 30 s — $320 de serviços inexistentes e $2 de
      // "arrecadação" sobre as 6 vagas vazias da loja (baseline ECO-06).
      expect(run.legacy).toEqual({ revenue: 2, expenses: 320, net: -318 })
    }
  })

  it("ECO-S-02: início sustentável com política padrão — perto do equilíbrio, sem lucro garantido", async () => {
    const runs = await runsOf("initial")
    const nets = runs.map((run) => run.budget.net)
    expect(Math.abs(average(nets))).toBeLessThan(5)
    // Depende da família sorteada (há seeds com déficit e com superávit).
    expect(Math.min(...nets)).toBeLessThan(0)
    expect(Math.max(...nets)).toBeGreaterThan(0)
    // Antes: déficit de centenas de dólares POR TICK (30 s).
    for (const run of runs) expect(run.legacy.net).toBeLessThan(-300)
  })

  it("ECO-S-03: impostos importam — 0% dá déficit, 50% dá superávit (nos dois sentidos monotônico)", async () => {
    const zero = await avgNet("initial0")
    const standard = await avgNet("initial")
    const high = await avgNet("initial50")
    expect(zero).toBeLessThan(standard)
    expect(standard).toBeLessThan(high)
    expect(zero).toBeLessThan(0)
    for (const run of await runsOf("initial0")) expect(run.budget.taxRevenue).toBe(0)
  })

  it("ECO-S-04: crescer (mais famílias trabalhando) melhora o saldo; serviços no nível 3 e hospital custam", async () => {
    const town = await avgNet("town")
    expect(town).toBeGreaterThan(await avgNet("initial"))
    expect(await avgNet("town-l3")).toBeLessThan(town)
    expect(await avgNet("town-hospital")).toBeLessThan(town)
    for (const run of await runsOf("town-hospital")) expect(run.budget.bases.servicesInOperation).toContain("health")
  })

  it("ECO-S-05: geração própria elimina importações e exporta o excedente", async () => {
    for (const run of await runsOf("town-utilities")) {
      expect(run.budget.importExpenses).toBe(0)
      expect(run.budget.otherRevenue).toBeGreaterThan(0)
    }
    for (const run of await runsOf("town")) expect(run.budget.importExpenses).toBeGreaterThan(0)
  })

  it("ECO-S-07: 100% é aceito e a arrecadação segue a base real — exatamente o dobro de 50%, nunca acima da base", async () => {
    const half = await runsOf("initial50")
    const full = await runsOf("initial100")
    full.forEach((run, index) => {
      // Mesmos seeds → mesmos cidadãos: a base não muda com a alíquota (Sprint 01).
      expect(run.budget.bases).toEqual(half[index].budget.bases)
      expect(run.budget.taxRevenue).toBeCloseTo(half[index].budget.taxRevenue * 2, 2)
      // Renda a 100% = soma dos salários efetivos dos trabalhadores; vagas e desempregados fora.
      expect(run.budget.revenue.incomeTax).toBeLessThanOrEqual(run.budget.bases.workers * DEFAULT_POLICY.prices.salary.HIGH)
    })
    expect(await avgNet("initial100")).toBeGreaterThan(await avgNet("initial50"))
  })

  it("ECO-S-06: tabela antes/depois (impressa com ECONOMY_REPORT=1)", async () => {
    const rows: string[] = ["| Cenário | Antes: saldo/tick 30 s (receita/despesa) | Depois: saldo/dia médio (mín..máx) | Receitas/dia | Despesas/dia | Trabalhadores/moradores |", "|---|---|---|---|---|---|"]
    for (const scenario of SCENARIOS) {
      const runs = await runsOf(scenario.id)
      const nets = runs.map((run) => run.budget.net)
      const legacy = runs[0].legacy
      const f = (value: number) => value.toFixed(2)
      rows.push(
        `| ${scenario.label} | ${legacy.net} (${legacy.revenue}/${legacy.expenses}) | ${f(average(nets))} (${f(Math.min(...nets))}..${f(Math.max(...nets))}) | ${f(average(runs.map((run) => run.budget.totalRevenue)))} | ${f(average(runs.map((run) => run.budget.totalExpenses)))} | ${f(average(runs.map((run) => run.budget.bases.workers)))}/${f(average(runs.map((run) => run.budget.bases.residents)))} |`,
      )
      for (const run of runs) expect(run.budget.ticksPerDay).toBe(TICKS_PER_GAME_DAY)
    }
    if (process.env.ECONOMY_REPORT) console.log(`\n${rows.join("\n")}\n`)
    expect(rows).toHaveLength(SCENARIOS.length + 2)
  })
})
