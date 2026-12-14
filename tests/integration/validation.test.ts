import { beforeEach, describe, expect, it } from "vitest"
import { createCity, postAction, postProfile, postRawAction, postRawCreateCity } from "../support/api"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { building, clonePolicy } from "../fixtures/cities"
import { GRID_SIZE } from "@/lib/game/constants"

// Matriz: validação de entrada nas rotas (VAL-I-xx) — Sprint 00.1,
// KD-07..KD-11 e KD-18. Toda entrada inválida deve: responder 4xx controlado
// (nunca 500), não abrir transação, não cobrar e não alterar o documento.

beforeEach(() => {
  seedMathRandom(8)
  freezeTime(T0)
})

async function expectRejectedWithoutSideEffects(payload: unknown) {
  const { authorization } = seedCity("u1", { money: 1000, buildings: [building("HOUSE", 3, 3)] })
  const before = structuredClone(readCity("u1"))
  const res = await postAction(authorization, payload)
  expect(res.status).toBe(400)
  expect(res.body.success).toBe(false)
  expect(typeof res.body.message).toBe("string")
  expect(readCity("u1")).toEqual(before)
  expect(fakeDb.writesTo("cities/u1")).toEqual([])
  expect(fakeDb.transactionStats.attempts).toBe(0)
  return res
}

describe("KD-07..KD-10 corrigidos (promovidos de tests/regression/pending)", () => {
  it("VAL-I-01 (KD-07): BUILD com buildingType inexistente → 400 controlado, sem débito", async () => {
    const res = await expectRejectedWithoutSideEffects({ type: "BUILD", buildingType: "UFO", x: 3, z: 4, rotation: 0 })
    expect(res.body.message).toBe("Tipo de construção inválido.")
  })

  it("VAL-I-02 (KD-08): coordenadas string são rejeitadas e nada é persistido (sem sobreposição)", async () => {
    const res = await expectRejectedWithoutSideEffects({ type: "BUILD", buildingType: "SHOP", x: "3", z: "3", rotation: 0 })
    expect(res.body.message).toBe("Coordenada inválida (x).")
  })

  it("VAL-I-03 (KD-09): corpo não-JSON → 400 'Requisição inválida.'", async () => {
    const { authorization } = seedCity("u1")
    const res = await postRawAction(authorization, "{nao-json")
    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ success: false, message: "Requisição inválida." })
    expect(fakeDb.writesTo("cities/u1")).toEqual([])
  })

  it("VAL-I-04 (KD-10): ação sem cidade criada → 404 CITY_NOT_CREATED, sem criar documento", async () => {
    const { authorization } = registerTestUser("sem-cidade")
    const res = await postAction(authorization, { type: "SYNC_TIME_STAGE" })
    expect(res.status).toBe(404)
    expect(res.body.message).toBe("CITY_NOT_CREATED")
    expect(fakeDb.read("cities/sem-cidade")).toBeUndefined()
  })
})

describe("coordenadas, tipos e rotação (casos inválidos, maliciosos e de fronteira)", () => {
  it.each([
    ["x decimal", { type: "BUILD", buildingType: "HOUSE", x: 3.5, z: 4, rotation: 0 }],
    ["z nulo", { type: "BUILD", buildingType: "HOUSE", x: 3, z: null, rotation: 0 }],
    ["x booleano", { type: "BUILD", buildingType: "HOUSE", x: true, z: 4, rotation: 0 }],
    ["x objeto (injeção)", { type: "BUILD", buildingType: "HOUSE", x: { $gt: 0 }, z: 4, rotation: 0 }],
    ["x gigante", { type: "BUILD", buildingType: "HOUSE", x: 1e12, z: 4, rotation: 0 }],
    ["rotação 4", { type: "BUILD", buildingType: "HOUSE", x: 3, z: 4, rotation: 4 }],
    ["rotação ausente", { type: "BUILD", buildingType: "HOUSE", x: 3, z: 4 }],
    ["rotação decimal", { type: "BUILD", buildingType: "HOUSE", x: 3, z: 4, rotation: 1.5 }],
    ["buildingType '__proto__'", { type: "BUILD", buildingType: "__proto__", x: 3, z: 4, rotation: 0 }],
    ["buildingType 'toString'", { type: "BUILD", buildingType: "toString", x: 3, z: 4, rotation: 0 }],
    ["buildingType numérico", { type: "BUILD", buildingType: 7, x: 3, z: 4, rotation: 0 }],
    ["DEMOLISH com buildingType inválido", { type: "DEMOLISH", x: 3, z: 3, buildingType: "UFO" }],
    ["MOVE com destino string", { type: "MOVE", x: 3, z: 3, toX: "7", toZ: 7, rotation: 0 }],
    ["ROTATE com rotação string", { type: "ROTATE", x: 3, z: 3, rotation: "1" }],
    ["OCCUPY sem coordenadas", { type: "OCCUPY" }],
    ["VACATE com x NaN-like", { type: "VACATE", x: "NaN", z: 3 }],
    ["CLOSE com x array", { type: "CLOSE", x: [3], z: 3 }],
    ["OPEN com z negativo decimal", { type: "OPEN", x: 3, z: -0.5 }],
  ])("VAL-I-05: %s → 400 sem efeitos colaterais", async (_label, payload) => {
    await expectRejectedWithoutSideEffects(payload)
  })

  it("VAL-I-06: Infinity via JSON (1e999) é rejeitado como coordenada inválida", async () => {
    const { authorization } = seedCity("u1", { money: 1000 })
    const res = await postRawAction(authorization, '{"type":"BUILD","buildingType":"HOUSE","x":1e999,"z":4,"rotation":0}')
    expect(res.status).toBe(400)
    expect(readCity("u1")!.money).toBe(1000)
  })

  it("VAL-I-07: fronteira do grid — (0,0) e (31,31) passam pela validação; (-1,0) e (32,0) seguem a regra de jogo sem débito", async () => {
    const { authorization } = seedCity("u1", { money: 1000 })
    expect((await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 0, z: 0, rotation: 3 })).body.success).toBe(true)
    expect((await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: GRID_SIZE - 1, z: GRID_SIZE - 1, rotation: 0 })).body.success).toBe(true)
    for (const [x, z] of [[-1, 0], [GRID_SIZE, 0]]) {
      const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x, z, rotation: 0 })
      expect(res.status).toBe(200)
      expect(res.body).toMatchObject({ success: false, message: "Não é possível construir aqui." })
    }
    expect(readCity("u1")!.buildings).toHaveLength(2)
    expect(readCity("u1")!.money).toBe(800)
  })

  it("VAL-I-08: campos extras no payload são ignorados (não chegam ao documento)", async () => {
    const { authorization } = seedCity("u1", { money: 1000 })
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 4, rotation: 0, cost: 0, money: 999999, id: "forjado" })
    expect(res.body.success).toBe(true)
    const stored = readCity("u1")!
    expect(stored.money).toBe(900)
    expect(stored.buildings[0].id).not.toBe("forjado")
    expect(Object.keys(stored.buildings[0])).not.toContain("cost")
  })
})

describe("terreno, cidadãos, regiões e nome", () => {
  it.each([
    ["terreno desconhecido", { type: "SET_TERRAIN", x: 1, z: 1, terrain: "LAVA" }],
    ["lote sem lista", { type: "SET_TERRAIN_BATCH", tiles: "1,1", terrain: "SAND" }],
    ["lote vazio", { type: "SET_TERRAIN_BATCH", tiles: [], terrain: "SAND" }],
    ["lote acima do grid inteiro", { type: "SET_TERRAIN_BATCH", tiles: Array.from({ length: GRID_SIZE * GRID_SIZE + 1 }, (_, i) => ({ x: i % GRID_SIZE, z: 0 })), terrain: "SAND" }],
    ["tile do lote com coordenada string", { type: "SET_TERRAIN_BATCH", tiles: [{ x: "1", z: 1 }], terrain: "SAND" }],
    ["citizenId objeto", { type: "ARRIVE_WORK", citizenId: { $ne: null } }],
    ["citizenId com barra", { type: "ARRIVE_HOME", citizenId: "../users/u2" }],
    ["regionId ausente", { type: "DELETE_REGION" }],
    ["nome da cidade numérico", { type: "RENAME_CITY", name: 42 }],
    ["nome da cidade enorme", { type: "RENAME_CITY", name: "x".repeat(201) }],
  ])("VAL-I-09: %s → 400 sem efeitos colaterais", async (_label, payload) => {
    await expectRejectedWithoutSideEffects(payload)
  })

  it("VAL-I-10: SET_TERRAIN_BATCH com tiles duplicados conta cada tile uma vez", async () => {
    const { authorization } = seedCity("u1")
    const res = await postAction(authorization, { type: "SET_TERRAIN_BATCH", tiles: [{ x: 1, z: 1 }, { x: 1, z: 1 }, { x: 2, z: 1 }], terrain: "SAND" })
    expect(res.body).toMatchObject({ success: true, message: "2 tiles alterados." })
  })
})

describe("KD-11 corrigido — DEMARCATE_REGION", () => {
  const valid = { id: "r1", name: "Centro", zone: "RESIDENTIAL", citizenClass: "MIDDLE", tiles: [{ x: 1, z: 1 }], taxRate: 12, createdAt: new Date(T0).toISOString() }

  it("VAL-I-11 (KD-11): tiles fora do grid ou alíquota fora de 0–100 (TAX_RATE_LIMITS.regional) são rejeitados", async () => {
    await expectRejectedWithoutSideEffects({ type: "DEMARCATE_REGION", region: { ...valid, tiles: [{ x: 99, z: -5 }] } })
    fakeDb.reset()
    await expectRejectedWithoutSideEffects({ type: "DEMARCATE_REGION", region: { ...valid, taxRate: 999 } })
    fakeDb.reset()
    await expectRejectedWithoutSideEffects({ type: "DEMARCATE_REGION", region: { ...valid, taxRate: 100.01 } })
  })

  it.each([
    ["alíquota -1", { taxRate: -1 }],
    ["alíquota string", { taxRate: "10" }],
    ["zona desconhecida", { zone: "SPACEPORT" }],
    ["classe desconhecida", { citizenClass: "ROYAL" }],
    ["id com caracteres de caminho", { id: "../../x" }],
    ["id vazio", { id: "" }],
    ["nome em branco", { name: "   " }],
    ["nome não-string", { name: ["Centro"] }],
    ["tiles vazio", { tiles: [] }],
    ["tile decimal", { tiles: [{ x: 1.2, z: 1 }] }],
    ["createdAt objeto", { createdAt: { seconds: 1 } }],
  ])("VAL-I-12: região com %s → 400 sem efeitos colaterais", async (_label, patch) => {
    await expectRejectedWithoutSideEffects({ type: "DEMARCATE_REGION", region: { ...valid, ...patch } })
  })

  it("VAL-I-13: fronteira — alíquota 0, 50 e 100 e tiles nos cantos (0,0)/(31,31) são aceitos; campos extras não são persistidos", async () => {
    const { authorization } = seedCity("u1")
    for (const [id, taxRate] of [["r0", 0], ["r50", 50], ["r100", 100]] as const) {
      const res = await postAction(authorization, { type: "DEMARCATE_REGION", region: { ...valid, id, taxRate, tiles: [{ x: 0, z: 0 }, { x: GRID_SIZE - 1, z: GRID_SIZE - 1 }], isAdmin: true } })
      expect(res.body.success).toBe(true)
    }
    const regions = readCity("u1")!.regions
    expect(regions.map((item) => item.taxRate)).toEqual([0, 50, 100])
    expect(Object.keys(regions[0]).sort()).toEqual(["citizenClass", "createdAt", "id", "name", "taxRate", "tiles", "zone"])
  })

  it("VAL-I-14: tiles duplicados na região são gravados uma vez", async () => {
    const { authorization } = seedCity("u1")
    await postAction(authorization, { type: "DEMARCATE_REGION", region: { ...valid, tiles: [{ x: 1, z: 1 }, { x: 1, z: 1 }] } })
    expect(readCity("u1")!.regions[0].tiles).toEqual([{ x: 1, z: 1 }])
  })
})

describe("SET_POLICY — valores financeiros, alíquotas e verbas", () => {
  it.each([
    ["política ausente", undefined],
    ["política string", "liberal"],
    ["alíquota de classe string", { ...clonePolicy(), classTaxRates: { LOW: "10", MIDDLE: 10, HIGH: 10 } }],
    ["imposto seletivo nulo", { ...clonePolicy(), selectiveTaxes: { consumption: null, energy: 0, water: 0, fuel: 0 } }],
    ["verba de serviço objeto", { ...clonePolicy(), services: { ...clonePolicy().services, health: { level: 3 } } }],
    ["utilityFunding não-objeto", { ...clonePolicy(), utilityFunding: 3 }],
    ["salário acima do teto", { ...clonePolicy(), prices: { ...clonePolicy().prices, salary: { LOW: 1e7, MIDDLE: 10, HIGH: 10 } } }],
    ["aluguel string", { ...clonePolicy(), prices: { ...clonePolicy().prices, rent: { LOW: "1", MIDDLE: 1, HIGH: 1 } } }],
    ["modelo econômico desconhecido", { ...clonePolicy(), economicModel: "ANARCHY" }],
    ["ideologia desconhecida", { ...clonePolicy(), ideology: 1 }],
  ])("VAL-I-15: %s → 400 sem alterar a política nem o caixa", async (_label, policy) => {
    await expectRejectedWithoutSideEffects({ type: "SET_POLICY", policy })
  })

  it("VAL-I-16: Infinity/NaN não chegam ao documento (1e999 no JSON vira Infinity → 400)", async () => {
    const { authorization } = seedCity("u1")
    const before = structuredClone(readCity("u1"))
    const body = JSON.stringify({ type: "SET_POLICY", policy: clonePolicy() }).replace('"LOW":', '"LOW":1e999,"_x":')
    const res = await postRawAction(authorization, body)
    expect(res.status).toBe(400)
    expect(readCity("u1")).toEqual(before)
  })

  it("VAL-I-17: valores válidos fora da faixa continuam normalizados pelo servidor (regra atual POL-I-02)", async () => {
    const { authorization } = seedCity("u1")
    // Retificação da Sprint 01: faixa 0–100 (TAX_RATE_LIMITS); 70% é válido e preservado.
    const policy = { ...clonePolicy(), classTaxRates: { LOW: -5, MIDDLE: 170, HIGH: 70.4 } }
    const res = await postAction(authorization, { type: "SET_POLICY", policy })
    expect(res.status).toBe(200)
    expect(readCity("u1")!.policy.classTaxRates).toEqual({ LOW: 0, MIDDLE: 100, HIGH: 70 })
  })
})

describe("criação de cidade e perfil (KD-18)", () => {
  it("VAL-I-18 (KD-18): displayName não-string → 400 'Nome inválido.' e nada é gravado", async () => {
    const { authorization } = registerTestUser("p1")
    const res = await postProfile(authorization, { displayName: { $gt: "" } })
    expect(res.status).toBe(400)
    expect(res.body.message).toBe("Nome inválido.")
    expect(fakeDb.read("users/p1")).toBeUndefined()
  })

  it.each([
    ["corpo nulo", null],
    ["corpo array", ["Nome"]],
    ["nome curto", { displayName: "A" }],
    ["nome longo", { displayName: "x".repeat(41) }],
    ["nome numérico", { displayName: 12345 }],
  ])("VAL-I-19: perfil com %s → 400 sem escrita", async (_label, body) => {
    const { authorization } = registerTestUser("p1")
    expect((await postProfile(authorization, body)).status).toBe(400)
    expect(fakeDb.read("users/p1")).toBeUndefined()
  })

  it.each([
    ["nome numérico", { name: 123, economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" }],
    ["ideologia objeto", { name: "Vila", economicModel: "SOCIAL_MARKET", ideology: { x: 1 } }],
    ["corpo nulo", null],
  ])("VAL-I-20: criação de cidade com %s → 400 (antes: 500) e nenhum documento criado", async (_label, body) => {
    const { authorization } = registerTestUser("c1")
    const res = await createCity(authorization, body)
    expect(res.status).toBe(400)
    expect(fakeDb.read("cities/c1")).toBeUndefined()
  })

  it.each([
    ["JSON truncado", '{"name":"Vila"'],
    ["texto puro", "nome=Vila"],
    ["vazio", ""],
  ])("VAL-I-21: criação de cidade com corpo não-JSON (%s) → 400 e nenhum documento criado", async (_label, raw) => {
    const { authorization } = registerTestUser("c1")
    const res = await postRawCreateCity(authorization, raw)
    expect(res.status).toBe(400)
    expect(res.body.message).toBe("Requisição inválida.")
    expect(fakeDb.read("cities/c1")).toBeUndefined()
    expect(fakeDb.read("users/c1")).toBeUndefined()
  })
})
