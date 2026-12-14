import { beforeEach, describe, expect, it } from "vitest"
import { createCity, getCity, postAction } from "../support/api"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { REAL_DAY, REAL_SECOND, freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { building, citizen, clonePolicy, familyTownBuildings, policyWith, road } from "../fixtures/cities"
import { DEFAULT_POLICY, TICK_MS, computeBudget, toCents, type BudgetInput } from "@/lib/game/economy"
import type { Building, CityPolicy, Citizen } from "@/types/city"

// Matriz: Economia (ECO-I-xx), Relógio (CLK-I-xx), Política (POL-I-xx) e
// manutenção atual das vias (VIA-I-xx) — reconciliação no acesso (GET/ação).

beforeEach(() => {
  seedMathRandom(5)
})

// Lançamento por tick (30 s) que o servidor deve aplicar para os mesmos dados.
const perTick = (buildings: Building[], citizens: Citizen[] = [], policy: CityPolicy = DEFAULT_POLICY) =>
  computeBudget({ buildings, citizens, regions: [], policy } satisfies BudgetInput).netPerTick
const shopAndHouse = () => [building("SHOP", 3, 3), building("HOUSE", 4, 3)]
const starterNet = perTick(shopAndHouse()) // cidade sem moradores: só administração dos serviços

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
    const { authorization } = seedCity("u1", { buildings: shopAndHouse() })
    clock.set(T0 + 95 * REAL_SECOND)
    const res = await getCity(authorization)
    expect(starterNet).toBeLessThan(0)
    expect(res.body.state.money).toBe(toCents(5000 + 3 * starterNet))
    expect(readCity("u1")).toMatchObject({ money: toCents(5000 + 3 * starterNet), lastTickAt: T0 + 3 * TICK_MS })
  })

  it("ECO-I-03: ação aplica ticks pendentes antes de validar custo", async () => {
    const clock = freezeTime(T0)
    const shopOnly = [building("SHOP", 3, 3)]
    const net = perTick(shopOnly)
    // Exatamente o custo da casa ($100) antes do tick; depois, centavos a menos.
    const { authorization } = seedCity("u1", { money: 100, buildings: shopOnly })
    clock.set(T0 + TICK_MS)
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 8, z: 8, rotation: 0 })
    expect(res.body).toMatchObject({ success: false, message: "Dinheiro insuficiente." })
    expect(res.body.state.money).toBe(toCents(100 + net))
    // Ação recusada não grava; a próxima leitura reaplica o mesmo tick (sem
    // cobrar duas vezes).
    expect((await getCity(authorization)).body.state.money).toBe(toCents(100 + net))
    expect(readCity("u1")).toMatchObject({ money: toCents(100 + net), lastTickAt: T0 + TICK_MS })
  })

  it("ECO-I-04: tempo offline longo é reconciliado no acesso, sem piso: o caixa fica negativo e bloqueia construções", async () => {
    const clock = freezeTime(T0)
    const shopOnly = [building("SHOP", 3, 3)]
    const { authorization } = seedCity("u1", { money: 1, buildings: shopOnly })
    // 2 h reais offline = 240 ticks = 5 dias de jogo.
    clock.set(T0 + 2 * 60 * 60 * 1000)
    const res = await getCity(authorization)
    const expected = toCents(1 + 240 * perTick(shopOnly))
    expect(expected).toBeLessThan(0)
    expect(res.body.state.money).toBe(expected)
    expect(readCity("u1")).toMatchObject({ money: expected, lastTickAt: T0 + 240 * TICK_MS })
    // Mesmo com custo coberto pelo valor absoluto, caixa negativo bloqueia.
    const build = await postAction(authorization, { type: "BUILD", buildingType: "ROAD", x: 8, z: 8, rotation: 0 })
    expect(build.body).toMatchObject({ success: false, message: expect.stringContaining("Caixa negativo") })
    expect(readCity("u1")!.buildings).toHaveLength(1)
  })

  it("ECO-I-05: orçamento da resposta = computeBudget com os dados do servidor (prévia = servidor)", async () => {
    freezeTime(T0)
    const buildings = [...familyTownBuildings({ occupied: true }), building("HOUSE", 8, 11, { occupied: false })]
    const citizens = [
      citizen("w1", "fx_house_5_11", { employed: true, workplaceBuildingId: "fx_shop_6_11" }),
      citizen("kid", "fx_house_5_11", { age: 9, lifeStage: "CHILD", citizenClass: "LOW", salary: 12 }),
    ]
    const { authorization } = seedCity("u1", { buildings, citizens })
    const res = await getCity(authorization)
    expect(res.body.state.population).toBe(4)
    // A UI usa exatamente esta função (MayorPanel) com o estado recebido.
    const preview = computeBudget({ buildings: res.body.state.buildings, citizens: res.body.state.citizens, regions: res.body.state.regions, policy: res.body.state.policy })
    expect(res.body.state.budget).toEqual(preview)
    expect(res.body.state.budget.bases).toMatchObject({ residents: 2, workers: 1 })
  })

  it("ECO-I-07: duas abas / GETs e ações concorrentes no mesmo período não duplicam ticks", async () => {
    const clock = freezeTime(T0)
    const buildings = shopAndHouse()
    const { authorization } = seedCity("u1", { buildings })
    clock.set(T0 + 3 * TICK_MS + 10)
    const expected = toCents(5000 + 3 * starterNet)
    const [tabA, tabB] = await Promise.all([getCity(authorization), getCity(authorization)])
    expect(tabA.body.state.money).toBe(expected)
    expect(tabB.body.state.money).toBe(expected)
    // Ação logo depois, ainda dentro do mesmo tick: nada a mais é cobrado.
    clock.set(T0 + 3 * TICK_MS + 20_000)
    await postAction(authorization, { type: "RENAME_CITY", name: "Nova" })
    await getCity(authorization)
    expect(readCity("u1")).toMatchObject({ money: expected, lastTickAt: T0 + 3 * TICK_MS })
    // Próximo limite: exatamente mais um tick.
    clock.set(T0 + 4 * TICK_MS)
    expect((await getCity(authorization)).body.state.money).toBe(toCents(expected + starterNet))
  })

  it("ECO-I-08: período offline com moradores trabalhando — receita real entra no caixa", async () => {
    const clock = freezeTime(T0)
    const buildings = familyTownBuildings({ occupied: true })
    const citizens = [citizen("w1", "fx_house_5_11", { employed: true, workplaceBuildingId: "fx_shop_6_11" })]
    const { authorization } = seedCity("u1", { buildings, citizens })
    const net = perTick(buildings, citizens)
    clock.set(T0 + 24 * 60 * 1000) // 1 dia de jogo
    const res = await getCity(authorization)
    expect(res.body.state.budget.revenue.incomeTax).toBeGreaterThan(0)
    expect(res.body.state.money).toBe(toCents(5000 + 48 * net))
  })

  it("ECO-I-09: cidade recém-criada pela API — só administração + manutenção das 2 estradas iniciais (−$4,04/dia)", async () => {
    const clock = freezeTime(T0)
    const user = registerTestUser("novo")
    const created = await createCity(user.authorization, { name: "Nova", economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" })
    expect(created.status).toBe(201)
    const budget = created.body.state.budget
    expect(budget.taxRevenue).toBe(0)
    expect(budget.expenses.serviceAdmin).toBe(4)
    expect(budget.expenses.upkeep).toBe(0.04)
    expect(budget.net).toBe(-4.04)
    expect(budget.netPerTick).toBe(-0.08)
    clock.set(T0 + TICK_MS)
    expect((await getCity(user.authorization)).body.state.money).toBe(4999.92)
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
    expect(readCity("u1")!.money).toBe(toCents(5000 + 2 * starterNet))
    expect(readCity("u1")!.policy.services.education).toBe(3)
  })

  it("POL-I-05: mudança de política no limite do tick — o tick que vence no instante usa a política anterior; o seguinte, a nova", async () => {
    const clock = freezeTime(T0)
    const buildings = [building("SHOP", 3, 3)]
    const { authorization } = seedCity("u1", { buildings })
    const expensive = policyWith({ services: { education: 3, health: 3, security: 3, prevention: 3, waste: 3, transit: 3, roads: 3, sewage: 3 } })
    const oldNet = perTick(buildings)
    clock.set(T0 + TICK_MS) // exatamente no limite
    await postAction(authorization, { type: "SET_POLICY", policy: expensive })
    expect(readCity("u1")).toMatchObject({ money: toCents(5000 + oldNet), lastTickAt: T0 + TICK_MS })
    // Política efetivamente gravada (o saneamento é travado em 2 sem água).
    const newNet = perTick(buildings, [], readCity("u1")!.policy)
    expect(newNet).toBeLessThan(oldNet)
    clock.set(T0 + 2 * TICK_MS - 1)
    expect((await getCity(authorization)).body.state.money).toBe(toCents(5000 + oldNet))
    clock.set(T0 + 2 * TICK_MS)
    expect((await getCity(authorization)).body.state.money).toBe(toCents(toCents(5000 + oldNet) + newNet))
  })

  it("POL-I-02: normaliza faixas — alíquotas 0..100 (TAX_RATE_LIMITS), serviços 0..3 (arredondados), taxRate = média das 7 alíquotas", async () => {
    freezeTime(T0)
    // Cidade com energia/água positivas para não acionar os bloqueios de importação.
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings({ occupied: true }) })
    const raw = {
      ...clonePolicy(),
      taxRate: 999,
      classTaxRates: { LOW: -5, MIDDLE: 170, HIGH: 10.6 },
      selectiveTaxes: { consumption: 250, energy: 0, water: 2, fuel: 3 },
      services: { education: 9, health: -2, security: 1.6, prevention: 0, waste: 1, transit: 1, roads: 1, sewage: 3 },
    }
    await postAction(authorization, { type: "SET_POLICY", policy: raw as unknown as CityPolicy })
    const policy = readCity("u1")!.policy
    expect(policy.classTaxRates).toEqual({ LOW: 0, MIDDLE: 100, HIGH: 11 })
    expect(policy.selectiveTaxes).toEqual({ consumption: 100, energy: 0, water: 2, fuel: 3 })
    expect(policy.services).toMatchObject({ education: 3, health: 0, security: 2, sewage: 3 })
    expect(policy.taxRate).toBe(Math.round((0 + 100 + 11 + 100 + 0 + 2 + 3) / 7))
  })

  it("POL-I-06: liberdade administrativa — alíquotas acima de 30% e 50%, até 100%, são aceitas como enviadas e cobradas sobre a base real", async () => {
    // Retificação da Sprint 01: sem teto de "segurança"; decisões extremas são do prefeito.
    const clock = freezeTime(T0)
    const buildings = familyTownBuildings({ occupied: true })
    const citizens = [citizen("w1", "fx_house_5_11", { employed: true, workplaceBuildingId: "fx_shop_6_11" })]
    const { authorization } = seedCity("u1", { buildings, citizens })
    for (const rate of [31, 51, 75, 100]) {
      const policy = policyWith({ classTaxRates: { LOW: rate, MIDDLE: rate, HIGH: rate }, selectiveTaxes: { consumption: rate, energy: rate, water: rate, fuel: rate } })
      const res = await postAction(authorization, { type: "SET_POLICY", policy })
      expect(res.body.success).toBe(true)
      const stored = readCity("u1")!.policy
      expect(stored.classTaxRates).toEqual({ LOW: rate, MIDDLE: rate, HIGH: rate })
      expect(stored.selectiveTaxes).toEqual({ consumption: rate, energy: rate, water: rate, fuel: rate })
      expect(stored.taxRate).toBe(rate)
      // A arrecadação continua sobre atividade econômica real: 1 empregado.
      expect(res.body.state.budget.revenue.incomeTax).toBeCloseTo(DEFAULT_POLICY.prices.salary.MIDDLE * rate / 100, 6)
      expect(res.body.state.budget.bases.workers).toBe(1)
    }
    // A 100%, o imposto de renda é exatamente o salário (nunca mais que a base).
    clock.set(T0 + 1)
    const res = await getCity(authorization)
    expect(res.body.state.budget.revenue.incomeTax).toBe(DEFAULT_POLICY.prices.salary.MIDDLE)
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
  it("ECO-I-06: salário e custo de vida diário seguem a tabela de preços; imposto só sobre o que é efetivamente pago", async () => {
    freezeTime(T0)
    const buildings = familyTownBuildings({ occupied: true })
    const { authorization } = seedCity("u1", {
      buildings,
      citizens: [
        citizen("c1", "fx_house_5_11", { citizenClass: "MIDDLE", salary: 1, monthlyExpenses: 1 }),
        citizen("w1", "fx_house_5_11", { citizenClass: "MIDDLE", salary: 1, monthlyExpenses: 1, employed: true, workplaceBuildingId: "fx_shop_6_11" }),
      ],
    })
    const prices = DEFAULT_POLICY.prices
    const rates = DEFAULT_POLICY.selectiveTaxes
    const living = prices.rent.MIDDLE + prices.consumption.market + prices.consumption.water + prices.consumption.energy
    // Ambos pagam os seletivos (casa ligada às redes, loja com funcionário);
    // só o empregado paga imposto de renda (8% da classe MIDDLE).
    const selective = (prices.consumption.market * rates.consumption + prices.consumption.energy * rates.energy + prices.consumption.water * rates.water) / 100
    const res = await getCity(authorization)
    const byId = Object.fromEntries(res.body.state.citizens.map((c: Citizen) => [c.id, c]))
    expect(byId.c1).toMatchObject({ salary: prices.salary.MIDDLE, monthlyExpenses: toCents(living + selective) })
    expect(byId.w1).toMatchObject({ salary: prices.salary.MIDDLE, monthlyExpenses: toCents(living + selective + prices.salary.MIDDLE * 0.08) })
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
