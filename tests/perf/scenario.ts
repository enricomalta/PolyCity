// Gerador de cidades sintéticas para o ensaio de desempenho (tests/perf).
// Produz apenas a lista de construções. Cidadãos, empregos e ocupação são
// criados depois pelas ações REAIS do servidor (OCCUPY), como no jogo.
import type { Building } from "@/types/city"
import type { BuildingType } from "@/types/game"
import { GRID_SIZE } from "@/lib/game/constants"

export type ScenarioSize = "S" | "M" | "L"

// Malha viária a cada 4 tiles: quarteirões 3x3, com 8 tiles de borda
// encostados na rua.
const LINES = [2, 6, 10, 14, 18, 22, 26, 30].filter((value) => value < GRID_SIZE)

// Quantos quarteirões recebem construções em cada porte.
const BLOCKS: Record<ScenarioSize, number> = { S: 4, M: 16, L: 49 }

const RESIDENTIAL: BuildingType[] = [
  "HOUSE",
  "LOW_INCOME_HOUSE",
  "MIDDLE_INCOME_HOUSE",
  "HIGH_INCOME_HOUSE",
  "SMALL_APARTMENT",
  "MIDDLE_INCOME_APARTMENT",
]
const WORK: BuildingType[] = ["COMMERCIAL_BUILDING", "GROCERY_STORE", "FACTORY", "TECH_FACTORY", "SHOP", "CLOTHING_STORE"]

export interface Scenario {
  buildings: Building[]
  residentialIds: string[]
}

export function buildScenario(size: ScenarioSize): Scenario {
  const buildings: Building[] = []
  const residentialIds: string[] = []
  let seq = 0
  const add = (type: BuildingType, x: number, z: number) => {
    const building: Building = { id: `perf_${type.toLowerCase()}_${seq++}`, type, x, z, rotation: 0, level: 1 }
    buildings.push(building)
    return building
  }

  // Quarteirões entre linhas consecutivas, em ordem espiral a partir do centro
  // para que S e M fiquem no meio do mapa.
  const first = LINES[0]
  const last = LINES[LINES.length - 1]
  const blocks: Array<{ x0: number; z0: number }> = []
  for (let i = 0; i < LINES.length - 1; i += 1) {
    for (let j = 0; j < LINES.length - 1; j += 1) blocks.push({ x0: LINES[i] + 1, z0: LINES[j] + 1 })
  }
  const center = (first + last) / 2
  blocks.sort((a, b) => Math.hypot(a.x0 + 1 - center, a.z0 + 1 - center) - Math.hypot(b.x0 + 1 - center, b.z0 + 1 - center))
  const chosen = blocks.slice(0, BLOCKS[size])

  // Ruas só no contorno dos quarteirões usados + uma rodovia da borda oeste
  // até a malha (ponto de entrada dos carros, shape END em x = 0).
  const roadTiles = new Set<string>()
  for (const { x0, z0 } of chosen) {
    for (let k = -1; k <= 3; k += 1) {
      roadTiles.add(`${x0 + k}:${z0 - 1}`)
      roadTiles.add(`${x0 + k}:${z0 + 3}`)
      roadTiles.add(`${x0 - 1}:${z0 + k}`)
      roadTiles.add(`${x0 + 3}:${z0 + k}`)
    }
  }
  const westmost = chosen.reduce((best, block) => (block.x0 < best.x0 ? block : best), chosen[0])
  for (let x = 0; x < westmost.x0 - 1; x += 1) roadTiles.add(`${x}:${westmost.z0 - 1}`)

  for (const key of roadTiles) {
    const [x, z] = key.split(":").map(Number)
    add("ROAD", x, z)
    // Redes de energia e esgoto sobre todas as ruas. A ponta na borda do
    // mapa ativa o fluxo (edge seed de lib/game/utilityNetwork.ts).
    add("ELECTRIC_GRID", x, z)
    add("SEWER_NETWORK", x, z)
  }

  let r = 0
  let w = 0
  for (const block of chosen) {
    for (let dx = 0; dx < 3; dx += 1) {
      for (let dz = 0; dz < 3; dz += 1) {
        const x = block.x0 + dx
        const z = block.z0 + dz
        if (dx === 1 && dz === 1) {
          add("PARK", x, z)
          continue
        }
        // 5 residenciais e 3 locais de trabalho por quarteirão.
        const slot = dx * 3 + dz
        if (slot % 3 === 2) {
          add(WORK[w++ % WORK.length], x, z)
        } else {
          residentialIds.push(add(RESIDENTIAL[r++ % RESIDENTIAL.length], x, z).id)
        }
      }
    }
  }

  return { buildings, residentialIds }
}
