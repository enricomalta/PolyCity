import type { CityState, CityPolicy } from "./city"

// The set of buildings available in V1. Kept as a string union so it is easy
// to serialize into API actions and to key the building catalog.
export type BuildingType =
  | "ROAD"
  | "BRIDGE"
  | "HOUSE"
  | "LOW_INCOME_HOUSE"
  | "MIDDLE_INCOME_HOUSE"
  | "HIGH_INCOME_HOUSE"
  | "SMALL_APARTMENT"
  | "COMMERCIAL_BUILDING"
  | "SHOP"
  | "GROCERY_STORE"
  | "GAS_STATION"
  | "CLOTHING_STORE"
  | "CAR_DEALERSHIP"
  | "BUILDING_SUPPLY_STORE"
  | "FACTORY"
  | "CONSTRUCTION_FACTORY"
  | "AUTOMOTIVE_FACTORY"
  | "TECH_FACTORY"
  | "PARK"
  | "POWER_PLANT"
  | "WATER_TOWER"
  | "LOW_INCOME_APARTMENT"
  | "MIDDLE_INCOME_APARTMENT"
  | "HIGH_INCOME_APARTMENT"
  | "ELECTRIC_GRID"
  | "SEWER_NETWORK"
  | "SEWAGE_TREATMENT_PLANT"
  | "ELEMENTARY_SCHOOL"
  | "HIGH_SCHOOL"
  | "UNIVERSITY"
  | "MEDICAL_CENTER"
  | "HOSPITAL"
  | "CEMETERY"
  | "RELIGIOUS_CENTER"
  | "POLICE_STATION"
  | "POLICE_DEPARTMENT"
  | "CIVIL_DEFENSE"
  | "FIRE_STATION"
  | "GARBAGE_COLLECTION"
  | "BUS_STOP"
  | "BUS_TERMINAL"
  | "BUS_BRIDGE"

export type BuildingCategory =
  | "INFRASTRUCTURE"
  | "RESIDENTIAL"
  | "COMMERCIAL"
  | "INDUSTRIAL"
  | "SERVICES"

export type TerrainType =
  | "GRASS"
  | "WATER"
  | "ROCK"
  | "FOREST"
  | "SAND"

export interface Tile {
  x: number
  z: number
  terrain: TerrainType
  occupiedBy: string | null
}

// The frontend sends INTENTIONS, never final state.
export type GameAction =
  | {
      type: "BUILD"
      buildingType: BuildingType
      x: number
      z: number
      rotation: number
    }
  | {
      type: "DEMOLISH"
      x: number
      z: number
      buildingType?: BuildingType
    }
  | {
      type: "SET_TERRAIN"
      x: number
      z: number
      terrain: TerrainType
    }
  | {
      type: "SET_TERRAIN_BATCH"
      tiles: Array<{ x: number; z: number }>
      terrain: TerrainType
    }
  | {
      type: "ROTATE"
      x: number
      z: number
      rotation: number
    }
  | {
      type: "MOVE"
      x: number
      z: number
      toX: number
      toZ: number
      rotation: number
    }
  | {
      type: "SET_POLICY"
      policy: CityPolicy
    }
  | {
      type: "DEMARCATE_REGION"
      region: import("./city").CityRegion
    }
  | {
      type: "RENAME_CITY"
      name: string
    }
  | {
      type: "DELETE_REGION"
      regionId: string
    }
  | {
      // Disparada pelo sistema de tráfego (client) quando um carro chega a
      // uma casa vaga. O servidor revalida tudo: a casa existe, é
      // residencial, está vaga, e está conectada à rede viária a partir de
      // uma rodovia que toca a borda do mapa — nunca confia só no cliente.
      type: "OCCUPY"
      x: number
      z: number
    }
  | {
      // Disparada pelo sistema de tráfego quando um cidadão chega
      // ao local de trabalho. O servidor valida o cidadão e o emprego.
      type: "ARRIVE_WORK"
      citizenId: string
    }

  | {
      // Disparada pelo sistema de tráfego quando um cidadão retorna
      // para sua residência.
      type: "ARRIVE_HOME"
      citizenId: string
    }
  | {
      type: "SYNC_TIME_STAGE"
    }
  | {
      type: "VACATE"
      x: number
      z: number
    }
  | {
      type: "CLOSE"
      x: number
      z: number
    }
  | {
      type: "OPEN"
      x: number
      z: number
    }

export interface GameResponse {
  success: boolean
  state: CityState
  message?: string | null
}

export type ToolMode =
  | "SELECT"
  | "BUILD_MENU"
  | "BUILD"
  | "ROAD"
  | "TERRAIN_EDIT"
  | "ZONING"
  | "EDIT"
  | "DEMOLISH"
  | "GOVERNANCE"
  | "HEATMAP"
