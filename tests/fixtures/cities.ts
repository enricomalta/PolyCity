// Fixtures sintéticas do PolyCity. IDs, seed e instantes são fixos; nenhuma
// informação real de jogador é usada. Ver docs/TESTES.md ("Fixtures").
//
// Convenções de coordenadas (grid 32x32, ver lib/game/constants.ts):
//   x cresce para leste, z cresce para sul. A borda é x/z = 0 ou 31.
//
// Layout "família conectada" (FAMILY_TOWN):
//
//   z=9   . . . . WT PP . . .        WT = WATER_TOWER (4,9)  PP = POWER_PLANT (5,9)
//   z=10  R R R R Rs Rse R R R ...   estrada da borda (0,10) até (10,10)
//   z=11  . . . . . H  S . .         H = HOUSE (5,11)   S = SHOP (6,11)
//
//   Rs  = estrada + SEWER_NETWORK em (4,10)
//   Rse = estrada + SEWER_NETWORK + ELECTRIC_GRID em (5,10)

import type { Building, CityPolicy, Citizen, CityRegion } from "@/types/city"
import type { BuildingType, TerrainType } from "@/types/game"
import { DEFAULT_POLICY } from "@/lib/game/economy"
import { GRID_SIZE } from "@/lib/game/constants"
import { T0 } from "../support/clock"

export const FIXTURE_SEED = 123456789

export function building(type: BuildingType, x: number, z: number, extra: Partial<Building> = {}): Building {
  return { id: `fx_${type.toLowerCase()}_${x}_${z}`, type, x, z, rotation: 0, level: 1, ...extra }
}

export function road(x: number, z: number, extra: Partial<Building> = {}): Building {
  return building("ROAD", x, z, extra)
}

// Linha reta de estradas (inclusiva) entre dois pontos alinhados.
export function roadLine(from: [number, number], to: [number, number]): Building[] {
  const [x0, z0] = from
  const [x1, z1] = to
  if (x0 !== x1 && z0 !== z1) throw new Error("roadLine só aceita linhas retas")
  const out: Building[] = []
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0))
  const dx = Math.sign(x1 - x0)
  const dz = Math.sign(z1 - z0)
  for (let i = 0; i <= steps; i++) out.push(road(x0 + dx * i, z0 + dz * i))
  return out
}

// Estrada que toca a borda oeste e entra até x=10 (spawn em (0,10)).
export const EDGE_ROAD = (): Building[] => roadLine([0, 10], [10, 10])

// Segmento isolado, sem contato com a borda.
export const DISCONNECTED_ROAD = (): Building[] => roadLine([20, 20], [22, 20])

export function familyTownBuildings(options: { occupied?: boolean; withUtilities?: boolean; withShop?: boolean } = {}): Building[] {
  const { occupied = false, withUtilities = true, withShop = true } = options
  const list: Building[] = [...EDGE_ROAD(), building("HOUSE", 5, 11, { occupied })]
  if (withShop) list.push(building("SHOP", 6, 11))
  if (withUtilities) {
    list.push(
      building("POWER_PLANT", 5, 9),
      building("WATER_TOWER", 4, 9),
      building("ELECTRIC_GRID", 5, 10),
      building("SEWER_NETWORK", 5, 10),
      building("SEWER_NETWORK", 4, 10),
    )
  }
  return list
}

export function clonePolicy(policy: CityPolicy = DEFAULT_POLICY): CityPolicy {
  return {
    ...policy,
    classTaxRates: { ...policy.classTaxRates },
    selectiveTaxes: { ...policy.selectiveTaxes },
    services: { ...policy.services },
    utilityFunding: { ...policy.utilityFunding },
    prices: {
      jobs: policy.prices.jobs.map((job) => ({ ...job })),
      salary: { ...policy.prices.salary },
      rent: { ...policy.prices.rent },
      consumption: { ...policy.prices.consumption },
    },
  }
}

export function policyWith(overrides: Partial<CityPolicy>): CityPolicy {
  return { ...clonePolicy(), ...overrides }
}

// Todas as células GRASS, exceto as listadas. Usa o mecanismo real de
// terrainOverrides para tornar o terreno independente da seed procedural.
export function terrainOverrides(special: Record<string, TerrainType> = {}): Record<string, TerrainType> {
  const out: Record<string, TerrainType> = {}
  for (let x = 0; x < GRID_SIZE; x++) for (let z = 0; z < GRID_SIZE; z++) out[`${x}:${z}`] = "GRASS"
  return { ...out, ...special }
}

export interface CityDocFixture {
  id: string
  ownerId: string
  name: string
  seed: number
  createdAt: string
  updatedAt: string
  money: number
  lastTickAt: number
  clockStartedAt: number
  gameTime: { totalMinutes: number }
  timeStage: number
  policy: CityPolicy
  regions: CityRegion[]
  buildings: Building[]
  terrainOverrides?: Record<string, TerrainType>
  citizens: Citizen[]
}

// Documento `cities/{uid}` no formato persistido atual (CityDoc em
// lib/game/server.ts). `timeStage` 1 = DIA (07:00 no início do relógio).
export function cityDoc(uid: string, overrides: Partial<CityDocFixture> = {}): CityDocFixture {
  const iso = new Date(T0).toISOString()
  return {
    id: uid,
    ownerId: uid,
    name: `Cidade ${uid}`,
    seed: FIXTURE_SEED,
    createdAt: iso,
    updatedAt: iso,
    money: 5000,
    lastTickAt: T0,
    clockStartedAt: T0,
    gameTime: { totalMinutes: 0 },
    timeStage: 1,
    policy: clonePolicy(),
    regions: [],
    buildings: [],
    terrainOverrides: terrainOverrides(),
    citizens: [],
    ...overrides,
  }
}

// Save "legado": buildings como mapa (formato antigo), sem citizens, sem
// clockStartedAt, sem timeStage/gameTime/regions/terrainOverrides e estradas
// sem bloco de manutenção. Reproduz as variações que server.ts normaliza.
export function legacyCityDoc(uid: string) {
  const list = familyTownBuildings({ withUtilities: false })
  return {
    id: uid,
    ownerId: uid,
    name: `Legado ${uid}`,
    seed: FIXTURE_SEED,
    createdAt: new Date(T0).toISOString(),
    updatedAt: new Date(T0).toISOString(),
    money: 1234,
    lastTickAt: T0,
    policy: clonePolicy(),
    buildings: Object.fromEntries(list.map((item) => [item.id, item])),
  }
}

export function citizen(id: string, homeBuildingId: string, overrides: Partial<Citizen> = {}): Citizen {
  return {
    id,
    name: `Cidadão ${id}`,
    age: 30,
    lifeStage: "ADULT",
    education: "NONE",
    homeBuildingId,
    employed: false,
    workState: "HOME",
    citizenClass: "MIDDLE",
    salary: 28,
    monthlyExpenses: 20,
    opinion: { score: 60, government: 60, economy: 60, services: 60, taxes: 60, housing: 60, education: 60, health: 60, security: 60, prevention: 60, waste: 60, transit: 60 },
    ...overrides,
  }
}
