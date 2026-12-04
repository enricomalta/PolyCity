import { describe, expect, it } from "vitest"
import { KNOWN_ACTION_TYPES, MAX_POLICY_MONEY, MAX_TILES_PER_ACTION, validateGameAction } from "@/lib/game/validation"
import { BUILDINGS } from "@/lib/game/buildings"
import { DEFAULT_POLICY } from "@/lib/game/economy"

// Matriz: validação estrutural pura (VAL-xx) — lib/game/validation.ts.

const kind = (input: unknown) => validateGameAction(input).kind

describe("validateGameAction", () => {
  it("VAL-01: corpo não-objeto ou type desconhecido → 'unknown' (contrato API-M-01 preservado)", () => {
    for (const input of [null, undefined, 1, "BUILD", [], [{ type: "BUILD" }], {}, { type: 42 }, { type: "DROP_DATABASE" }, { type: "constructor" }]) {
      expect(kind(input)).toBe("unknown")
    }
  })

  it("VAL-02: todos os tipos de construção do catálogo são aceitos em BUILD; nenhum outro", () => {
    for (const type of Object.keys(BUILDINGS)) {
      expect(kind({ type: "BUILD", buildingType: type, x: 1, z: 1, rotation: 0 })).toBe("valid")
    }
    for (const type of ["house", "UFO", "", "hasOwnProperty", "__proto__", "constructor"]) {
      expect(kind({ type: "BUILD", buildingType: type, x: 1, z: 1, rotation: 0 })).toBe("invalid")
    }
  })

  it("VAL-03: ação válida é reconstruída só com os campos do contrato (extras descartados)", () => {
    const result = validateGameAction({ type: "BUILD", buildingType: "HOUSE", x: 1, z: 2, rotation: 3, money: 1e9, __proto__: { admin: true } })
    expect(result).toEqual({ kind: "valid", action: { type: "BUILD", buildingType: "HOUSE", x: 1, z: 2, rotation: 3 } })
  })

  it("VAL-04: rotação de BUILD 0..3; ROTATE/MOVE aceitam inteiros normalizáveis (|r| ≤ 1000)", () => {
    expect(kind({ type: "BUILD", buildingType: "HOUSE", x: 1, z: 1, rotation: -1 })).toBe("invalid")
    expect(kind({ type: "ROTATE", x: 1, z: 1, rotation: 5 })).toBe("valid")
    expect(kind({ type: "ROTATE", x: 1, z: 1, rotation: -1000 })).toBe("valid")
    expect(kind({ type: "ROTATE", x: 1, z: 1, rotation: 1001 })).toBe("invalid")
    expect(kind({ type: "MOVE", x: 1, z: 1, toX: 2, toZ: 2, rotation: 0.5 })).toBe("invalid")
  })

  it("VAL-05: lotes de tiles — limite = grid inteiro; duplicatas removidas; região exige tiles dentro do grid", () => {
    const tiles = Array.from({ length: MAX_TILES_PER_ACTION }, (_, i) => ({ x: i % 32, z: Math.floor(i / 32) }))
    expect(kind({ type: "SET_TERRAIN_BATCH", tiles, terrain: "SAND" })).toBe("valid")
    expect(kind({ type: "SET_TERRAIN_BATCH", tiles: [...tiles, { x: 0, z: 0 }], terrain: "SAND" })).toBe("invalid")
    const dedup = validateGameAction({ type: "SET_TERRAIN_BATCH", tiles: [{ x: 1, z: 1 }, { x: 1, z: 1 }], terrain: "SAND" })
    expect(dedup.kind === "valid" && dedup.action.type === "SET_TERRAIN_BATCH" && dedup.action.tiles).toEqual([{ x: 1, z: 1 }])
    const region = { id: "r", name: "R", zone: "PARK", createdAt: "" }
    expect(kind({ type: "DEMARCATE_REGION", region: { ...region, tiles: [{ x: 31, z: 0 }] } })).toBe("valid")
    expect(kind({ type: "DEMARCATE_REGION", region: { ...region, tiles: [{ x: 32, z: 0 }] } })).toBe("invalid")
  })

  it("VAL-06: política — números finitos; teto monetário; enums conhecidos; DEFAULT_POLICY é válida", () => {
    expect(kind({ type: "SET_POLICY", policy: DEFAULT_POLICY })).toBe("valid")
    expect(kind({ type: "SET_POLICY", policy: {} })).toBe("valid") // parcial: regra atual (POL-I-04)
    const withSalary = (value: unknown) => ({ type: "SET_POLICY", policy: { prices: { salary: { LOW: value } } } })
    expect(kind(withSalary(MAX_POLICY_MONEY))).toBe("valid")
    expect(kind(withSalary(MAX_POLICY_MONEY + 1))).toBe("invalid")
    expect(kind(withSalary(Number.NaN))).toBe("invalid")
    expect(kind(withSalary(Number.POSITIVE_INFINITY))).toBe("invalid")
    expect(kind({ type: "SET_POLICY", policy: { services: { health: Number.NaN } } })).toBe("invalid")
    expect(kind({ type: "SET_POLICY", policy: { economicModel: "SANDBOX", ideology: "TECHNOCRACY" } })).toBe("valid")
  })

  it("VAL-07: a lista de tipos conhecidos cobre exatamente as 17 ações do contrato", () => {
    expect(KNOWN_ACTION_TYPES).toHaveLength(17)
    expect(kind({ type: "SYNC_TIME_STAGE" })).toBe("valid")
  })
})
