import { beforeEach, describe, expect, it } from "vitest"
import { postAction } from "../support/api"
import { fakeDb } from "../support/firebaseAdminFake"
import { freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { EDGE_ROAD, building, citizen, familyTownBuildings, road, terrainOverrides } from "../fixtures/cities"
import { getBuilding } from "@/lib/game/buildings"
import type { Building } from "@/types/city"

// Matriz: Grid e construção (GRD-I-xx), Vias/pontes (VIA-I-xx) — servidor real.

beforeEach(() => {
  freezeTime(T0)
  seedMathRandom(11)
})

const at = (list: Building[], x: number, z: number) => list.filter((item) => item.x === x && item.z === z)

describe("BUILD", () => {
  it("GRD-I-01: construção válida debita o custo uma única vez e persiste", async () => {
    const { authorization } = seedCity("u1", { money: 1000 })
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 2 })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ success: true, message: "Casa construída." })
    expect(res.body.state.money).toBe(1000 - getBuilding("HOUSE").cost)
    const stored = readCity("u1")!
    expect(stored.money).toBe(900)
    expect(at(stored.buildings, 3, 3)).toEqual([
      expect.objectContaining({ type: "HOUSE", rotation: 2, level: 1, occupied: false, closed: false, id: expect.stringMatching(/^b_/) }),
    ])
  })

  it("GRD-I-02: estrada nova nasce com manutenção REGULAR e desgaste 0", async () => {
    const { authorization } = seedCity("u1")
    await postAction(authorization, { type: "BUILD", buildingType: "ROAD", x: 0, z: 0, rotation: 0 })
    expect(at(readCity("u1")!.buildings, 0, 0)[0].maintenance).toEqual({
      status: "REGULAR", wear: 0, degradationRate: 0.02, lastMaintainedAt: new Date(T0).toISOString(),
    })
  })

  it("GRD-I-03: dinheiro insuficiente rejeita sem débito e sem alterar construções", async () => {
    const { authorization } = seedCity("u1", { money: 99 })
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 })
    expect(res.body).toMatchObject({ success: false, message: "Dinheiro insuficiente." })
    expect(readCity("u1")).toMatchObject({ money: 99, buildings: [] })
    expect(fakeDb.writesTo("cities/u1")).toEqual([])
  })

  it.each([
    ["água", 4, 4],
    ["rocha", 5, 5],
    ["fora do grid (x=-1)", -1, 0],
    ["fora do grid (z=32)", 0, 32],
  ])("GRD-I-04: rejeita tile inválido — %s — sem débito", async (_label, x, z) => {
    const { authorization } = seedCity("u1", { terrainOverrides: terrainOverrides({ "4:4": "WATER", "5:5": "ROCK" }) })
    const res = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x, z, rotation: 0 })
    expect(res.body).toMatchObject({ success: false, message: "Não é possível construir aqui." })
    expect(readCity("u1")).toMatchObject({ money: 5000, buildings: [] })
  })

  it("GRD-I-05: tile ocupado é rejeitado; repetir o mesmo BUILD não debita de novo", async () => {
    const { authorization } = seedCity("u1")
    await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 })
    const repeat = await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 3, z: 3, rotation: 0 })
    expect(repeat.body.success).toBe(false)
    expect(readCity("u1")!.money).toBe(4900)
    expect(at(readCity("u1")!.buildings, 3, 3)).toHaveLength(1)
  })

  it("GRD-I-06: redes compartilham o tile da estrada; fora da estrada ou duplicadas são rejeitadas", async () => {
    const { authorization } = seedCity("u1", { buildings: [road(2, 2)] })
    expect((await postAction(authorization, { type: "BUILD", buildingType: "ELECTRIC_GRID", x: 2, z: 2, rotation: 0 })).body.success).toBe(true)
    expect((await postAction(authorization, { type: "BUILD", buildingType: "SEWER_NETWORK", x: 2, z: 2, rotation: 0 })).body.success).toBe(true)
    expect((await postAction(authorization, { type: "BUILD", buildingType: "ELECTRIC_GRID", x: 2, z: 2, rotation: 0 })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "BUILD", buildingType: "ELECTRIC_GRID", x: 8, z: 8, rotation: 0 })).body.success).toBe(false)
    const stored = readCity("u1")!
    expect(at(stored.buildings, 2, 2).map((item) => item.type).sort()).toEqual(["ELECTRIC_GRID", "ROAD", "SEWER_NETWORK"])
    expect(stored.money).toBe(5000 - getBuilding("ELECTRIC_GRID").cost - getBuilding("SEWER_NETWORK").cost)
  })

  it("VIA-I-01: ponte exige água (no tile ou vizinha) e estrada vizinha", async () => {
    const { authorization } = seedCity("u1", {
      buildings: [road(9, 9)],
      terrainOverrides: terrainOverrides({ "10:9": "WATER", "20:20": "WATER" }),
    })
    expect((await postAction(authorization, { type: "BUILD", buildingType: "BRIDGE", x: 20, z: 20, rotation: 0 })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "BUILD", buildingType: "BRIDGE", x: 15, z: 15, rotation: 0 })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "BUILD", buildingType: "BRIDGE", x: 10, z: 9, rotation: 1 })).body.success).toBe(true)
    expect(at(readCity("u1")!.buildings, 10, 9)[0]).toMatchObject({ type: "BRIDGE", maintenance: { status: "REGULAR" } })
  })
})

describe("DEMOLISH", () => {
  it("GRD-I-07: demolir devolve 25% do custo (arredondado para baixo)", async () => {
    const { authorization } = seedCity("u1", { money: 0, buildings: [building("SHOP", 3, 3)] })
    const res = await postAction(authorization, { type: "DEMOLISH", x: 3, z: 3 })
    expect(res.body.success).toBe(true)
    expect(readCity("u1")).toMatchObject({ money: Math.floor(getBuilding("SHOP").cost * 0.25), buildings: [] })
  })

  it("GRD-I-08: demolir estrada remove as redes do tile e reembolsa cada uma", async () => {
    const { authorization } = seedCity("u1", {
      money: 0,
      buildings: [road(2, 2), building("ELECTRIC_GRID", 2, 2), building("SEWER_NETWORK", 2, 2), road(3, 2)],
    })
    await postAction(authorization, { type: "DEMOLISH", x: 2, z: 2 })
    const stored = readCity("u1")!
    expect(at(stored.buildings, 2, 2)).toEqual([])
    expect(at(stored.buildings, 3, 2)).toHaveLength(1)
    expect(stored.money).toBe(Math.floor(10 * 0.25) + Math.floor(80 * 0.25) + Math.floor(90 * 0.25))
  })

  it("GRD-I-09: demolir apenas a rede (buildingType) preserva a estrada", async () => {
    const { authorization } = seedCity("u1", { buildings: [road(2, 2), building("ELECTRIC_GRID", 2, 2)] })
    await postAction(authorization, { type: "DEMOLISH", x: 2, z: 2, buildingType: "ELECTRIC_GRID" })
    expect(at(readCity("u1")!.buildings, 2, 2).map((item) => item.type)).toEqual(["ROAD"])
  })

  it("GRD-I-10: tile vazio é rejeitado sem alterar o tesouro", async () => {
    const { authorization } = seedCity("u1")
    expect((await postAction(authorization, { type: "DEMOLISH", x: 7, z: 7 })).body).toMatchObject({ success: false, message: "Nada para demolir aqui." })
    expect(readCity("u1")!.money).toBe(5000)
  })

  it("GRD-I-11: demolir o local de trabalho desfaz o vínculo de emprego (vínculos preservados/coerentes)", async () => {
    const buildings = familyTownBuildings({ occupied: true })
    const worker = citizen("c1", "fx_house_5_11", { employed: true, workplaceBuildingId: "fx_shop_6_11" })
    const { authorization } = seedCity("u1", { buildings, citizens: [worker] })
    await postAction(authorization, { type: "DEMOLISH", x: 6, z: 11 })
    const [stored] = readCity("u1")!.citizens
    // A loja saiu; o cidadão é realocado para outro empregador existente (usina).
    expect(stored.homeBuildingId).toBe("fx_house_5_11")
    expect(stored.workplaceBuildingId).not.toBe("fx_shop_6_11")
    expect(readCity("u1")!.buildings.some((item) => item.id === stored.workplaceBuildingId)).toBe(true)
  })
})

describe("MOVE / ROTATE", () => {
  it("GRD-I-12: mover para tile livre preserva id e normaliza rotação", async () => {
    const { authorization } = seedCity("u1", { buildings: [building("HOUSE", 3, 3)] })
    const res = await postAction(authorization, { type: "MOVE", x: 3, z: 3, toX: 6, toZ: 6, rotation: 7 })
    expect(res.body.success).toBe(true)
    expect(readCity("u1")!.buildings).toEqual([expect.objectContaining({ id: "fx_house_3_3", x: 6, z: 6, rotation: 3 })])
  })

  it("GRD-I-13: mover para tile ocupado, fora do grid ou mover estrada é rejeitado", async () => {
    const { authorization } = seedCity("u1", { buildings: [building("HOUSE", 3, 3), building("SHOP", 4, 4), road(1, 1)] })
    expect((await postAction(authorization, { type: "MOVE", x: 3, z: 3, toX: 4, toZ: 4, rotation: 0 })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "MOVE", x: 3, z: 3, toX: 40, toZ: 4, rotation: 0 })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "MOVE", x: 1, z: 1, toX: 9, toZ: 9, rotation: 0 })).body.success).toBe(false)
    expect(readCity("u1")!.buildings.map((item) => [item.x, item.z])).toEqual([[3, 3], [4, 4], [1, 1]])
  })

  it("GRD-I-14: ROTATE normaliza rotação para 0..3 (inclusive negativos)", async () => {
    const { authorization } = seedCity("u1", { buildings: [building("HOUSE", 3, 3)] })
    await postAction(authorization, { type: "ROTATE", x: 3, z: 3, rotation: -1 })
    expect(readCity("u1")!.buildings[0].rotation).toBe(3)
    await postAction(authorization, { type: "ROTATE", x: 3, z: 3, rotation: 5 })
    expect(readCity("u1")!.buildings[0].rotation).toBe(1)
  })
})

describe("SET_TERRAIN / SET_TERRAIN_BATCH", () => {
  it("GRD-I-15: altera terreno em lote quando não há construções", async () => {
    const { authorization } = seedCity("u1")
    const res = await postAction(authorization, { type: "SET_TERRAIN_BATCH", tiles: [{ x: 1, z: 1 }, { x: 1, z: 2 }], terrain: "WATER" })
    expect(res.body).toMatchObject({ success: true, message: "2 tiles alterados." })
    expect(readCity("u1")!.terrainOverrides).toMatchObject({ "1:1": "WATER", "1:2": "WATER" })
  })

  it("GRD-I-16: rejeita terreno inválido, tile com construção, lote vazio e lote > 900", async () => {
    const { authorization } = seedCity("u1", { buildings: EDGE_ROAD() })
    expect((await postAction(authorization, { type: "SET_TERRAIN", x: 1, z: 1, terrain: "LAVA" })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "SET_TERRAIN", x: 3, z: 10, terrain: "WATER" })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "SET_TERRAIN_BATCH", tiles: [], terrain: "SAND" })).body.success).toBe(false)
    const tooMany = Array.from({ length: 901 }, (_, i) => ({ x: i % 30, z: Math.floor(i / 30) }))
    expect((await postAction(authorization, { type: "SET_TERRAIN_BATCH", tiles: tooMany, terrain: "SAND" })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "SET_TERRAIN", x: 99, z: 1, terrain: "SAND" })).body.success).toBe(false)
    expect(fakeDb.writesTo("cities/u1")).toEqual([])
  })
})

describe("ações diversas", () => {
  it("API-I-01: RENAME_CITY corta em 40 caracteres e rejeita nome vazio", async () => {
    const { authorization } = seedCity("u1")
    expect((await postAction(authorization, { type: "RENAME_CITY", name: "   " })).body.success).toBe(false)
    await postAction(authorization, { type: "RENAME_CITY", name: ` ${"N".repeat(50)} ` })
    expect(readCity("u1")!.name).toBe("N".repeat(40))
  })

  it("API-I-02: ação desconhecida é rejeitada (success:false) sem escrita", async () => {
    const { authorization } = seedCity("u1")
    const res = await postAction(authorization, { type: "FLY_TO_MOON" })
    expect(res).toMatchObject({ status: 200, body: { success: false, message: "Ação desconhecida." } })
    expect(fakeDb.writesTo("cities/u1")).toEqual([])
  })
})
