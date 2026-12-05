import { describe, expect, it } from "vitest"
import type { Building } from "@/types/city"
import type { BuildingType } from "@/types/game"
import { GRID_SIZE } from "@/lib/game/constants"
import { DEFAULT_POLICY, deriveState } from "@/lib/game/economy"
import {
  createUtilityConnectivity,
  getBuildingUtilityComponent,
  getUtilityFlow,
  hasBuildingUtility,
  hasBuildingUtilityToEdge,
  type UtilityType,
} from "@/lib/game/utilityNetwork"
import { buildScenario } from "../perf/scenario"
import { building, familyTownBuildings, policyWith, road } from "../fixtures/cities"
import { T0 } from "../support/clock"
import { mulberry32 } from "../support/rng"
import {
  legacyDeriveState,
  legacyGetBuildingUtilityComponent,
  legacyGetUtilityFlow,
  legacyHasBuildingUtility,
  legacyHasBuildingUtilityToEdge,
} from "../support/legacyUtility"

// Matriz: Desempenho (PERF-xx). Sprint 00.2 / P6 — a conectividade de rede e
// deriveState otimizados devem produzir EXATAMENTE o mesmo resultado que o
// algoritmo anterior (copiado literalmente em tests/support/legacyUtility.ts).

const UTILITIES: UtilityType[] = ["ELECTRIC_GRID", "SEWER_NETWORK"]

const OTHER_TYPES: BuildingType[] = [
  "HOUSE",
  "LOW_INCOME_HOUSE",
  "SMALL_APARTMENT",
  "MIDDLE_INCOME_APARTMENT",
  "SHOP",
  "GROCERY_STORE",
  "FACTORY",
  "TECH_FACTORY",
  "PARK",
  "HOSPITAL",
  "POWER_PLANT",
  "WATER_TOWER",
  "SEWAGE_TREATMENT_PLANT",
]

// Cidade aleatória porém determinística: redes densas o bastante para formar
// várias componentes (isoladas, ligadas à borda, ligadas a fontes, ambas).
function randomCity(seed: number): Building[] {
  const random = mulberry32(seed)
  const pick = <T,>(values: readonly T[]) => values[Math.floor(random() * values.length)]
  const out: Building[] = []
  let seq = 0
  const add = (type: BuildingType, x: number, z: number, extra: Partial<Building> = {}) => {
    out.push({ id: `eq_${seed}_${seq++}`, type, x, z, rotation: 0, level: 1, ...extra })
  }
  const density = 0.08 + random() * 0.22
  for (let x = 0; x < GRID_SIZE; x += 1) {
    for (let z = 0; z < GRID_SIZE; z += 1) {
      const roll = random()
      if (roll < density) {
        add("ROAD", x, z)
        if (random() < 0.6) add("ELECTRIC_GRID", x, z)
        if (random() < 0.5) add("SEWER_NETWORK", x, z)
      } else if (roll < density + 0.12) {
        add(pick(OTHER_TYPES), x, z, { occupied: random() < 0.6 })
      }
    }
  }
  return out
}

function citiesUnderTest(): Array<{ name: string; buildings: Building[] }> {
  const cities = [
    { name: "vazia", buildings: [] as Building[] },
    { name: "familia-conectada", buildings: familyTownBuildings({ occupied: true }) },
    { name: "familia-sem-redes", buildings: familyTownBuildings({ occupied: true, withUtilities: false }) },
    {
      name: "rede-isolada",
      buildings: [road(5, 10), building("ELECTRIC_GRID", 5, 10), building("HOUSE", 5, 11, { occupied: true })],
    },
    { name: "perf-S", buildings: buildScenario("S").buildings },
  ]
  for (let seed = 1; seed <= 16; seed += 1) cities.push({ name: `aleatoria-${seed}`, buildings: randomCity(seed) })
  return cities
}

describe("PERF — equivalência da conectividade de rede (P6)", () => {
  const cities = citiesUnderTest()

  it("PERF-01: fluxo (tiles, borda, fontes) idêntico ao algoritmo anterior", () => {
    for (const { name, buildings } of cities) {
      for (const type of UTILITIES) {
        const next = getUtilityFlow(buildings, type)
        const legacy = legacyGetUtilityFlow(buildings, type)
        expect([...next.tiles].sort(), `${name}/${type}`).toEqual([...legacy.tiles].sort())
        expect([...next.edgeTiles].sort(), `${name}/${type}`).toEqual([...legacy.edgeTiles].sort())
        expect([...next.sourceTiles].sort(), `${name}/${type}`).toEqual([...legacy.sourceTiles].sort())
      }
    }
  }, 120_000)

  it("PERF-02: hasBuildingUtility, ToEdge e componente idênticos para toda construção", () => {
    let checked = 0
    let connected = 0
    for (const { name, buildings } of cities) {
      for (const type of UTILITIES) {
        const connectivity = createUtilityConnectivity(buildings, type)
        for (const b of buildings) {
          const legacyHas = legacyHasBuildingUtility(buildings, b, type)
          const legacyEdge = legacyHasBuildingUtilityToEdge(buildings, b, type)
          expect(hasBuildingUtility(buildings, b, type), `${name}/${type}/${b.id}`).toBe(legacyHas)
          expect(connectivity.hasUtility(b), `${name}/${type}/${b.id}`).toBe(legacyHas)
          expect(hasBuildingUtilityToEdge(buildings, b, type), `${name}/${type}/${b.id}`).toBe(legacyEdge)
          expect(connectivity.hasUtilityToEdge(b), `${name}/${type}/${b.id}`).toBe(legacyEdge)
          // A componente é cara no algoritmo antigo; amostra 1 a cada 5.
          if (checked % 5 === 0) {
            const component = getBuildingUtilityComponent(buildings, b, type)
            const legacyComponent = legacyGetBuildingUtilityComponent(buildings, b, type)
            expect(component && [...component].sort()).toEqual(legacyComponent && [...legacyComponent].sort())
          }
          checked += 1
          if (legacyHas) connected += 1
        }
      }
    }
    // Garante que o corpus exercita os dois lados (com e sem conexão).
    expect(checked).toBeGreaterThan(3_000)
    expect(connected).toBeGreaterThan(300)
    expect(checked - connected).toBeGreaterThan(300)
  }, 120_000)

  it("PERF-03: deriveState idêntico (valores econômicos, energia, água, exportação)", () => {
    const policies = [DEFAULT_POLICY, policyWith({ taxRate: 0 }), policyWith({ taxRate: 40 })]
    for (const { name, buildings } of cities) {
      for (const policy of policies) {
        const next = deriveState(buildings, 1234.5, policy, T0, T0 + 90_000)
        const legacy = legacyDeriveState(buildings, 1234.5, policy, T0, T0 + 90_000)
        expect(next, name).toEqual(legacy)
      }
    }
  }, 120_000)

  it("PERF-04: cenário L (1.647 construções) idêntico e mais rápido que o anterior", () => {
    const { buildings } = buildScenario("L")
    const occupied = buildings.map((b, index) => (index % 3 === 0 ? { ...b, occupied: true } : b))
    const t0 = performance.now()
    const next = deriveState(occupied, 0, DEFAULT_POLICY, T0, T0)
    const nextMs = performance.now() - t0
    const t1 = performance.now()
    const legacy = legacyDeriveState(occupied, 0, DEFAULT_POLICY, T0, T0)
    const legacyMs = performance.now() - t1
    expect(next).toEqual(legacy)
    // Margem ampla para não ficar instável em CI; o ganho medido é de ordens
    // de grandeza (ver docs/sprints/SPRINT_00.2.md).
    expect(nextMs).toBeLessThan(legacyMs)
  }, 120_000)
})
