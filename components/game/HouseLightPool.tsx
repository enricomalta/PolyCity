"use client"

import { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import type { Group, PointLight, Vector3 } from "three"

import type { Building } from "@/types/city"
import {
  HOUSE_LIGHT_COLOR,
  HOUSE_LIGHT_DECAY,
  HOUSE_LIGHT_DISTANCE,
  HOUSE_LIGHT_INTENSITY,
  HOUSE_LIGHT_POOL_SIZE,
  houseLightAnchors,
  materialSignature,
  selectNearestAnchors,
} from "@/lib/game/nightLights"

// Intervalo entre reatribuições do pool (segundos). Reatribuir só muda
// posição/intensidade (uniforms): nenhum programa é recompilado.
const REASSIGN_INTERVAL_S = 0.3

// Espera após a última mudança de tipos antes de pré-compilar a variante
// dia/noite dos programas (evita compilar no meio de uma sequência de obras).
const PRECOMPILE_DEBOUNCE_MS = 1000

const POOL_INDEXES = Array.from({ length: HOUSE_LIGHT_POOL_SIZE }, (_, index) => index)

// Pool FIXO de PointLights das residências (Sprint 00.2 / P1). Ver
// lib/game/nightLights.ts para o motivo. O grupo fica invisível de dia (as
// luzes não entram na contagem, programas idênticos à baseline) e visível à
// noite com exatamente HOUSE_LIGHT_POOL_SIZE luzes, ocupadas ou não.
// `intensity` (0..1, Sprint 02) acompanha a escuridão do céu no anoitecer e no
// amanhecer (lib/game/dayNight.ts). Só muda uniforms: a contagem de luzes do
// pool continua dependendo apenas de `isNight`.
export function HouseLightPool({ buildings, isNight, intensity = 1 }: { buildings: Building[]; isNight: boolean; intensity?: number }) {
  const group = useRef<Group | null>(null)
  const lights = useRef<Array<PointLight | null>>([])
  const sinceAssign = useRef(Number.POSITIVE_INFINITY)
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls) as unknown as { target?: Vector3 } | null

  const anchors = useMemo(() => houseLightAnchors(buildings), [buildings])
  const signature = useMemo(() => materialSignature(buildings), [buildings])

  // Nova ocupação/demolição ou troca dia/noite: reatribui no próximo quadro.
  useEffect(() => {
    sinceAssign.current = Number.POSITIVE_INFINITY
  }, [anchors, isNight, intensity])

  useFrame((_, delta) => {
    if (!isNight) return
    sinceAssign.current += delta
    if (sinceAssign.current < REASSIGN_INTERVAL_S) return
    sinceAssign.current = 0
    const focus = controls?.target ?? camera.position
    const chosen = selectNearestAnchors(anchors, focus.x, focus.z, HOUSE_LIGHT_POOL_SIZE)
    for (const index of POOL_INDEXES) {
      const light = lights.current[index]
      if (!light) continue
      const anchor = chosen[index]
      if (anchor) {
        light.position.set(anchor.x, anchor.y, anchor.z)
        light.intensity = HOUSE_LIGHT_INTENSITY * intensity
      } else {
        light.intensity = 0
      }
    }
  })

  // Pré-compila a OUTRA variante (noite se agora é dia, e vice-versa) para
  // que o anoitecer/amanhecer não compile shaders. O three.js guarda os
  // programas por material, então a troca posterior só reusa o programa.
  // `compile` é síncrono: a visibilidade é restaurada antes do próximo quadro.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const pool = group.current
      if (!pool) return
      const current = pool.visible
      pool.visible = !current
      try {
        gl.compileAsync(scene, camera).catch(() => undefined)
      } finally {
        pool.visible = current
      }
    }, PRECOMPILE_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [signature, gl, scene, camera])

  return (
    <group ref={group} visible={isNight}>
      {POOL_INDEXES.map((index) => (
        <pointLight
          key={index}
          ref={(light) => {
            lights.current[index] = light
          }}
          position={[0, -50, 0]}
          color={HOUSE_LIGHT_COLOR}
          intensity={0}
          distance={HOUSE_LIGHT_DISTANCE}
          decay={HOUSE_LIGHT_DECAY}
        />
      ))}
    </group>
  )
}
