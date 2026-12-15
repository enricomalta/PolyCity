import type { Building } from "@/types/city"
import { createRoadSet, getRoadConnectionMask } from "./roadAutoTile"

// Índice usado pela cena para entregar a cada via/ponte apenas números
// (máscaras N/E/S/W), calculado uma vez por lista de construções.
// Sprint 00.2 / P4: substitui o Set de ruas passado a cada <Road> e a lista
// inteira de construções passada a cada <Bridge>, que invalidavam o `memo`
// de todas as vias a cada resposta da API.
export interface RoadRenderIndex {
  // Ruas e pontes abertas (mesmo critério de createRoadSet).
  roads: Set<string>
  // Tiles com BRIDGE / ROAD, abertas ou fechadas (critério do antigo
  // isBridgeAt / isRoadAt de components/game/Bridge.tsx).
  bridgeTiles: Set<string>
  roadTiles: Set<string>
}

export function createRoadRenderIndex(buildings: Building[]): RoadRenderIndex {
  const bridgeTiles = new Set<string>()
  const roadTiles = new Set<string>()
  for (const building of buildings) {
    if (building.type === "BRIDGE") bridgeTiles.add(`${building.x}:${building.z}`)
    else if (building.type === "ROAD") roadTiles.add(`${building.x}:${building.z}`)
  }
  return { roads: createRoadSet(buildings), bridgeTiles, roadTiles }
}

export function roadMaskAt(index: RoadRenderIndex, x: number, z: number) {
  return getRoadConnectionMask(x, z, index.roads)
}

export function bridgeMasksAt(index: RoadRenderIndex, x: number, z: number) {
  return {
    mask: getRoadConnectionMask(x, z, index.roads),
    bridgeMask: getRoadConnectionMask(x, z, index.bridgeTiles),
    roadMask: getRoadConnectionMask(x, z, index.roadTiles),
  }
}

/**
 * Estado de conservação exibido pela cena (overlay de vias). Extraído sem
 * mudança de components/game/CityScene.tsx (02.1) para os testes de
 * integração verificarem o MESMO valor que a cena desenha.
 */
export function roadStatus(building: { maintenance?: { status: "REGULAR" | "IRREGULAR" | "CLOSED" }; roadCondition?: "REGULAR" | "IRREGULAR" | "CLOSED"; closed?: boolean }) {
  return building.maintenance?.status ?? building.roadCondition ?? (building.closed ? "CLOSED" : "REGULAR")
}
