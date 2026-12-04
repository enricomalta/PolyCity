import { beforeEach, describe, expect, it } from "vitest"
import { postAction } from "../support/api"
import { freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { building } from "../fixtures/cities"

// Matriz: API/persistência — ações malformadas (API-M-xx).
// Aqui ficam apenas casos que JÁ são tratados de forma controlada. Payloads
// que derrubam a rota (500) estão em tests/regression/pending (KD-07..KD-10, KD-18).

beforeEach(() => {
  seedMathRandom(5)
  freezeTime(T0)
})

describe("ações malformadas tratadas sem efeitos colaterais", () => {
  it.each([
    ["objeto vazio", {}],
    ["type numérico", { type: 42 }],
    ["type inexistente", { type: "DROP_DATABASE" }],
    ["array", [{ type: "BUILD" }]],
  ])("API-M-01: %s → 200 success:false 'Ação desconhecida.' e documento intacto", async (_label, payload) => {
    const { authorization } = seedCity("u1", { money: 777 })
    const before = structuredClone(readCity("u1"))
    const res = await postAction(authorization, payload)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ success: false, message: "Ação desconhecida." })
    expect(readCity("u1")).toEqual(before)
  })

  it("API-M-02: BUILD sem coordenadas é recusado sem debitar", async () => {
    const { authorization } = seedCity("u1", { money: 777 })
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE" })
    expect(res.body.success).toBe(false)
    expect(readCity("u1")!.money).toBe(777)
    expect(readCity("u1")!.buildings).toHaveLength(0)
  })

  it("API-M-03: DEMOLISH/MOVE em tile vazio são recusados sem alterar o documento", async () => {
    const { authorization } = seedCity("u1", { buildings: [building("HOUSE", 3, 3)] })
    const before = structuredClone(readCity("u1"))
    expect((await postAction(authorization, { type: "DEMOLISH", x: 9, z: 9 })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "MOVE", x: 9, z: 9, toX: 1, toZ: 1, rotation: 0 })).body.success).toBe(false)
    expect(readCity("u1")).toEqual(before)
  })

  it("API-M-04: BUILD sem dinheiro suficiente é recusado", async () => {
    const { authorization } = seedCity("u1", { money: 1 })
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 })
    expect(res.body.success).toBe(false)
    expect(readCity("u1")!.buildings).toHaveLength(0)
  })
})
