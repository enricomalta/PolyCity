import { beforeEach, describe, expect, it } from "vitest"
import { getCity, postAction } from "../support/api"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { citizen, cityDoc, legacyCityDoc } from "../fixtures/cities"
import { DEFAULT_POLICY } from "@/lib/game/economy"
import type { Building } from "@/types/city"

// Matriz: API/persistência (PER-xx) — recarga, save legado e formato persistido.

beforeEach(() => {
  freezeTime(T0)
  seedMathRandom(9)
})

describe("save legado", () => {
  it("PER-01: buildings em formato de mapa são normalizados para lista e persistidos, preservando IDs e coordenadas", async () => {
    const user = registerTestUser("old")
    const legacy = legacyCityDoc("old")
    fakeDb.seed("cities/old", legacy)
    const res = await getCity(user.authorization)
    expect(res.status).toBe(200)
    const stored = readCity<{ buildings: Building[]; citizens: unknown[]; clockStartedAt: number; money: number }>("old")!
    expect(Array.isArray(stored.buildings)).toBe(true)
    const originalIds = Object.keys(legacy.buildings).sort()
    expect(stored.buildings.map((item) => item.id).sort()).toEqual(originalIds)
    for (const item of stored.buildings) {
      const original = legacy.buildings[item.id as keyof typeof legacy.buildings]
      expect([item.x, item.z, item.type]).toEqual([original.x, original.z, original.type])
    }
    expect(stored.money).toBe(1234)
    expect(stored.clockStartedAt).toBe(T0)
  })

  it("PER-02: estradas legadas sem manutenção recebem o bloco padrão ao carregar", async () => {
    const user = registerTestUser("old")
    fakeDb.seed("cities/old", legacyCityDoc("old"))
    await getCity(user.authorization)
    // A persistência das estradas ocorre junto com outras mudanças; a resposta
    // já traz o bloco normalizado.
    const res = await getCity(user.authorization)
    const roads = res.body.state.buildings.filter((item) => item.type === "ROAD")
    expect(roads.length).toBeGreaterThan(0)
    for (const item of roads) expect(item.maintenance).toMatchObject({ status: "REGULAR", wear: 0, degradationRate: 0.02 })
  })

  it("PER-03: save legado aceita ações após a normalização", async () => {
    const user = registerTestUser("old")
    fakeDb.seed("cities/old", legacyCityDoc("old"))
    const res = await postAction(user.authorization, { type: "BUILD", buildingType: "PARK", x: 20, z: 20, rotation: 0 })
    expect(res.body.success).toBe(true)
    expect(readCity<{ money: number }>("old")!.money).toBe(1234 - 120)
  })
})

describe("recarga", () => {
  it("PER-04: dados de construção sobrevivem a uma nova leitura (reload)", async () => {
    const { authorization } = seedCity("u1")
    await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 1 })
    await postAction(authorization, { type: "RENAME_CITY", name: "Recarregada" })
    const reloaded = await getCity(authorization)
    expect(reloaded.body.city.name).toBe("Recarregada")
    expect(reloaded.body.state.buildings).toEqual([expect.objectContaining({ type: "HOUSE", x: 3, z: 3, rotation: 1 })])
    expect(reloaded.body.state.money).toBe(4900)
  })

  it("PER-05: o documento persistido nunca contém `undefined` (Firestore real rejeitaria)", async () => {
    // O FakeFirestore lança erro em qualquer `undefined`; este fluxo passa por
    // criação, construção, ocupação e demolição sem violar a regra.
    const { authorization } = seedCity("u1")
    for (const action of [
      { type: "BUILD", buildingType: "ROAD", x: 0, z: 10, rotation: 0 },
      { type: "BUILD", buildingType: "ROAD", x: 1, z: 10, rotation: 0 },
      { type: "BUILD", buildingType: "HOUSE", x: 1, z: 11, rotation: 0 },
      { type: "CLOSE", x: 1, z: 11 },
      { type: "OPEN", x: 1, z: 11 },
      { type: "DEMOLISH", x: 1, z: 11 },
    ]) {
      const res = await postAction(authorization, action)
      expect(res.status).toBe(200)
    }
  })
})

// KD-14 (promovido na Sprint 01 de tests/regression/pending/server.test.ts):
// save com política antiga (sem `prices`) e cidadãos respondia 500
// (TypeError em policy.prices.salary). Migração idempotente na leitura.
describe("migração da política (KD-14)", () => {
  function seedLegacyPolicyCity() {
    const user = registerTestUser("old")
    const doc = cityDoc("old", { citizens: [citizen("c1", "fx_house_5_11")] }) as unknown as Record<string, unknown>
    doc.policy = { taxRate: 8, services: { education: 1, health: 1, security: 1, prevention: 1, waste: 1, transit: 1, roads: 3, sewage: 1 } }
    fakeDb.seed("cities/old", doc)
    return user
  }

  it("PER-06: carregamento aplica defaults explícitos e responde 200 sem perder dados (KD-14)", async () => {
    const user = seedLegacyPolicyCity()
    const res = await getCity(user.authorization)
    expect(res.status).toBe(200)
    expect(res.body.state.citizens).toHaveLength(1)
    expect(res.body.state.policy.prices).toEqual(DEFAULT_POLICY.prices)
    // Os campos que existiam são preservados.
    expect(res.body.state.policy).toMatchObject({ taxRate: 8, services: { roads: 3 } })
    expect(readCity<{ policy: typeof DEFAULT_POLICY }>("old")!.policy.prices).toEqual(DEFAULT_POLICY.prices)
  })

  it("PER-07: migração é idempotente — segunda leitura não reescreve a política", async () => {
    const user = seedLegacyPolicyCity()
    await getCity(user.authorization)
    const policyWrites = () => fakeDb.writesTo("cities/old").filter((write) => JSON.stringify(write).includes("\"prices\"")).length
    const afterFirst = policyWrites()
    expect(afterFirst).toBeGreaterThan(0)
    await getCity(user.authorization)
    expect(policyWrites()).toBe(afterFirst)
  })

  it("PER-08: ação sobre save antigo também migra antes de agir (sem 500)", async () => {
    const user = seedLegacyPolicyCity()
    const res = await postAction(user.authorization, { type: "RENAME_CITY", name: "Migrada" })
    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(readCity<{ policy: typeof DEFAULT_POLICY }>("old")!.policy.prices).toEqual(DEFAULT_POLICY.prices)
  })
})
