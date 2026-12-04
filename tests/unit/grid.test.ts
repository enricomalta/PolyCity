import { describe, expect, it } from "vitest"
import { applyOccupancy, canPlace, generateTerrain, isInBounds } from "@/lib/game/grid"
import { GRID_SIZE, tileToWorld } from "@/lib/game/constants"
import { building, road } from "../fixtures/cities"

// Matriz: Grid e construção — parte pura (GRD-xx).

describe("generateTerrain", () => {
  it("GRD-01: mesma seed reproduz exatamente o mesmo mapa (determinismo)", () => {
    expect(generateTerrain(987654)).toEqual(generateTerrain(987654))
  })

  it("GRD-02: seeds diferentes produzem mapas diferentes", () => {
    const a = generateTerrain(1).flat().map((tile) => tile.terrain).join()
    const b = generateTerrain(2).flat().map((tile) => tile.terrain).join()
    expect(a).not.toBe(b)
  })

  it("GRD-03: grid 32×32, coordenadas coerentes e tipos válidos", () => {
    const tiles = generateTerrain(42)
    expect(tiles).toHaveLength(GRID_SIZE)
    for (let x = 0; x < GRID_SIZE; x++) {
      expect(tiles[x]).toHaveLength(GRID_SIZE)
      for (let z = 0; z < GRID_SIZE; z++) {
        expect(tiles[x][z].x).toBe(x)
        expect(tiles[x][z].z).toBe(z)
        expect(["GRASS", "WATER", "ROCK", "FOREST", "SAND"]).toContain(tiles[x][z].terrain)
        expect(tiles[x][z].occupiedBy).toBeNull()
      }
    }
  })
})

describe("isInBounds / tileToWorld", () => {
  it.each([
    [0, 0, true],
    [31, 31, true],
    [-1, 0, false],
    [0, -1, false],
    [32, 0, false],
    [0, 32, false],
  ])("GRD-04: (%i,%i) dentro do grid = %s", (x, z, expected) => {
    expect(isInBounds(x, z)).toBe(expected)
  })

  it("GRD-05: tileToWorld centraliza o grid na origem", () => {
    expect(tileToWorld(0)).toBe(-15.5)
    expect(tileToWorld(31)).toBe(15.5)
  })
})

describe("applyOccupancy / canPlace", () => {
  const base = () => generateTerrain(7).map((row) => row.map((tile) => ({ ...tile, terrain: "GRASS" as const })))

  it("GRD-06: ocupação vem da lista autoritativa de construções", () => {
    const tiles = applyOccupancy(base(), [building("HOUSE", 3, 4)])
    expect(tiles[3][4].occupiedBy).toBe("fx_house_3_4")
    expect(tiles[4][3].occupiedBy).toBeNull()
  })

  it("GRD-07: redes (ELECTRIC_GRID/SEWER_NETWORK) não sobrescrevem a estrada do mesmo tile", () => {
    const tiles = applyOccupancy(base(), [road(2, 2), building("ELECTRIC_GRID", 2, 2), building("SEWER_NETWORK", 2, 2)])
    expect(tiles[2][2].occupiedBy).toBe("fx_road_2_2")
  })

  it("GRD-08: construções fora do grid são ignoradas sem lançar erro", () => {
    expect(() => applyOccupancy(base(), [building("HOUSE", -1, 40)])).not.toThrow()
  })

  it("GRD-09: applyOccupancy não muta o grid de entrada", () => {
    const input = base()
    applyOccupancy(input, [building("HOUSE", 1, 1)])
    expect(input[1][1].occupiedBy).toBeNull()
  })

  it("GRD-10: canPlace rejeita água, rocha, tile ocupado e tile inexistente", () => {
    expect(canPlace(undefined)).toBe(false)
    expect(canPlace({ x: 0, z: 0, terrain: "WATER", occupiedBy: null })).toBe(false)
    expect(canPlace({ x: 0, z: 0, terrain: "ROCK", occupiedBy: null })).toBe(false)
    expect(canPlace({ x: 0, z: 0, terrain: "GRASS", occupiedBy: "b1" })).toBe(false)
    for (const terrain of ["GRASS", "FOREST", "SAND"] as const) {
      expect(canPlace({ x: 0, z: 0, terrain, occupiedBy: null })).toBe(true)
    }
  })
})
