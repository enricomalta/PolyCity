import type { Building } from "@/types/city"
import { GRID_SIZE } from "./constants"

export type UtilityType = "ELECTRIC_GRID" | "SEWER_NETWORK"

const key = (x: number, z: number) => `${x}:${z}`

const DIRECTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const

// Busca em largura sobre os tiles de rede. A fila é percorrida por índice
// (`queue.shift()` era O(n) por item, tornando a inundação O(n²)); o conjunto
// resultante é o mesmo, pois a ordem de visita não altera a conectividade.
function flood(utilities: Set<string>, seeds: Iterable<string>) {
  const connected = new Set<string>()
  const queue = [...seeds]
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head]
    if (!utilities.has(current) || connected.has(current)) continue
    connected.add(current)
    const separator = current.indexOf(":")
    const x = Number(current.slice(0, separator))
    const z = Number(current.slice(separator + 1))
    for (const [dx, dz] of DIRECTIONS) queue.push(key(x + dx, z + dz))
  }
  return connected
}

function touchesTiles(tiles: Set<string>, building: Pick<Building, "x" | "z">) {
  return DIRECTIONS.some(([dx, dz]) => tiles.has(key(building.x + dx, building.z + dz)))
}

export interface UtilityFlow {
  tiles: Set<string>
  edgeTiles: Set<string>
  sourceTiles: Set<string>
}

export function getUtilityFlow(buildings: Building[], type: UtilityType): UtilityFlow {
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

export function getUtilityNetwork(buildings: Building[], type: UtilityType) {
  return getUtilityFlow(buildings, type).tiles
}

function componentFromTiles(buildings: Building[], building: Building, type: UtilityType, allowedTiles: Set<string>) {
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

export function getBuildingUtilityComponent(buildings: Building[], building: Building, type: UtilityType) {
  return componentFromTiles(buildings, building, type, getUtilityFlow(buildings, type).tiles)
}

// O produtor pertence à componente física da rede à qual está conectado.
// Não usamos a união global de sourceTiles aqui: ela pode juntar a avaliação
// de bairros diferentes e transformar uma validação individual em uma regra
// coletiva. A exportação decide depois, para esta componente, se existe um
// caminho contínuo até a borda.
export function getBuildingSourceComponent(buildings: Building[], building: Building, type: UtilityType) {
  return getBuildingUtilityComponent(buildings, building, type)
}

// Conectividade de UMA rede, calculada uma única vez e consultada por
// construção em O(1). Use quando várias construções são avaliadas contra o
// mesmo conjunto de construções (ex.: deriveState), em vez de chamar
// hasBuildingUtility/hasBuildingUtilityToEdge por construção — cada uma
// dessas chamadas refaz o fluxo inteiro da rede.
export interface UtilityConnectivity {
  readonly flow: UtilityFlow
  hasUtility(building: Pick<Building, "x" | "z">): boolean
  hasUtilityToEdge(building: Pick<Building, "x" | "z">): boolean
}

export function createUtilityConnectivity(buildings: Building[], type: UtilityType): UtilityConnectivity {
  const flow = getUtilityFlow(buildings, type)
  return {
    flow,
    hasUtility: (building) => touchesTiles(flow.tiles, building),
    hasUtilityToEdge: (building) => touchesTiles(flow.edgeTiles, building),
  }
}

// Equivalente a `getBuildingUtilityComponent(...) !== null`: a componente só
// é nula quando nenhum vizinho do prédio pertence ao fluxo ativo (os tiles do
// fluxo já são tiles de rede); havendo vizinho, a inundação sempre o contém.
// Evita a inundação extra da componente. Equivalência coberta por
// tests/unit/utility-equivalence.test.ts.
export function hasBuildingUtility(buildings: Building[], building: Building, type: UtilityType) {
  return touchesTiles(getUtilityFlow(buildings, type).tiles, building)
}

export function hasBuildingUtilityToEdge(buildings: Building[], building: Building, type: UtilityType) {
  return touchesTiles(getUtilityFlow(buildings, type).edgeTiles, building)
}

export function isUtilityConnected(buildings: Building[], x: number, z: number, type: UtilityType) {
  return getUtilityNetwork(buildings, type).has(key(x, z))
}

export function utilityDirection(buildings: Building[], x: number, z: number, type: UtilityType) {
  const connected = getUtilityNetwork(buildings, type)
  const neighbors = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const
  return neighbors.filter(([dx, dz]) => connected.has(key(x + dx, z + dz)))
}

export { key as utilityKey }
