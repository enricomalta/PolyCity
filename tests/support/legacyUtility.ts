// REFERÊNCIA LEGADA — cópia literal (apenas renomeada) do algoritmo de
// conectividade de rede e de deriveState ANTES da Sprint 00.2 (commit
// 1f78189). Existe somente para os testes de equivalência
// (tests/unit/utility-equivalence.test.ts) provarem que a otimização P6
// produz exatamente os mesmos resultados. Não importar no código do jogo.
import type { Building, CityPolicy, CityState } from "@/types/city"
import { GRID_SIZE } from "@/lib/game/constants"
import { createGameClock } from "@/lib/game/clock"
import { getBuilding } from "@/lib/game/buildings"
import { computeBudget, deriveServiceIndices, PUBLIC_SERVICES, type UtilityBalance } from "@/lib/game/economy"

type UtilityType = "ELECTRIC_GRID" | "SEWER_NETWORK"

const key = (x: number, z: number) => `${x}:${z}`

const DIRECTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const

function flood(utilities: Set<string>, seeds: Iterable<string>) {
  const connected = new Set<string>()
  const queue = [...seeds]
  while (queue.length) {
    const current = queue.shift()!
    if (!utilities.has(current) || connected.has(current)) continue
    connected.add(current)
    const [x, z] = current.split(":").map(Number)
    for (const [dx, dz] of DIRECTIONS) queue.push(key(x + dx, z + dz))
  }
  return connected
}

interface UtilityFlow {
  tiles: Set<string>
  edgeTiles: Set<string>
  sourceTiles: Set<string>
}

export function legacyGetUtilityFlow(buildings: Building[], type: UtilityType): UtilityFlow {
  const utilities = new Set(buildings.filter((b) => b.type === type).map((b) => key(b.x, b.z)))
  const edgeSeeds = [...utilities].filter((position) => {
    const [x, z] = position.split(":").map(Number)
    return x === 0 || z === 0 || x === GRID_SIZE - 1 || z === GRID_SIZE - 1
  })
  // A rede de saneamento tem duas fontes distintas: a estação trata o
  // esgoto, enquanto a caixa d'água produz água. Ambas devem ativar o mesmo
  // fluxo, sem obrigar uma fonte a estar conectada à outra.
  const sourceTypes = type === "ELECTRIC_GRID"
    ? new Set(["POWER_PLANT"])
    : new Set(["SEWAGE_TREATMENT_PLANT", "WATER_TOWER"])
  const sourceSeeds = buildings.filter((b) => sourceTypes.has(b.type)).flatMap((b) =>
    DIRECTIONS.map(([dx, dz]) => key(b.x + dx, b.z + dz)),
  )
  const edgeTiles = flood(utilities, edgeSeeds)
  const sourceTiles = flood(utilities, sourceSeeds)
  return { tiles: new Set([...edgeTiles, ...sourceTiles]), edgeTiles, sourceTiles }
}

export function legacyGetUtilityNetwork(buildings: Building[], type: UtilityType) {
  return legacyGetUtilityFlow(buildings, type).tiles
}

function componentFromTiles(buildings: Building[], building: Pick<Building, "x" | "z">, type: UtilityType, allowedTiles: Set<string>) {
  const utilities = new Set(
    buildings
      .filter((candidate) => candidate.type === type)
      .map((candidate) => key(candidate.x, candidate.z)),
  )
  const connectedUtilities = new Set(
    [...utilities].filter((position) => allowedTiles.has(position)),
  )
  const attachedTile = DIRECTIONS
    .map(([dx, dz]) => key(building.x + dx, building.z + dz))
    .find((position) => connectedUtilities.has(position))

  if (!attachedTile) return null
  return flood(connectedUtilities, [attachedTile])
}

export function legacyGetBuildingUtilityComponent(buildings: Building[], building: Pick<Building, "x" | "z">, type: UtilityType) {
  return componentFromTiles(buildings, building, type, legacyGetUtilityFlow(buildings, type).tiles)
}

// O produtor pertence à componente física da rede à qual está conectado.
// Não usamos a união global de sourceTiles aqui: ela pode juntar a avaliação
// de bairros diferentes e transformar uma validação individual em uma regra
// coletiva. A exportação decide depois, para esta componente, se existe um
// caminho contínuo até a borda.
export function legacyGetBuildingSourceComponent(buildings: Building[], building: Building, type: UtilityType) {
  return legacyGetBuildingUtilityComponent(buildings, building, type)
}

export function legacyHasBuildingUtility(buildings: Building[], building: Pick<Building, "x" | "z">, type: UtilityType) {
  return legacyGetBuildingUtilityComponent(buildings, building, type) !== null
}

export function legacyHasBuildingUtilityToEdge(buildings: Building[], building: Pick<Building, "x" | "z">, type: UtilityType) {
  const edgeTiles = legacyGetUtilityFlow(buildings, type).edgeTiles
  return DIRECTIONS.some(([dx, dz]) => edgeTiles.has(key(building.x + dx, building.z + dz)))
}


function isActiveResident(b: Building, def: ReturnType<typeof getBuilding>): boolean {
  if (def.category !== "RESIDENTIAL") return true
  return b.occupied === true
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n))
}

// Quality index (0-100) of a single service, from its funding vs. the city's
// demand (population). No population means an empty city, so any funding keeps
// the index healthy.
export function legacyDeriveState(buildings: Building[], money: number, policy: CityPolicy, clockStartedAt: number, now: number = Date.now()): CityState {
  let population = 0
  let buildingHappiness = 0
  let energyProduction = 0
  let edgeEnergyProduction = 0
  let energyConsumption = 0
  let waterProduction = 0
  let edgeWaterProduction = 0
  let waterConsumption = 0
  let edgeEnergyConsumption = 0
  let edgeWaterConsumption = 0

  const hasElectricUtility = (building: Building) => legacyHasBuildingUtility(buildings, building, "ELECTRIC_GRID")
  const hasSewerUtility = (building: Building) => legacyHasBuildingUtility(buildings, building, "SEWER_NETWORK")
  const connectedTowers = buildings.filter((building) => building.type === "WATER_TOWER" && hasSewerUtility(building))

  for (const b of buildings) {
    const def = getBuilding(b.type)
    const active = isActiveResident(b, def)

    if (active) population += def.population

    buildingHappiness += def.happiness
    if (def.energyConsumption > 0 && hasElectricUtility(b)) {
      energyConsumption += def.energyConsumption
      if (legacyHasBuildingUtilityToEdge(buildings, b, "ELECTRIC_GRID")) edgeEnergyConsumption += def.energyConsumption
    }
    if (def.waterConsumption > 0 && hasSewerUtility(b)) {
      waterConsumption += def.waterConsumption
      if (legacyHasBuildingUtilityToEdge(buildings, b, "SEWER_NETWORK")) edgeWaterConsumption += def.waterConsumption
    }
    if (b.type === "POWER_PLANT" && hasElectricUtility(b)) {
      energyProduction += def.energyProduction
      if (legacyHasBuildingUtilityToEdge(buildings, b, "ELECTRIC_GRID")) {
        edgeEnergyProduction += def.energyProduction
      }
    }
    if (b.type === "WATER_TOWER" && hasSewerUtility(b)) {
      waterProduction += def.waterProduction
      if (legacyHasBuildingUtilityToEdge(buildings, b, "SEWER_NETWORK")) {
        edgeWaterProduction += def.waterProduction
      }
    }
    if (b.type === "SEWAGE_TREATMENT_PLANT" && hasSewerUtility(b) && connectedTowers.length > 0) {
      waterConsumption = Math.max(0, waterConsumption - def.waterConsumption)
      if (legacyHasBuildingUtilityToEdge(buildings, b, "SEWER_NETWORK")) edgeWaterConsumption = Math.max(0, edgeWaterConsumption - def.waterConsumption)
    }

  }

  const services = deriveServiceIndices(policy, population)
  // Sprint 01: o orçamento usa a regra nova (computeBudget), mas alimentada
  // pelo percurso de rede ANTIGO (conectividade, exportação e importação
  // recalculadas aqui por prédio), para que PERF-03/04 continuem comparando o
  // caminho otimizado com uma referência independente.
  const legacyConnectivity = (type: "ELECTRIC_GRID" | "SEWER_NETWORK"): UtilityBalance["electric"] => ({
    flow: legacyGetUtilityFlow(buildings, type),
    hasUtility: (building) => legacyHasBuildingUtility(buildings, building, type),
    hasUtilityToEdge: (building) => legacyHasBuildingUtilityToEdge(buildings, building, type),
  })
  const utility: UtilityBalance = {
    electric: legacyConnectivity("ELECTRIC_GRID"),
    sewer: legacyConnectivity("SEWER_NETWORK"),
    energyProduction,
    energyConsumption,
    waterProduction,
    waterConsumption,
    energyExport: Math.max(0, edgeEnergyProduction - energyConsumption),
    waterExport: Math.max(0, edgeWaterProduction - waterConsumption),
    energyImport: Math.max(0, edgeEnergyConsumption - edgeEnergyProduction),
    waterImport: Math.max(0, edgeWaterConsumption - edgeWaterProduction),
  }
  const budget = computeBudget({ buildings, citizens: [], regions: [], policy, utility })

  // Policy effects on civic mood: taxes hurt, well-funded services help.
  const avgServiceIndex =
    PUBLIC_SERVICES.reduce((sum, s) => sum + services[s], 0) / PUBLIC_SERVICES.length
  const taxPenalty = policy.taxRate * 0.8
  const serviceBonus = (avgServiceIndex - 50) * 0.4

  const happiness = clamp(Math.round(60 + buildingHappiness + serviceBonus - taxPenalty))

  const clock = createGameClock(
    clockStartedAt,
    now,
  )

  return {
    money: Math.round(money * 100) / 100 || 0,
    population,
    happiness,
    energy: energyProduction - energyConsumption,
    water: waterProduction - waterConsumption,
    // Só a produção ligada a uma rede que alcança a borda pode ser exportada.
    // O consumo total é descontado uma única vez, pois o saldo interno já o
    // considera independentemente de qual componente atende cada prédio.
    energyExport: Math.max(0, edgeEnergyProduction - energyConsumption),
    waterExport: Math.max(0, edgeWaterProduction - waterConsumption),
    buildings,
    // Cidadãos e regiões vivem no documento; docToState (server.ts) os preenche.
    citizens: [],
    policy,
    regions: [],
    services,
    budget,
    timeStage: clock.stage,
    clock,
  }
}

