import { beforeEach, describe, expect, it } from "vitest"
import { getCity, postAction } from "../../support/api"
import { fakeDb, registerTestUser } from "../../support/firebaseAdminFake"
import { REAL_DAY, freezeTime, T0 } from "../../support/clock"
import { seedMathRandom } from "../../support/rng"
import { readCity, seedCity } from "../../support/seed"
import { building, citizen, cityDoc, road, terrainOverrides } from "../../fixtures/cities"

// Defeitos conhecidos no servidor/rotas. Ver tests/regression/pending/README.md.
// Sprint 00.1: KD-05, KD-07..KD-11, KD-17, KD-18 e KD-20 foram corrigidos e
// promovidos para tests/integration (concurrency, validation, profile).

beforeEach(() => {
  seedMathRandom(13)
})

const freshRoad = () => road(3, 3, { maintenance: { status: "REGULAR", wear: 0, degradationRate: 0.02, lastMaintainedAt: new Date(T0).toISOString() } })

describe("KD-06 — desgaste das vias depende do padrão de acesso (GET degrada, ações não) · Sprint 07", () => {
  async function wearAfter(pattern: "get-only" | "action-then-get") {
    const clock = freezeTime(T0)
    const { authorization } = seedCity(`u-${pattern}`, { buildings: [freshRoad()] })
    if (pattern === "action-then-get") {
      clock.set(T0 + 10 * REAL_DAY)
      await postAction(authorization, { type: "RENAME_CITY", name: "Qualquer" })
    }
    clock.set(T0 + 20 * REAL_DAY)
    await getCity(authorization)
    return readCity(`u-${pattern}`)!.buildings[0].maintenance!.wear
  }

  it("KD-06 evidência: com uma ação no dia 10 o desgaste no dia 20 é 20, sem ela é 40", async () => {
    expect(await wearAfter("get-only")).toBeCloseTo(40, 6)
    expect(await wearAfter("action-then-get")).toBeCloseTo(20, 6)
  })

  it.fails("KD-06 regra desejada: o desgaste após o mesmo tempo independe de quantas ações/leituras houve", async () => {
    expect(await wearAfter("action-then-get")).toBeCloseTo(await wearAfter("get-only"), 6)
  })
})

describe("KD-12 — MOVE permite levar construção para água/rocha (BUILD proíbe) · Sprint 03", () => {
  async function moveIntoWater() {
    freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: [building("HOUSE", 3, 3)], terrainOverrides: terrainOverrides({ "6:6": "WATER" }) })
    return postAction(authorization, { type: "MOVE", x: 3, z: 3, toX: 6, toZ: 6, rotation: 0 })
  }

  it("KD-12 evidência", async () => {
    expect((await moveIntoWater()).body.success).toBe(true)
    expect(readCity("u1")!.buildings[0]).toMatchObject({ x: 6, z: 6 })
  })

  it.fails("KD-12 regra desejada: MOVE aplica as mesmas restrições de terreno do BUILD", async () => {
    expect((await moveIntoWater()).body.success).toBe(false)
  })
})

describe("KD-14 — save com política antiga (sem `prices`) e cidadãos quebra o carregamento · migração (Sprint 01)", () => {
  function seedLegacyPolicyCity() {
    freezeTime(T0)
    const user = registerTestUser("old")
    const doc = cityDoc("old", { citizens: [citizen("c1", "fx_house_5_11")] }) as unknown as Record<string, unknown>
    doc.policy = { taxRate: 8, services: { education: 1, health: 1, security: 1, prevention: 1, waste: 1, transit: 1, roads: 1, sewage: 1 } }
    fakeDb.seed("cities/old", doc)
    return user
  }

  it("KD-14 evidência: GET responde 500 (TypeError em policy.prices.salary)", async () => {
    const user = seedLegacyPolicyCity()
    expect((await getCity(user.authorization)).status).toBe(500)
  })

  it.fails("KD-14 regra desejada: carregamento aplica defaults explícitos e responde 200 sem perder dados", async () => {
    const user = seedLegacyPolicyCity()
    const res = await getCity(user.authorization)
    expect(res.status).toBe(200)
    expect(res.body.state.citizens).toHaveLength(1)
  })
})

describe("KD-19 — mensagem do MOVE com texto corrompido (U+FFFD) · Sprint 03", () => {
  async function moveFromEmptyTile() {
    freezeTime(T0)
    const { authorization } = seedCity("u1")
    return postAction(authorization, { type: "MOVE", x: 9, z: 9, toX: 1, toZ: 1, rotation: 0 })
  }

  it("KD-19 evidência: a mensagem contém o caractere de substituição U+FFFD", async () => {
    const res = await moveFromEmptyTile()
    expect(res.body.success).toBe(false)
    expect(res.body.message).toContain("\uFFFD")
  })

  it.fails("KD-19 regra desejada: 'Nenhuma construção encontrada aqui.' em UTF-8 correto", async () => {
    expect((await moveFromEmptyTile()).body.message).toBe("Nenhuma construção encontrada aqui.")
  })
})
