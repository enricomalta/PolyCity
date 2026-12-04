import { beforeEach, describe, expect, it } from "vitest"
import { createCity, getCity, postAction, postProfile } from "../support/api"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { building, familyTownBuildings } from "../fixtures/cities"
import { getBuilding } from "@/lib/game/buildings"
import { DEFAULT_POLICY, TICK_MS } from "@/lib/game/economy"
import type { Building } from "@/types/city"

// Matriz: concorrência e atomicidade (CON-I-xx) — Sprint 00.1, KD-05/KD-17.
//
// As requisições são disparadas com Promise.all contra as rotas REAIS. O
// FakeFirestore cede o event loop em cada leitura, então as duas transações
// leem o MESMO estado inicial antes de qualquer commit — a intercalação que
// antes perdia escritas (KD-05). Com runTransaction, a segunda transação
// detecta o conflito no commit e é reexecutada sobre o estado novo.

const HOUSE = getBuilding("HOUSE").cost

beforeEach(() => {
  seedMathRandom(21)
  freezeTime(T0)
})

const at = (buildings: Building[], x: number, z: number) => buildings.filter((item) => item.x === x && item.z === z)

describe("KD-05 corrigido — construção/demolição concorrentes", () => {
  it("CON-I-01 (KD-05): duas construções paralelas em tiles distintos persistem ambas, com dois débitos", async () => {
    const { authorization } = seedCity("u1", { money: 1000 })
    const results = await Promise.all([
      postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 }),
      postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 8, z: 8, rotation: 0 }),
    ])
    const stored = readCity("u1")!
    const accepted = results.filter((item) => item.body.success).length
    // Regra promovida do it.fails da Sprint 00: aceitas == persistidas == debitadas.
    expect(stored.buildings).toHaveLength(accepted)
    expect(stored.money).toBe(1000 - accepted * HOUSE)
    // Com transações, nenhuma das duas precisa ser recusada.
    expect(accepted).toBe(2)
    // A resposta de cada requisição reflete o estado efetivamente gravado por ela.
    expect(results.map((item) => item.body.state.buildings.length).sort()).toEqual([1, 2])
    expect(fakeDb.transactionStats.conflicts).toBeGreaterThanOrEqual(1)
  })

  it("CON-I-02: duas construções paralelas no MESMO tile → exatamente uma aceita e um único débito", async () => {
    const { authorization } = seedCity("u1", { money: 1000 })
    const results = await Promise.all([
      postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 }),
      postAction(authorization, { type: "BUILD", buildingType: "SHOP", x: 3, z: 3, rotation: 0 }),
    ])
    expect(results.map((item) => item.body.success).sort()).toEqual([false, true])
    expect(results.find((item) => !item.body.success)!.body.message).toBe("Não é possível construir aqui.")
    const stored = readCity("u1")!
    expect(at(stored.buildings, 3, 3)).toHaveLength(1)
    const winner = at(stored.buildings, 3, 3)[0]
    expect(stored.money).toBe(1000 - getBuilding(winner.type).cost)
  })

  it("CON-I-03: saldo para uma só construção → a outra recebe 'Dinheiro insuficiente' e o saldo nunca fica negativo", async () => {
    const { authorization } = seedCity("u1", { money: HOUSE + HOUSE / 2 })
    const results = await Promise.all([
      postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 }),
      postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 8, z: 8, rotation: 0 }),
    ])
    expect(results.map((item) => item.body.success).sort()).toEqual([false, true])
    expect(results.find((item) => !item.body.success)!.body.message).toBe("Dinheiro insuficiente.")
    expect(readCity("u1")).toMatchObject({ money: HOUSE / 2 })
    expect(readCity("u1")!.buildings).toHaveLength(1)
  })

  it("CON-I-04: demolições paralelas da mesma construção → um único reembolso", async () => {
    const { authorization } = seedCity("u1", { money: 0, buildings: [building("HOUSE", 3, 3)] })
    const results = await Promise.all([
      postAction(authorization, { type: "DEMOLISH", x: 3, z: 3 }),
      postAction(authorization, { type: "DEMOLISH", x: 3, z: 3 }),
    ])
    expect(results.map((item) => item.body.success).sort()).toEqual([false, true])
    expect(readCity("u1")).toMatchObject({ money: Math.floor(HOUSE * 0.25), buildings: [] })
  })

  it("CON-I-05: MOVE paralelo da mesma construção para destinos diferentes → uma só construção, num só destino", async () => {
    const { authorization } = seedCity("u1", { buildings: [building("SHOP", 3, 3)] })
    const results = await Promise.all([
      postAction(authorization, { type: "MOVE", x: 3, z: 3, toX: 7, toZ: 7, rotation: 0 }),
      postAction(authorization, { type: "MOVE", x: 3, z: 3, toX: 9, toZ: 9, rotation: 1 }),
    ])
    expect(results.map((item) => item.body.success).sort()).toEqual([false, true])
    const stored = readCity("u1")!
    expect(stored.buildings).toHaveLength(1)
    expect([[7, 7], [9, 9]]).toContainEqual([stored.buildings[0].x, stored.buildings[0].z])
  })
})

describe("KD-05 corrigido — ocupação, políticas e regiões concorrentes", () => {
  it("CON-I-06: OCCUPY paralelo na mesma casa → uma família só (sem ocupação dupla)", async () => {
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings() })
    const results = await Promise.all([
      postAction(authorization, { type: "OCCUPY", x: 5, z: 11 }),
      postAction(authorization, { type: "OCCUPY", x: 5, z: 11 }),
    ])
    expect(results.map((item) => item.body.success).sort()).toEqual([false, true])
    expect(results.find((item) => !item.body.success)!.body.message).toBe("Esta casa já está ocupada.")
    const stored = readCity("u1")!
    expect(stored.citizens).toHaveLength(getBuilding("HOUSE").population)
    expect(new Set(stored.citizens.map((item) => item.homeBuildingId))).toEqual(new Set(["fx_house_5_11"]))
  })

  it("CON-I-07: BUILD e SET_POLICY paralelos → nenhuma escrita perdida (construção, débito e política gravados)", async () => {
    const { authorization } = seedCity("u1", { money: 1000, buildings: familyTownBuildings({ occupied: true }) })
    const policy = { ...structuredClone(DEFAULT_POLICY), classTaxRates: { LOW: 5, MIDDLE: 6, HIGH: 7 } }
    const results = await Promise.all([
      postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 15, z: 15, rotation: 0 }),
      postAction(authorization, { type: "SET_POLICY", policy }),
    ])
    expect(results.every((item) => item.body.success)).toBe(true)
    const stored = readCity("u1")!
    expect(at(stored.buildings, 15, 15)).toHaveLength(1)
    expect(stored.money).toBe(1000 - HOUSE)
    expect(stored.policy.classTaxRates).toEqual({ LOW: 5, MIDDLE: 6, HIGH: 7 })
  })

  it("CON-I-08: DEMARCATE_REGION paralelos com ids distintos → as duas regiões são salvas", async () => {
    const { authorization } = seedCity("u1")
    const region = (id: string, x: number) => ({ id, name: id, zone: "RESIDENTIAL", tiles: [{ x, z: 1 }], createdAt: new Date(T0).toISOString() })
    const results = await Promise.all([
      postAction(authorization, { type: "DEMARCATE_REGION", region: region("r_a", 1) }),
      postAction(authorization, { type: "DEMARCATE_REGION", region: region("r_b", 2) }),
    ])
    expect(results.every((item) => item.body.success)).toBe(true)
    expect(readCity("u1")!.regions.map((item) => item.id).sort()).toEqual(["r_a", "r_b"])
  })
})

describe("KD-05 corrigido — ticks, isolamento e reexecução", () => {
  it.each([["GET primeiro", false], ["BUILD primeiro", true]] as const)("CON-I-09: GET e BUILD paralelos com ticks vencidos (%s) → ticks aplicados uma vez e o BUILD não é sobrescrito", async (_label, buildFirst) => {
    // Saldo folgado: os ticks do cenário padrão são negativos (ECO-06).
    const control = seedCity("control", { money: 5000 })
    const target = seedCity("u1", { money: 5000 })
    const clock = freezeTime(T0)
    clock.set(T0 + 3 * TICK_MS)
    // Referência sequencial (GET → BUILD) numa cidade idêntica.
    await getCity(control.authorization)
    await postAction(control.authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 })
    const expected = readCity("control")!
    expect(at(expected.buildings, 3, 3)).toHaveLength(1)

    const requests = [
      () => getCity(target.authorization),
      () => postAction(target.authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 }),
    ]
    if (buildFirst) requests.reverse()
    await Promise.all(requests.map((request) => request()))
    const stored = readCity("u1")!
    expect(stored.lastTickAt).toBe(T0 + 3 * TICK_MS)
    expect(stored.money).toBe(expected.money)
    expect(at(stored.buildings, 3, 3)).toHaveLength(1)
  })

  it("CON-I-10: ações paralelas de usuários diferentes não conflitam nem se misturam (isolamento por cidade)", async () => {
    const a = seedCity("ua", { money: 1000 })
    const b = seedCity("ub", { money: 2000 })
    await Promise.all([
      postAction(a.authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 }),
      postAction(b.authorization, { type: "BUILD", buildingType: "SHOP", x: 4, z: 4, rotation: 0 }),
    ])
    expect(fakeDb.transactionStats.conflicts).toBe(0)
    expect(readCity("ua")).toMatchObject({ money: 1000 - HOUSE })
    expect(readCity("ua")!.buildings.map((item) => item.type)).toEqual(["HOUSE"])
    expect(readCity("ub")).toMatchObject({ money: 2000 - getBuilding("SHOP").cost })
    expect(readCity("ub")!.buildings.map((item) => item.type)).toEqual(["SHOP"])
  })

  it("CON-I-11: reexecução automática da transação não duplica efeitos (1 construção, 1 débito)", async () => {
    const { authorization } = seedCity("u1", { money: 1000 })
    fakeDb.failNextTransactionCommits(2)
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 })
    expect(res.body.success).toBe(true)
    expect(fakeDb.transactionStats).toMatchObject({ attempts: 3, commits: 1, conflicts: 2 })
    expect(readCity("u1")).toMatchObject({ money: 1000 - HOUSE })
    expect(readCity("u1")!.buildings).toHaveLength(1)
    expect(fakeDb.writesTo("cities/u1")).toHaveLength(1)
  })

  it("CON-I-12: contenção esgotada (5 tentativas) → erro sem escrita parcial", async () => {
    const { authorization } = seedCity("u1", { money: 1000 })
    const before = structuredClone(readCity("u1"))
    fakeDb.failNextTransactionCommits(5)
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 })
    expect(res.status).toBe(500)
    expect(readCity("u1")).toEqual(before)
    expect(fakeDb.writesTo("cities/u1")).toEqual([])
  })

  it("CON-I-13: criação de cidade concorrente → um único documento, sem recriar o mundo", async () => {
    const { authorization } = registerTestUser("novo")
    const results = await Promise.all([createCity(authorization), createCity(authorization)])
    expect(results.map((item) => item.status)).toEqual([201, 201])
    const sets = fakeDb.writesTo("cities/novo").filter((entry) => entry.op === "set")
    expect(sets).toHaveLength(1)
    expect(results[0].body.city.id).toBe(results[1].body.city.id)
  })

  it("CON-I-15: criação de cidade com contenção esgotada → 500 controlado, nenhum documento (cities/users) criado", async () => {
    const { authorization } = registerTestUser("novo")
    fakeDb.failNextTransactionCommits(5)
    const res = await createCity(authorization)
    expect(res.status).toBe(500)
    expect(res.body.message).toBe("Não foi possível criar a cidade.")
    expect(fakeDb.read("cities/novo")).toBeUndefined()
    expect(fakeDb.read("users/novo")).toBeUndefined()
  })
})

describe("KD-17 corrigido — renomeação única do perfil sob concorrência", () => {
  it("CON-I-14 (KD-17): duas renomeações paralelas → exatamente uma 200 e uma 409", async () => {
    const { authorization } = registerTestUser("p1")
    const results = await Promise.all([
      postProfile(authorization, { displayName: "Primeiro Nome" }),
      postProfile(authorization, { displayName: "Segundo Nome" }),
    ])
    expect(results.map((item) => item.status).sort()).toEqual([200, 409])
    const stored = fakeDb.read<{ displayName: string; isRenamed: boolean }>("users/p1")!
    expect(stored.isRenamed).toBe(true)
    expect(["Primeiro Nome", "Segundo Nome"]).toContain(stored.displayName)
  })
})
