"use client"

import { memo, useMemo } from "react"
import { TILE_SIZE, tileToWorld } from "@/lib/game/constants"
import { createRoadShape, RoadCurbs } from "./Road"
import { getRoadShape, ROAD_E, ROAD_N, ROAD_S, ROAD_W } from "@/lib/game/roadAutoTile"

// Sprint 00.2 / P4: a ponte recebe máscaras pré-calculadas (números) em vez
// da lista inteira de construções. Antes, cada ponte refazia um Set de ruas e
// 8 buscas lineares em `buildings` a cada resposta da API.
//   mask          — conexões com ruas/pontes abertas (getRoadConnectionMask)
//   bridgeMask    — vizinhos N/E/S/W que são BRIDGE (abertas ou fechadas)
//   roadMask      — vizinhos N/E/S/W que são ROAD (abertas ou fechadas)
interface BridgeProps {
  x: number
  z: number
  mask: number
  bridgeMask: number
  roadMask: number
}

const BRIDGE_HEIGHT = 0.32
const ROAD_HEIGHT = 0.06
const BRIDGE_THICKNESS = 0.05
const RAMP_ANGLE = Math.atan2(BRIDGE_HEIGHT - ROAD_HEIGHT, TILE_SIZE)

export const Bridge = memo(function Bridge({ x, z, mask, bridgeMask, roadMask }: BridgeProps) {
  const position: [number, number, number] = [tileToWorld(x), 0, tileToWorld(z)]
  const neighbors = {
    n: (bridgeMask & ROAD_N) !== 0,
    e: (bridgeMask & ROAD_E) !== 0,
    s: (bridgeMask & ROAD_S) !== 0,
    w: (bridgeMask & ROAD_W) !== 0,
    roadN: (roadMask & ROAD_N) !== 0,
    roadE: (roadMask & ROAD_E) !== 0,
    roadS: (roadMask & ROAD_S) !== 0,
    roadW: (roadMask & ROAD_W) !== 0,
  }

  const vertical = mask === (ROAD_N | ROAD_S) || mask === ROAD_N || mask === ROAD_S
  const horizontal = mask === (ROAD_E | ROAD_W) || mask === ROAD_E || mask === ROAD_W
  const bridgeNeighborCount = Number(neighbors.n) + Number(neighbors.e) + Number(neighbors.s) + Number(neighbors.w)
  const roadDirection = neighbors.roadN ? "N" : neighbors.roadE ? "E" : neighbors.roadS ? "S" : neighbors.roadW ? "W" : null
  const rampDirection = roadDirection
  const isRamp = Boolean(rampDirection) && bridgeNeighborCount <= 1 && (vertical || horizontal)

  let rampRotation: [number, number, number] = [0, 0, 0]
  if (isRamp && rampDirection) {
    if (vertical) rampRotation = [rampDirection === "N" ? -RAMP_ANGLE : RAMP_ANGLE, 0, 0]
    else rampRotation = [0, 0, rampDirection === "W" ? RAMP_ANGLE : -RAMP_ANGLE]
  }

  const surfaceY = isRamp ? (ROAD_HEIGHT + BRIDGE_HEIGHT) / 2 : BRIDGE_HEIGHT + 0.002
  const deckTopY = surfaceY - 0.002
  const shape = useMemo(() => createRoadShape(mask, TILE_SIZE * 0.98, 0.52), [mask])
  const roadShape = getRoadShape(mask)

  return (
    <group position={position}>
      <group rotation={isRamp ? rampRotation : [0, 0, 0]}>
        <mesh position={[0, deckTopY - BRIDGE_THICKNESS / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[TILE_SIZE * 0.98, BRIDGE_THICKNESS, TILE_SIZE * 0.98]} />
          <meshStandardMaterial color="#59636f" flatShading />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, surfaceY, 0]} receiveShadow>
          <shapeGeometry args={[shape]} />
          <meshStandardMaterial color="#59636f" flatShading />
        </mesh>
        <RoadCurbs mask={mask} shape={roadShape} size={TILE_SIZE * 0.98} height={surfaceY} />
      </group>
    </group>
  )
})
