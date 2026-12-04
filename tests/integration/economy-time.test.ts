import { beforeEach, describe, expect, it } from "vitest"
import { getCity, postAction } from "../support/api"
import { fakeDb } from "../support/firebaseAdminFake"
import { REAL_DAY, REAL_SECOND, freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { building, citizen, clonePolicy, familyTownBuildings, policyWith, road } from "../fixtures/cities"
import { DEFAULT_POLICY, TICK_MS, deriveBudget } from "@/lib/game/economy"
import type { CityPolicy } from "@/types/city"

// Matriz: Economia (ECO-I-xx), Relógio (CLK-I-xx), Política (POL-I-xx) e
// manutenção atual das vias (VIA-I-xx) — reconciliação no acesso (GET/ação).

beforeEach(() => {
  seedMathRandom(5)
})

const starterNet = deriveBudget(DEFAULT_POLICY, 0, 6).net // −318 (ver ECO-06)

describe("ticks de orçamento no servidor", () => {
  it("ECO-I-01: GET repetido no mesmo instante não altera o tesouro nem escreve", async () => {
    const clock = freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: [building("SHOP", 3, 3), building("HOUSE", 4, 3)] })
    clock.set(T0 + 95 * REAL_SECOND)
    const first = await getCity(authorization)
    const writesAfterFirst = fakeDb.writesTo("cities/u1").length
    const second = await getCity(authorization)
    expect(second.body.state.money).toBe(first.body.state.money)
    expect(fakeDb.writesTo("cities/u1")).toHaveLength(writesAfterFirst)
  })

  it("ECO-I-02: aplica apenas ticks inteiros e preserva o resto em lastTickAt", async () => {
    const clock = freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: [building("SHOP", 3, 3), building("HOUSE", 4, 3)] })
    clock.set(T0 + 95 * REAL_SECOND)
    const res = await getCity(authorization)
    expect(res.body.state.money).toBe(5000 + 3 * starterNet)
    expect(readCity("u1")).toMatchObject({ money: 5000 + 3 * starterNet, lastTickAt: T0 + 3 * TICK_MS })
  })

  it("ECO-I-03: ação aplica ticks pendentes antes de validar custo", async () => {
    const clock = freezeTime(T0)
    const { authorization } = seedCity("u1", { money: 400, buildings: [building("SHOP", 3, 3)] })
    clock.set(T0 + TICK_MS)
    // 400 − 318 = 82 < 100 → casa recusada por falta de dinheiro.
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 8, z: 8, rotation: 0 })
    expect(res.body).toMatchObject({ success: false, message: "Dinheiro insuficiente." })
    expect(res.body.state.money).toBe(82)
  })

  it("ECO-I-04: tempo offline longo é reconciliado no acesso e o tesouro para em 0", async () => {
    const clock = freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: [building("SHOP", 3, 3)] })
    clock.set(T0 + 2 * 60 * 60 * 1000)
    expect((await getCity(authorization)).body.state.money).toBe(0)
  })

  it("ECO-I-05: orçamento da resposta = deriveBudget com população ocupada do servidor", async () => {
    freezeTime(T0)
    const buildings = [...familyTownBuildings({ occupied: true }), building("HOUSE", 8, 11, { occupied: false })]
    const { authorization } = seedCity("u1", { buildings })
    const res = await getCity(authorization)
    expect(res.body.state.population).toBe(4)
    expect(res.body.state.budget).toEqual(deriveBudget(DEFAULT_POLICY, 4, 6 + 8 + 2))
  })

  it("CLK-I-01: relógio da resposta deriva de clockStartedAt (07:00 → 18:00 em 11 min reais)", async () => {
    const clock = freezeTime(T0)
    const { authorization } = seedCity("u1")
    expect((await getCity(authorization)).body.state.clock).toMatchObject({ day: 1, hour: 7, minute: 0, stage: "DAY" })
    clock.set(T0 + 660 * REAL_SECOND + 1)
    expect((await getCity(authorization)).body.state.clock).toMatchObject({ hour: 18, minute: 0, stage: "NIGHT" })
  })

  it("CLK-I-02: save sem clockStartedAt recebe o instante atual (relógio reinicia às 07:00)", async () => {
    const clock = freezeTime(T0)
    const { authorization } = seedCity("u1", { clockStartedAt: Number.NaN })
    clock.set(T0 + 5000)
    const res = await getCity(authorization)
    expect(res.body.city.clockStartedAt).toBe(T0 + 5000)
    expect(readCity("u1")!.clockStartedAt).toBe(T0 + 5000)
  })
})

describe("SET_POLICY", () => {
  it("POL-I-01: ticks já vencidos são cobrados com a política anterior", async () => {
    const clock = freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: [building("SHOP", 3, 3)] })
    clock.set(T0 + 2 * TICK_MS)
    const expensive = policyWith({ services: { education: 3, health: 3, security: 3, prevention: 3, waste: 3, transit: 3, roads: 3, sewage: 3 } })
    await postAction(authorization, { type: "SET_POLICY", policy: expensive })
    expect(readCity("u1")!.money).toBe(5000 + 2 * starterNet)
    expect(readCity("u1")!.policy.services.education).toBe(3)
  })

  it("POL-I-02: normaliza faixas — alíquotas 0..50, serviços 0..3 (arredondados), taxRate = média das 7 alíquotas", async () => {
    freezeTime(T0)
    // Cidade com energia/água positivas para não acionar os bloqueios de importação.
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings({ occupied: true }) })
    const raw = {
      ...clonePolicy(),
      taxRate: 999,
      classTaxRates: { LOW: -5, MIDDLE: 70, HIGH: 10.6 },
      selectiveTaxes: { consumption: 50, energy: 0, water: 2, fuel: 3 },
      services: { education: 9, health: -2, security: 1.6, prevention: 0, waste: 1, transit: 1, roads: 1, sewage: 3 },
    }
    await postAction(authorization, { type: "SET_POLICY", policy: raw as unknown as CityPolicy })
    const policy = readCity("u1")!.policy
    expect(policy.classTaxRates).toEqual({ LOW: 0, MIDDLE: 50, HIGH: 11 })
    expect(policy.services).toMatchObject({ education: 3, health: 0, security: 2, sewage: 3 })
    expect(policy.taxRate).toBe(Math.round((0 + 50 + 11 + 50 + 0 + 2 + 3) / 7))
  })

  it("POL-I-03: sem energia/água positiva a verba de utilidades e o saneamento ficam travados em 2", async () => {
    freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: [] })
    const policy = policyWith({ utilityFunding: { energy: 0, sewage: 3 }, services: { ...DEFAULT_POLICY.services, sewage: 0 } })
    await postAction(authorization, { type: "SET_POLICY", policy })
    expect(readCity("u1")!.policy.utilityFunding).toEqual({ energy: 2, sewage: 2 })
    expect(readCity("u1")!.policy.services.sewage).toBe(2)
  })

  it("POL-I-04: [atual] campos ausentes/inválidos voltam ao padrão (modelo e ideologia inclusive)", async () => {
    // Registro de risco (docs/API_E_SEGURANCA.md): um payload parcial redefine
    // economicModel/ideology para os defaults em vez de manter os atuais.
    freezeTime(T0)
    const { authorization } = seedCity("u1", { policy: { ...clonePolicy(), economicModel: "FREE_MARKET", ideology: "LIBERALISM" } })
    await postAction(authorization, { type: "SET_POLICY", policy: { taxRate: 10 } as unknown as CityPolicy })
    expect(readCity("u1")!.policy).toMatchObject({ economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" })
  })
})

describe("opinião e custo de vida (recalculados no GET)", () => {
  it("ECO-I-06: salário e despesas mensais do cidadão seguem a tabela de preços e a alíquota da classe", async () => {
    freezeTime(T0)
    const { authorization } = seedCity("u1", {
      buildings: familyTownBuildings({ occupied: true }),
      citizens: [citizen("c1", "fx_house_5_11", { citizenClass: "MIDDLE", salary: 1, monthlyExpenses: 1 })],
    })
    const prices = DEFAULT_POLICY.prices
    const expected = prices.rent.MIDDLE + prices.consumption.market + prices.consumption.water + prices.consumption.energy + Math.round(prices.salary.MIDDLE * 0.08)
    // A resposta sempre traz os valores recalculados; a persistência só ocorre
    // quando outra mudança (tick, estágio, vias) também aconteceu.
    const res = await getCity(authorization)
    expect(res.body.state.citizens[0]).toMatchObject({ id: "c1", salary: prices.salary.MIDDLE, monthlyExpenses: expected })
  })
})

describe("manutenção atual das vias (degradação por tempo real no GET)", () => {
  it.each([
    [1, 2, "REGULAR"],
    [30, 60, "IRREGULAR"],
    [45, 90, "CLOSED"],
  ] as const)("VIA-I-02: após %i dia(s) real(is) → desgaste %i → %s", async (days, wear, status) => {
    const clock = freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: [road(3, 3, { maintenance: { status: "REGULAR", wear: 0, degradationRate: 0.02, lastMaintainedAt: new Date(T0).toISOString() } })] })
    clock.set(T0 + days * REAL_DAY)
    await getCity(authorization)
    const [stored] = readCity("u1")!.buildings
    expect(stored.maintenance!.wear).toBeCloseTo(wear, 6)
    expect(stored.maintenance!.status).toBe(status)
    expect(stored.closed).toBe(status === "CLOSED")
  })

  it("VIA-I-03: estrada interditada (CLOSED) corta a alcançabilidade da casa", async () => {
    const clock = freezeTime(T0)
    const buildings = familyTownBuildings()
    const { authorization } = seedCity("u1", { buildings })
    clock.set(T0 + 45 * REAL_DAY)
    await getCity(authorization)
    const res = await postAction(authorization, { type: "OCCUPY", x: 5, z: 11 })
    expect(res.body.success).toBe(false)
  })
})
