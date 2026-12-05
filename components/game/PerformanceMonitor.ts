"use client"

import { useEffect } from "react"

import {
  useFrame,
  useThree,
} from "@react-three/fiber"

import {
  recordFrame,
  startPerformanceMonitor,
} from "@/lib/game/performance/performance"

// Roda ANTES de todos os outros useFrame (prioridade negativa não assume o
// loop de render do R3F). Lê os contadores do renderizador acumulados no
// quadro anterior — sombra, ContactShadows e cena principal — e zera para o
// próximo quadro. Com autoReset ligado, gl.info guardava só a última chamada
// de render, não o total do quadro (Sprint 00.2).
const MONITOR_PRIORITY = -1000

export function PerformanceMonitor() {
  const get = useThree((state) => state.get)

  useEffect(() => {
    startPerformanceMonitor()
    return () => {
      get().gl.info.autoReset = true
    }
  }, [get])

  useFrame(({ gl }) => {
    const info = gl.info
    if (info.autoReset) {
      // Primeiro quadro: os contadores atuais são de uma única chamada de
      // render; a partir daqui acumulam o quadro inteiro.
      info.autoReset = false
      recordFrame(null)
    } else {
      recordFrame({
        calls: info.render.calls,
        triangles: info.render.triangles,
        points: info.render.points,
        lines: info.render.lines,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        programs: info.programs?.length ?? 0,
      })
    }
    info.reset()
  }, MONITOR_PRIORITY)

  return null
}
