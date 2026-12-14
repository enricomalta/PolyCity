import { describe, expect, it } from "vitest"
import {
  DEFAULT_POLICY,
  PUBLIC_SERVICES,
  TICK_MS,
  TICKS_PER_GAME_DAY,
  affordable,
  applyBudgetTicks,
  calculateCitizenOpinion,
  computeBudget,
  computeCitizenFinances,
  deriveServiceIndices,
  deriveState,
  migratePolicy,
  type BudgetInput,
} from "@/lib/game/economy"
import {
  TAX_DISCONTENT_REFERENCE,
  TAX_RATE_LIMITS,
  clampTaxRate,
  ENERGY_EXPORT_PRICE,
  ENERGY_IMPORT_PRICE,
  MUNICIPAL_UPKEEP_RATE_PER_DAY,
  SERVICE_ADMIN_COST_PER_LEVEL,
  SERVICE_OPERATION_COST_PER_RESIDENT_PER_LEVEL,
} from "@/lib/game/balance"
import { getBuilding } from "@/lib/game/buildings"
import type { Building, CityPolicy, Citizen, FundingLevel, PublicService } from "@/types/city"
import { T0 } from "../support/clock"
import { building, citizen, clonePolicy, familyTownBuildings, policyWith, roadLine } from "../fixtures/cities"

// Matriz: Economia (ECO-xx). Regra da Sprint 01 (orçamento discriminado por
// dia de jogo, bases efetivas; decisões do proprietário em
// docs/sprints/SPRINT_01.md). Os coeficientes vêm de lib/game/balance.ts —
// os testes verificam a REGRA, não números mágicos.

const levels = (level: FundingLevel) =>
  Object.fromEntries(PUBLIC_SERVICES.map((service) => [service, level])) as Record<PublicService, FundingLevel>

// Vila de referência: estrada da borda (0..4, z=10) com rede elétrica e de
// água até a borda (importa), 2 casas ocupadas, 1 vaga e uma loja.
const H1 = "fx_house_1_11"
const H2 = "fx_house_2_11"
const SHOP = "fx_shop_4_11"
function town(): Building[] {
  return [
    ...roadLine([0, 10], [4, 10]),
    ...[0, 1, 2, 3, 4].flatMap((x) => [building("ELECTRIC_GRID", x, 10), building("SEWER_NETWORK", x, 10)]),
    building("HOUSE", 1, 11, { occupied: true }),
    building("HOUSE", 2, 11, { occupied: true }),
    building("HOUSE", 3, 11, { occupied: false }),
    building("SHOP", 4, 11),
  ]
}
const worker = (id: string, home = H1, extra: Partial<Citizen> = {}) => citizen(id, home, { employed: true, workplaceBuildingId: SHOP, ...extra })
function people(): Citizen[] {
  return [
    worker("w1"),
    citizen("unemployed", H1, { employed: false }),
    citizen("child", H2, { age: 8, lifeStage: "CHILD", citizenClass: "LOW", salary: 12 }),
    citizen("elder", H2, { age: 70, lifeStage: "ELDERLY", salary: 28 }),
  ]
}
const input = (overrides: Partial<BudgetInput> = {}): BudgetInput => ({ buildings: town(), citizens: people(), regions: [], policy: DEFAULT_POLICY, ...overrides })
const zeroSelective = { consumption: 0, energy: 0, water: 0, fuel: 0 }

describe("computeBudget — receitas sobre bases efetivas", () => {
  it("ECO-01: 0% em cada imposto zera exatamente aquela rubrica (e só ela)", () => {
    const gas = building("GAS_STATION", 0, 11)
    const base = input({ buildings: [...town(), gas], citizens: [...people(), worker("w2", H2, { workplaceBuildingId: gas.id })] })
    const full = computeBudget(base).revenue
    expect(full.incomeTax).toBeGreaterThan(0)
    expect(full.consumptionTax).toBeGreaterThan(0)
    expect(full.energyTax).toBeGreaterThan(0)
    expect(full.waterTax).toBeGreaterThan(0)
    expect(full.fuelTax).toBeGreaterThan(0)
    const cases: Array<[Partial<CityPolicy>, keyof typeof full]> = [
      [{ classTaxRates: { LOW: 0, MIDDLE: 0, HIGH: 0 } }, "incomeTax"],
      [{ selectiveTaxes: { ...DEFAULT_POLICY.selectiveTaxes, consumption: 0 } }, "consumptionTax"],
      [{ selectiveTaxes: { ...DEFAULT_POLICY.selectiveTaxes, energy: 0 } }, "energyTax"],
      [{ selectiveTaxes: { ...DEFAULT_POLICY.selectiveTaxes, water: 0 } }, "waterTax"],
      [{ selectiveTaxes: { ...DEFAULT_POLICY.selectiveTaxes, fuel: 0 } }, "fuelTax"],
    ]
    for (const [override, rubric] of cases) {
      const revenue = computeBudget({ ...base, policy: policyWith(override) }).revenue
      expect(revenue[rubric], rubric).toBe(0)
      for (const other of ["incomeTax", "consumptionTax", "energyTax", "waterTax", "fuelTax"] as const) {
        if (other !== rubric) expect(revenue[other], `${rubric} → ${other}`).toBe(full[other])
      }
    }
  })

  it("ECO-02: receita é monotônica não-decrescente na alíquota, mesma base", () => {
    let previous = -1
    for (let rate = 0; rate <= 50; rate++) {
      const revenue = computeBudget(input({ policy: policyWith({ classTaxRates: { LOW: rate, MIDDLE: rate, HIGH: rate } }) })).taxRevenue
      expect(revenue).toBeGreaterThanOrEqual(previous)
      previous = revenue
    }
  })

  it("ECO-03: saldo = receitas − despesas; totais = soma das rubricas; lançamento = saldo/48 em centavos", () => {
    for (const rate of [0, 8, 25, 50]) {
      for (const level of [0, 1, 2, 3] as FundingLevel[]) {
        const b = computeBudget(input({ policy: policyWith({ classTaxRates: { LOW: rate, MIDDLE: rate, HIGH: rate }, services: levels(level) }) }))
        const r = b.revenue
        const e = b.expenses
        expect(b.taxRevenue).toBeCloseTo(r.incomeTax + r.consumptionTax + r.energyTax + r.waterTax + r.fuelTax, 6)
        expect(b.otherRevenue).toBeCloseTo(r.energyExport + r.waterExport, 6)
        expect(b.totalRevenue).toBeCloseTo(b.taxRevenue + b.otherRevenue, 6)
        expect(b.serviceExpenses).toBeCloseTo(PUBLIC_SERVICES.reduce((sum, s) => sum + e.services[s], 0), 6)
        expect(b.importExpenses).toBeCloseTo(e.energyImport + e.waterImport, 6)
        expect(b.totalExpenses).toBeCloseTo(b.serviceExpenses + b.upkeepExpenses + b.importExpenses, 6)
        expect(b.net).toBeCloseTo(b.totalRevenue - b.totalExpenses, 6)
        expect(b.ticksPerDay).toBe(48)
        expect(b.netPerTick).toBe(Math.round((b.net / 48) * 100) / 100 || 0)
      }
    }
  })

  it("ECO-04: renda de $1000 tributada a 10% rende $100 (antes de arredondamento)", () => {
    const policy = policyWith({ classTaxRates: { LOW: 10, MIDDLE: 10, HIGH: 10 }, selectiveTaxes: zeroSelective })
    policy.prices.salary.MIDDLE = 1000
    const b = computeBudget(input({ policy, citizens: [worker("w1")] }))
    expect(b.revenue.incomeTax).toBe(100)
    expect(b.bases).toMatchObject({ workers: 1, taxedIncome: 1000 })
  })

  it("ECO-05: só empregados com trabalho existente pagam renda — crianças, idosos, desempregados e vagas vazias não", () => {
    const policy = policyWith({ selectiveTaxes: zeroSelective })
    // Uma criança marcada como empregada e um adulto cujo trabalho foi demolido
    // também não têm renda.
    const citizens = [
      ...people(),
      citizen("kid-flag", H2, { age: 10, lifeStage: "CHILD", employed: true, workplaceBuildingId: SHOP }),
      worker("ghost", H2, { workplaceBuildingId: "demolido" }),
    ]
    const b = computeBudget(input({ policy, citizens }))
    expect(b.bases.workers).toBe(1)
    expect(b.revenue.incomeTax).toBeCloseTo(DEFAULT_POLICY.prices.salary.MIDDLE * 0.08, 6)
    // Vagas da loja (6) sem trabalhador não geram nada.
    expect(computeBudget(input({ policy, citizens: [] })).taxRevenue).toBe(0)
  })

  it("ECO-06: variar a base muda a arrecadação (mais trabalhadores, salário maior)", () => {
    const policy = policyWith({ selectiveTaxes: zeroSelective })
    const one = computeBudget(input({ policy, citizens: [worker("w1")] })).revenue.incomeTax
    const two = computeBudget(input({ policy, citizens: [worker("w1"), worker("w2", H2)] })).revenue.incomeTax
    expect(two).toBeCloseTo(2 * one, 6)
    const richer = policyWith({ selectiveTaxes: zeroSelective })
    richer.prices.salary.MIDDLE = 56
    expect(computeBudget(input({ policy: richer, citizens: [worker("w1")] })).revenue.incomeTax).toBeCloseTo(2 * one, 6)
  })

  it("ECO-23: cenário relatado (2 casas ocupadas + loja, todas as alíquotas a 50%): receita só das bases efetivas", () => {
    // Antes: (8 moradores × 9 + 6 vagas × 5) × 50% = $51, contando crianças,
    // desempregados e vagas vazias; despesa $449 por serviços inexistentes.
    const at50 = policyWith({ classTaxRates: { LOW: 50, MIDDLE: 50, HIGH: 50 }, selectiveTaxes: { consumption: 50, energy: 50, water: 50, fuel: 50 } })
    const prices = DEFAULT_POLICY.prices
    const b = computeBudget(input({ policy: at50 }))
    expect(b.revenue.incomeTax).toBeCloseTo(prices.salary.MIDDLE * 0.5, 6) // só 1 empregado
    expect(b.revenue.consumptionTax).toBeCloseTo(4 * prices.consumption.market * 0.5, 6)
    expect(b.revenue.fuelTax).toBe(0)
    // Serviços sem prédio: só administração.
    for (const service of ["education", "health", "security", "prevention", "waste", "transit"] as const) {
      expect(b.expenses.services[service]).toBeCloseTo(SERVICE_ADMIN_COST_PER_LEVEL, 6)
    }
  })

  it("ECO-24: imposto regional SUBSTITUI o da classe (nunca soma); fora da região vale a classe", () => {
    const policy = policyWith({ classTaxRates: { LOW: 3, MIDDLE: 8, HIGH: 14 }, selectiveTaxes: zeroSelective })
    const region = { id: "r1", name: "Centro", zone: "MIXED" as const, tiles: [{ x: 1, z: 11 }], taxRate: 20, createdAt: new Date(T0).toISOString() }
    const citizens = [worker("inside", H1), worker("outside", H2)]
    const b = computeBudget(input({ policy, citizens, regions: [region] }))
    const salary = DEFAULT_POLICY.prices.salary.MIDDLE
    expect(b.revenue.incomeTax).toBeCloseTo(salary * 0.2 + salary * 0.08, 6)
    // Região sem alíquota própria mantém a da classe.
    const noRate = computeBudget(input({ policy, citizens, regions: [{ ...region, taxRate: undefined }] }))
    expect(noRate.revenue.incomeTax).toBeCloseTo(2 * salary * 0.08, 6)
  })

  it("ECO-25: impostos seletivos só sobre consumo efetivo (comércio/posto com funcionário, casa ligada à rede)", () => {
    const prices = DEFAULT_POLICY.prices.consumption
    const rates = DEFAULT_POLICY.selectiveTaxes
    // Loja com 1 funcionário: os 4 moradores compram no comércio local.
    const staffed = computeBudget(input())
    expect(staffed.revenue.consumptionTax).toBeCloseTo(4 * prices.market * rates.consumption / 100, 6)
    expect(staffed.revenue.energyTax).toBeCloseTo(4 * prices.energy * rates.energy / 100, 6)
    expect(staffed.revenue.waterTax).toBeCloseTo(4 * prices.water * rates.water / 100, 6)
    // Sem posto: combustível não é arrecadado.
    expect(staffed.revenue.fuelTax).toBe(0)
    // Loja sem funcionário: sem imposto sobre consumo.
    const unstaffed = computeBudget(input({ citizens: people().filter((c) => c.id !== "w1") }))
    expect(unstaffed.revenue.consumptionTax).toBe(0)
    // Casa fora das redes: sem imposto de energia/água para os seus moradores.
    const offGrid = building("HOUSE", 9, 20, { occupied: true })
    const isolated = computeBudget(input({ buildings: [...town(), offGrid], citizens: [citizen("far", offGrid.id)] }))
    expect(isolated.revenue.energyTax).toBe(0)
    expect(isolated.revenue.waterTax).toBe(0)
    // Posto com funcionário: só trabalhadores pagam combustível.
    const gas = building("GAS_STATION", 0, 11)
    const fuel = computeBudget(input({ buildings: [...town(), gas], citizens: [...people(), worker("pump", H2, { workplaceBuildingId: gas.id })] }))
    expect(fuel.bases.fuelConsumers).toBe(2)
    expect(fuel.revenue.fuelTax).toBeCloseTo(2 * prices.fuel * rates.fuel / 100, 6)
  })

  it("ECO-26: cidadão sem casa na cidade não conta como morador nem paga imposto", () => {
    const b = computeBudget(input({ citizens: [citizen("lost", "casa-demolida", { employed: true, workplaceBuildingId: SHOP })] }))
    expect(b.bases.residents).toBe(0)
    expect(b.taxRevenue).toBe(0)
  })
})

describe("computeBudget — despesas de serviços, manutenção e utilidades", () => {
  it("ECO-27: serviço sem prédio cobra só a administração; com prédio, + operação por morador; nível 0 não custa", () => {
    const b = computeBudget(input({ policy: policyWith({ services: levels(2) }) }))
    // A vila tem estradas e rede de esgoto → roads e sewage em operação.
    expect(b.bases.servicesInOperation.sort()).toEqual(["roads", "sewage"])
    const admin = 2 * SERVICE_ADMIN_COST_PER_LEVEL
    const operation = 2 * SERVICE_OPERATION_COST_PER_RESIDENT_PER_LEVEL * 4
    expect(b.expenses.services.health).toBeCloseTo(admin, 6)
    expect(b.expenses.services.roads).toBeCloseTo(admin + operation, 6)
    // Construir uma escola liga a operação da educação.
    const school = computeBudget(input({ buildings: [...town(), building("ELEMENTARY_SCHOOL", 6, 11)], policy: policyWith({ services: levels(2) }) }))
    expect(school.expenses.services.education).toBeCloseTo(admin + operation, 6)
    expect(computeBudget(input({ policy: policyWith({ services: levels(0) }) })).serviceExpenses).toBe(0)
  })

  it("ECO-28: manutenção só de equipamentos municipais em operação (via fechada não conta; casas e lojas não pagam)", () => {
    const upkeep = (list: Building[]) => computeBudget(input({ buildings: list })).upkeepExpenses
    const municipal = town().filter((b) => ["SERVICES", "INFRASTRUCTURE"].includes(getBuilding(b.type).category))
    const expected = municipal.reduce((sum, b) => sum + getBuilding(b.type).cost * MUNICIPAL_UPKEEP_RATE_PER_DAY, 0)
    expect(upkeep(town())).toBeCloseTo(expected, 2)
    const closed = town().map((b) => (b.type === "ROAD" && b.x === 0 ? { ...b, closed: true } : b))
    expect(upkeep(closed)).toBeCloseTo(expected - getBuilding("ROAD").cost * MUNICIPAL_UPKEEP_RATE_PER_DAY, 2)
    expect(upkeep([...town(), building("FACTORY", 7, 11)])).toBeCloseTo(expected, 2)
  })

  it("ECO-29: déficit de energia/água em rede ligada à borda é importado e cobrado; rede isolada não importa", () => {
    const b = computeBudget(input())
    const state = deriveState(town(), 0, DEFAULT_POLICY, T0, T0)
    expect(state.energy).toBeLessThan(0)
    expect(b.bases.energyImported).toBe(-state.energy)
    expect(b.expenses.energyImport).toBeCloseTo(-state.energy * ENERGY_IMPORT_PRICE, 6)
    expect(b.bases.waterImported).toBe(-state.water)
    // Rede só da fonte (família conectada, sem borda): nada importado.
    const local = computeBudget(input({ buildings: familyTownBuildings({ occupied: true }), citizens: [] }))
    expect(local.importExpenses).toBe(0)
  })

  it("ECO-30: excedente com rede ligada à borda é exportado e vira receita (sem importar ao mesmo tempo)", () => {
    const plant = building("POWER_PLANT", 0, 9) // toca a rede elétrica em (0,10), na borda
    const b = computeBudget(input({ buildings: [...town(), plant] }))
    const state = deriveState([...town(), plant], 0, DEFAULT_POLICY, T0, T0)
    expect(state.energyExport).toBeGreaterThan(0)
    expect(b.bases.energyExported).toBe(state.energyExport)
    expect(b.revenue.energyExport).toBeCloseTo(state.energyExport! * ENERGY_EXPORT_PRICE, 6)
    expect(b.expenses.energyImport).toBe(0)
    expect(b.otherRevenue).toBeGreaterThan(0)
  })

  it("ECO-06b: cidade vazia (casas vagas + loja, sem moradores) não arrecada: só despesas reais", () => {
    const empty = computeBudget(input({ citizens: [] }))
    expect(empty.taxRevenue).toBe(0)
    expect(empty.bases.residents).toBe(0)
    // Sem moradores, serviços em operação não têm custo variável.
    expect(empty.expenses.serviceOperation).toBe(0)
    expect(empty.expenses.serviceAdmin).toBeCloseTo(PUBLIC_SERVICES.length * SERVICE_ADMIN_COST_PER_LEVEL, 6)
  })
})

describe("finanças do cidadão (mesma fonte do orçamento)", () => {
  it("ECO-31: custo de vida = aluguel + consumo + impostos efetivamente pagos; soma dos impostos = arrecadação", () => {
    const finances = computeCitizenFinances(input())
    const prices = DEFAULT_POLICY.prices
    const w1 = finances.get("w1")!
    const unemployed = finances.get("unemployed")!
    expect(w1.income).toBe(prices.salary.MIDDLE)
    expect(unemployed.income).toBe(0)
    expect(unemployed.taxes.income).toBe(0)
    expect(w1.costOfLiving).toBeCloseTo(prices.rent.MIDDLE + prices.consumption.market + prices.consumption.water + prices.consumption.energy + w1.taxes.total, 2)
    const totalPaid = [...finances.values()].reduce((sum, f) => sum + f.taxes.total, 0)
    expect(computeBudget(input()).taxRevenue).toBeCloseTo(totalPaid, 2)
  })
})

describe("deriveServiceIndices", () => {
  it("ECO-07: sem população o índice é a cobertura nominal do nível (0/30/50/100)", () => {
    for (const [level, expected] of [[0, 0], [1, 30], [2, 50], [3, 100]] as const) {
      const indices = deriveServiceIndices(policyWith({ services: levels(level) }), 0)
      for (const service of PUBLIC_SERVICES) expect(indices[service]).toBe(expected)
    }
  })

  it("ECO-08: com população o índice é limitado pela capacidade e fica em 0..100", () => {
    const indices = deriveServiceIndices(policyWith({ services: levels(3) }), 1000)
    for (const service of PUBLIC_SERVICES) {
      expect(indices[service]).toBeGreaterThanOrEqual(0)
      expect(indices[service]).toBeLessThanOrEqual(100)
    }
    // education: 3 × 45 / 1000 = 13,5% → 14
    expect(indices.education).toBe(14)
  })
})

describe("applyBudgetTicks", () => {
  const data = input()
  const perTick = computeBudget(data).netPerTick
  const cents = (n: number) => Math.round(n * 100) / 100

  it("ECO-09: tick de 30 s reais; 48 lançamentos por dia de jogo (24 min reais)", () => {
    expect(TICK_MS).toBe(30_000)
    expect(TICKS_PER_GAME_DAY).toBe(48)
    expect(TICK_MS * TICKS_PER_GAME_DAY).toBe(24 * 60_000)
  })

  it("ECO-10: limite temporal — 29.999 ms não aplica tick; 30.000 ms aplica 1 lançamento de saldo/48", () => {
    expect(applyBudgetTicks(5000, data, T0, T0 + TICK_MS - 1)).toEqual({ money: 5000, lastTickAt: T0, ticks: 0 })
    expect(applyBudgetTicks(5000, data, T0, T0 + TICK_MS)).toEqual({ money: cents(5000 + perTick), lastTickAt: T0 + TICK_MS, ticks: 1 })
  })

  it("ECO-11: o resto parcial é preservado em lastTickAt (sem cobrança fracionada)", () => {
    const result = applyBudgetTicks(5000, data, T0, T0 + 2 * TICK_MS + 12_345)
    expect(result).toEqual({ money: cents(5000 + 2 * perTick), lastTickAt: T0 + 2 * TICK_MS, ticks: 2 })
  })

  it("ECO-12: reconciliação é idempotente — repetir no mesmo instante não muda nada", () => {
    const first = applyBudgetTicks(5000, data, T0, T0 + 7 * TICK_MS + 1)
    const second = applyBudgetTicks(first.money, data, first.lastTickAt, T0 + 7 * TICK_MS + 1)
    expect({ money: second.money, lastTickAt: second.lastTickAt }).toEqual({ money: first.money, lastTickAt: first.lastTickAt })
  })

  it("ECO-13: dividir o período em leituras intermediárias dá exatamente o mesmo saldo", () => {
    const end = T0 + 10 * TICK_MS + 5_000
    const single = applyBudgetTicks(100_000, data, T0, end)
    let state = { money: 100_000, lastTickAt: T0 }
    for (const at of [T0 + 31_000, T0 + 95_000, T0 + 200_000, end]) {
      const next = applyBudgetTicks(state.money, data, state.lastTickAt, at)
      state = { money: next.money, lastTickAt: next.lastTickAt }
    }
    expect(state).toEqual({ money: single.money, lastTickAt: single.lastTickAt })
  })

  it("ECO-14: sem piso — com déficit o caixa fica negativo (decisão do proprietário, Sprint 01)", () => {
    const expensive = input({ citizens: [], policy: policyWith({ services: levels(3) }) })
    const net = computeBudget(expensive).netPerTick
    expect(net).toBeLessThan(0)
    const result = applyBudgetTicks(1, expensive, T0, T0 + 50 * TICK_MS)
    expect(result.money).toBe(cents(1 + 50 * net))
    expect(result.money).toBeLessThan(0)
  })

  it("ECO-15: um dia de jogo (48 ticks) lança o saldo diário (diferença só de arredondamento por tick)", () => {
    const { net } = computeBudget(data)
    const day = applyBudgetTicks(0, data, T0, T0 + 48 * TICK_MS)
    expect(day.ticks).toBe(48)
    expect(Math.abs(day.money - net)).toBeLessThanOrEqual(48 * 0.005 + 1e-9)
  })
})

describe("deriveState", () => {
  it("ECO-16: população só soma residências ocupadas", () => {
    const state = deriveState(
      [building("HOUSE", 1, 1, { occupied: true }), building("HOUSE", 2, 1, { occupied: false }), building("SMALL_APARTMENT", 3, 1, { occupied: true })],
      0,
      DEFAULT_POLICY,
      T0,
      T0,
    )
    expect(state.population).toBe(4 + 14)
  })

  it("ECO-17: energia/água: produção conectada menos consumo conectado", () => {
    const state = deriveState(familyTownBuildings({ occupied: true }), 0, DEFAULT_POLICY, T0, T0)
    // Energia: usina +100 (rede alimentada pela fonte). Consumo conectado: casa 2.
    // A loja (6,11) e a caixa d'água (4,9) não tocam o tile com ELECTRIC_GRID.
    // Água: caixa +100. Consumo conectado ao saneamento: casa 2 + usina 4.
    expect(state.energy).toBe(100 - 2)
    expect(state.water).toBe(100 - 2 - 4)
  })

  it("ECO-18: excedente exportável exige rede ligada à borda", () => {
    const local = deriveState(familyTownBuildings({ occupied: true }), 0, DEFAULT_POLICY, T0, T0)
    expect(local.energyExport).toBe(0)
    expect(local.waterExport).toBe(0)
  })

  it("ECO-19: dinheiro em centavos (sem arredondar para inteiro), relógio e estágio derivados do timestamp", () => {
    const state = deriveState([], 10.606, DEFAULT_POLICY, T0, T0 + 660_000)
    expect(state.money).toBe(10.61)
    expect(deriveState([], -0.3, DEFAULT_POLICY, T0, T0).money).toBe(-0.3)
    expect(deriveState([], Number.NaN, DEFAULT_POLICY, T0, T0).money).toBe(0)
    expect(state.clock.stage).toBe("NIGHT")
    expect(state.timeStage).toBe("NIGHT")
  })

  it("ECO-20: felicidade fica em 0..100 e cai com a alíquota (mesma cidade)", () => {
    const low = deriveState([], 0, policyWith({ taxRate: 0 }), T0, T0).happiness
    const high = deriveState([], 0, policyWith({ taxRate: 50 }), T0, T0).happiness
    expect(low).toBeGreaterThan(high)
    for (const value of [low, high]) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(100)
    }
  })
})

describe("calculateCitizenOpinion (campos atualmente retornados)", () => {
  it("ECO-21: dimensões retornadas ficam em 0..100", () => {
    const services = deriveServiceIndices(DEFAULT_POLICY, 4)
    const opinion = calculateCitizenOpinion(citizen("c1", "h1"), DEFAULT_POLICY, services)
    for (const key of ["score", "government", "economy", "services", "taxes", "housing"] as const) {
      expect(opinion[key]).toBeGreaterThanOrEqual(0)
      expect(opinion[key]).toBeLessThanOrEqual(100)
    }
  })

  it("ECO-22: impostos maiores não melhoram a dimensão `taxes`", () => {
    const services = deriveServiceIndices(DEFAULT_POLICY, 4)
    const low = calculateCitizenOpinion(citizen("c1", "h1"), policyWith({ classTaxRates: { LOW: 0, MIDDLE: 0, HIGH: 0 } }), services)
    const high = calculateCitizenOpinion(citizen("c1", "h1"), policyWith({ classTaxRates: { LOW: 40, MIDDLE: 40, HIGH: 40 } }), services)
    expect(high.taxes).toBeLessThanOrEqual(low.taxes)
  })
})

describe("migratePolicy (KD-14: saves antigos sem prices)", () => {
  it("ECO-32: política completa e válida passa intacta, sem marcar mudança", () => {
    const policy = clonePolicy()
    const result = migratePolicy(policy)
    expect(result.changed).toBe(false)
    expect(result.policy).toEqual(policy)
  })

  it("ECO-33: save sem prices recebe a tabela padrão e preserva alíquotas, serviços, modelo e ideologia", () => {
    const { prices: _prices, ...legacy } = { ...clonePolicy(), economicModel: "FREE_MARKET" as const, ideology: "LIBERALISM" as const, classTaxRates: { LOW: 1, MIDDLE: 2, HIGH: 3 } }
    void _prices
    const result = migratePolicy(legacy)
    expect(result.changed).toBe(true)
    expect(result.policy.prices).toEqual(DEFAULT_POLICY.prices)
    expect(result.policy).toMatchObject({ economicModel: "FREE_MARKET", ideology: "LIBERALISM", classTaxRates: { LOW: 1, MIDDLE: 2, HIGH: 3 } })
    // Com a política migrada o cálculo dos cidadãos funciona (antes: TypeError em `salary`).
    expect(() => computeCitizenFinances(input({ policy: result.policy }))).not.toThrow()
  })

  it("ECO-34: migração é idempotente — aplicar de novo não muda nada", () => {
    for (const raw of [undefined, null, {}, { prices: { salary: { LOW: 1 } } }, { services: { education: 7 } }, { taxRate: Number.NaN }]) {
      const once = migratePolicy(raw)
      const twice = migratePolicy(once.policy)
      expect(twice.changed).toBe(false)
      expect(twice.policy).toEqual(once.policy)
    }
  })

  it("ECO-35: campos parciais são completados campo a campo (sem descartar os válidos)", () => {
    const result = migratePolicy({ ...clonePolicy(), prices: { salary: { LOW: 20 }, rent: "x" } })
    expect(result.changed).toBe(true)
    expect(result.policy.prices.salary).toEqual({ ...DEFAULT_POLICY.prices.salary, LOW: 20 })
    expect(result.policy.prices.rent).toEqual(DEFAULT_POLICY.prices.rent)
  })
})

describe("affordable (mesma regra do servidor)", () => {
  it("ECO-36: caixa negativo bloqueia qualquer compra (custo zero inclusive); centavos contam", () => {
    const at = (money: number) => deriveState([], money, DEFAULT_POLICY, T0, T0)
    expect(affordable(at(-0.01), 0)).toBe(false)
    expect(affordable(at(0), 0)).toBe(true)
    expect(affordable(at(99.99), 100)).toBe(false)
    expect(affordable(at(100), 100)).toBe(true)
  })
})

describe("limites tributários (retificação da Sprint 01)", () => {
  it("ECO-37: fonte única — renda, regional e seletivos vão de 0% a 100% da própria base", () => {
    expect(TAX_RATE_LIMITS).toEqual({ income: { min: 0, max: 100 }, regional: { min: 0, max: 100 }, selective: { min: 0, max: 100 } })
    // 30% é só referência documental para sprints futuras, não teto.
    expect(TAX_DISCONTENT_REFERENCE).toBe(30)
    expect(TAX_RATE_LIMITS.income.max).toBeGreaterThan(TAX_DISCONTENT_REFERENCE)
  })

  it("ECO-38: clampTaxRate arredonda e normaliza ao intervalo do tipo; não-finito vira o mínimo", () => {
    for (const kind of ["income", "regional", "selective"] as const) {
      expect(clampTaxRate(-5, kind)).toBe(0)
      expect(clampTaxRate(0, kind)).toBe(0)
      expect(clampTaxRate(30.4, kind)).toBe(30)
      expect(clampTaxRate(51, kind)).toBe(51)
      expect(clampTaxRate(99.6, kind)).toBe(100)
      expect(clampTaxRate(100, kind)).toBe(100)
      expect(clampTaxRate(250, kind)).toBe(100)
      expect(clampTaxRate(Number.NaN, kind)).toBe(0)
    }
  })

  it("ECO-39: 100% tributa exatamente a base (renda = salário; seletivo = preço do consumo), nunca além", () => {
    const at100 = policyWith({ classTaxRates: { LOW: 100, MIDDLE: 100, HIGH: 100 }, selectiveTaxes: { consumption: 100, energy: 100, water: 100, fuel: 100 } })
    const b = computeBudget(input({ policy: at100, citizens: [worker("w1")] }))
    const prices = DEFAULT_POLICY.prices
    expect(b.revenue.incomeTax).toBe(prices.salary.MIDDLE)
    expect(b.revenue.consumptionTax).toBe(prices.consumption.market)
    expect(b.revenue.energyTax).toBe(prices.consumption.energy)
    expect(b.revenue.waterTax).toBe(prices.consumption.water)
    // Desempregados, crianças e vagas continuam fora da base mesmo a 100%.
    const withIdle = computeBudget(input({ policy: at100 }))
    expect(withIdle.revenue.incomeTax).toBe(prices.salary.MIDDLE)
  })

  it("ECO-40: imposto regional a 100% substitui o da classe (não soma: 100% + 8% nunca ocorre)", () => {
    const policy = policyWith({ selectiveTaxes: zeroSelective })
    const region = { id: "r1", name: "Centro", zone: "MIXED" as const, tiles: [{ x: 1, z: 11 }], taxRate: 100, createdAt: new Date(T0).toISOString() }
    const b = computeBudget(input({ policy, citizens: [worker("w1", H1)], regions: [region] }))
    expect(b.revenue.incomeTax).toBe(DEFAULT_POLICY.prices.salary.MIDDLE)
  })

  it("ECO-41: migratePolicy normaliza alíquotas armazenadas fora de 0–100 (idempotente) e preserva as válidas, inclusive acima de 50%", () => {
    const kept = migratePolicy({ ...clonePolicy(), classTaxRates: { LOW: 60, MIDDLE: 85, HIGH: 100 } })
    expect(kept.changed).toBe(false)
    expect(kept.policy.classTaxRates).toEqual({ LOW: 60, MIDDLE: 85, HIGH: 100 })
    const fixed = migratePolicy({ ...clonePolicy(), classTaxRates: { LOW: -3, MIDDLE: 8, HIGH: 140 }, selectiveTaxes: { consumption: 4, energy: 3, water: 2, fuel: 101 } })
    expect(fixed.changed).toBe(true)
    expect(fixed.policy.classTaxRates).toEqual({ LOW: 0, MIDDLE: 8, HIGH: 100 })
    expect(fixed.policy.selectiveTaxes.fuel).toBe(100)
    expect(migratePolicy(fixed.policy).changed).toBe(false)
  })
})
