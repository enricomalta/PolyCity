import type { Building } from "@/types/city"
import type { BuildingType } from "@/types/game"
import { tileToWorld } from "./constants"

// ---------------------------------------------------------------------------
// Iluminação noturna das residências (Sprint 00.2 / P1).
//
// Antes, cada residência ocupada montava a própria PointLight à noite. No
// three.js o número de PointLights faz parte da chave do programa de shader
// de TODO material iluminado: cada casa ocupada à noite (e o anoitecer/
// amanhecer) mudava essa contagem e forçava a recompilação de todos os
// programas — os congelamentos relatados pelo proprietário.
//
// Agora:
//   - existe um POOL FIXO de HOUSE_LIGHT_POOL_SIZE PointLights, visível só à
//     noite. A contagem tem apenas dois valores possíveis (0 de dia, igual
//     à baseline; N à noite), ambos pré-compilados. Ocupar uma casa à noite
//     não muda a contagem: só reposiciona luzes (uniforms).
//   - as luzes do pool vão para as residências ocupadas mais próximas do
//     foco da câmera;
//   - TODA residência ocupada acende as janelas à noite (emissivo quente —
//     uniform do material, sem recompilação).
// ---------------------------------------------------------------------------

export const HOUSE_LIGHT_POOL_SIZE = 8
export const HOUSE_LIGHT_INTENSITY = 0.7
export const HOUSE_LIGHT_COLOR = "#ffc46b"
export const HOUSE_LIGHT_DISTANCE = 2.2
export const HOUSE_LIGHT_DECAY = 2

// Mesmos tipos que recebiam a PointLight individual na baseline.
export const LIT_RESIDENTIAL_TYPES: ReadonlySet<BuildingType> = new Set<BuildingType>([
  "HOUSE",
  "LOW_INCOME_HOUSE",
  "MIDDLE_INCOME_HOUSE",
  "HIGH_INCOME_HOUSE",
  "SMALL_APARTMENT",
  "LOW_INCOME_APARTMENT",
  "MIDDLE_INCOME_APARTMENT",
  "HIGH_INCOME_APARTMENT",
])

export function isLitResidence(building: Pick<Building, "type" | "occupied">) {
  return building.occupied === true && LIT_RESIDENTIAL_TYPES.has(building.type)
}

// Intensidade do brilho das janelas (0 = apagadas/dia).
export function windowGlow(type: BuildingType, occupied: boolean, isNight: boolean, nightIntensity: number) {
  return occupied && isNight && LIT_RESIDENTIAL_TYPES.has(type) ? nightIntensity : 0
}

export interface HouseLightAnchor {
  id: string
  x: number
  y: number
  z: number
}

// Mesmo ponto da antiga PointLight por casa: (0, 0.7, 0.25) no espaço local
// do prédio, girado por `rotation` x 90° em torno de Y.
export function houseLightAnchors(buildings: Building[]): HouseLightAnchor[] {
  const anchors: HouseLightAnchor[] = []
  for (const building of buildings) {
    if (!isLitResidence(building)) continue
    const angle = (building.rotation * Math.PI) / 2
    anchors.push({
      id: building.id,
      x: tileToWorld(building.x) + 0.25 * Math.sin(angle),
      y: 0.7,
      z: tileToWorld(building.z) + 0.25 * Math.cos(angle),
    })
  }
  return anchors
}

// As `count` âncoras mais próximas do foco (empate desfeito pelo id, para a
// escolha ser estável entre quadros).
export function selectNearestAnchors(anchors: HouseLightAnchor[], focusX: number, focusZ: number, count: number): HouseLightAnchor[] {
  if (count <= 0 || anchors.length === 0) return []
  const scored = anchors.map((anchor) => ({ anchor, d: (anchor.x - focusX) ** 2 + (anchor.z - focusZ) ** 2 }))
  scored.sort((a, b) => a.d - b.d || (a.anchor.id < b.anchor.id ? -1 : a.anchor.id > b.anchor.id ? 1 : 0))
  return scored.slice(0, count).map((item) => item.anchor)
}

// Conjunto de tipos presentes: só um tipo novo cria combinações novas de
// material (e portanto programas novos a pré-compilar).
export function materialSignature(buildings: Building[]) {
  return [...new Set(buildings.map((building) => building.type))].sort().join(",")
}
