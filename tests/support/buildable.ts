import { applyOccupancy, canPlace, generateTerrain } from "@/lib/game/grid"
import type { Building } from "@/types/city"
import type { TerrainType } from "@/types/game"

// Tiles construíveis de uma cidade persistida, segundo a MESMA regra do servidor
// (terreno procedural do seed + terrainOverrides + ocupação por construções).
// Necessário nos testes contra emuladores: o uid vem do Auth Emulator (aleatório
// a cada execução) e o terreno deriva do uid, então coordenadas fixas tornam o
// teste instável (ex.: (15,15) é água/rocha em ~9% dos uids — validação final 00.1).
export type StoredCityTerrain = { seed: number; buildings: Building[]; terrainOverrides?: Record<string, TerrainType> }

export function buildableTiles(city: StoredCityTerrain, count: number) {
  const terrain = generateTerrain(city.seed)
  for (const [key, type] of Object.entries(city.terrainOverrides ?? {})) {
    const [x, z] = key.split(":").map(Number)
    if (terrain[x]?.[z]) terrain[x][z] = { ...terrain[x][z], terrain: type }
  }
  const occupied = applyOccupancy(terrain, city.buildings)
  const tiles: { x: number; z: number }[] = []
  for (let x = 1; x < occupied.length - 1 && tiles.length < count; x += 2) {
    for (let z = 1; z < occupied[x].length - 1 && tiles.length < count; z += 3) {
      if (canPlace(occupied[x][z])) tiles.push({ x, z })
    }
  }
  if (tiles.length < count) throw new Error("[testes] terreno sem tiles construíveis suficientes")
  return tiles
}
