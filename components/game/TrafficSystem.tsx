"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useFrame } from "@react-three/fiber"
import type * as THREE from "three"

import type { Building, Citizen } from "@/types/city"
import { tileToWorld } from "@/lib/game/constants"
import {
  TRAFFIC_LIMITS,
  TrafficController,
  carPose,
  speedFactor,
  type TripCompletion,
  type TripDelivery,
} from "@/lib/game/trafficController"

// Intervalo (segundos reais, na velocidade 1×) entre tentativas de gerar um
// veículo. Acelera com a simulação (mínimo de 0,2 s).
const SPAWN_INTERVAL_MIN = 1
const SPAWN_INTERVAL_MAX = 2

// Cadência de envio das chegadas. Cenário: um lote a cada 2,5 s (um único
// comando `traffic.completeTrips`, sem requisição por veículo). Cidade
// oficial: as ações individuais de sempre (OCCUPY / ARRIVE_*), uma por vez.
const FLUSH_MS = { official: 500, scenario: 2_500 } as const
const BATCH_SIZE = { official: 5, scenario: TRAFFIC_LIMITS.MAX_BATCH } as const

interface RenderedCar {
  id: string
  start: { x: number; z: number; heading: number }
}

export type CompleteTrips = (items: TripCompletion[], sourceKey: string) => Promise<TripDelivery>

// Renderiza e anima o tráfego. Toda a regra de ciclo de vida (um veículo por
// cidadão + finalidade, confirmação pelo estado do servidor, cancelamento,
// espera após recusa, pausa) vive em lib/game/trafficController.ts.
export function TrafficSystem({
  buildings,
  citizens,
  timeStage,
  paused,
  speed,
  sourceKind,
  sourceKey,
  completeTrips,
}: {
  buildings: Building[]
  citizens: Citizen[]
  timeStage: "DAY" | "NIGHT"
  paused: boolean
  speed: number
  sourceKind: "official" | "scenario"
  /** "official" ou o id do cenário: chegadas nunca vão para outra fonte. */
  sourceKey: string
  completeTrips: CompleteTrips
}) {
  // Instância estável por montagem (o CityScene remonta ao trocar de fonte).
  const [controller] = useState(() => new TrafficController())
  const [groups] = useState(() => new Map<string, THREE.Group>())

  // Lista de veículos desenhados: espelho do controlador, atualizada só quando
  // um veículo nasce, chega ou é cancelado (não a cada quadro).
  const [cars, setCars] = useState<RenderedCar[]>([])
  const renderedVersion = useRef(-1)
  const syncRender = useCallback(() => {
    if (renderedVersion.current === controller.version) return
    renderedVersion.current = controller.version
    setCars(controller.listCars().map((car) => ({ id: car.id, start: carPose(car) })))
  }, [controller])

  // Estado autoritativo → controlador (cancela veículos sem necessidade).
  useEffect(() => {
    controller.setInputs({ buildings, citizens, timeStage, paused, speed })
    syncRender()
  }, [controller, buildings, citizens, timeStage, paused, speed, syncRender])

  // Troca de fonte (oficial ↔ cenário): nada do mundo anterior sobrevive.
  useEffect(() => {
    return () => controller.reset()
  }, [controller, sourceKey])

  // Agendador de geração — um único timer; não reinicia a cada mudança de
  // estado (o controlador já tem os candidatos atuais).
  const speedRef = useRef(speed)
  useEffect(() => {
    speedRef.current = speed
  }, [speed])
  useEffect(() => {
    let cancelled = false
    let timeoutId: number
    const schedule = () => {
      const base = SPAWN_INTERVAL_MIN + Math.random() * (SPAWN_INTERVAL_MAX - SPAWN_INTERVAL_MIN)
      const delay = Math.max(0.2, base / speedFactor(speedRef.current))
      timeoutId = window.setTimeout(() => {
        if (cancelled) return
        if (controller.trySpawn()) syncRender()
        schedule()
      }, delay * 1000)
    }
    schedule()
    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [controller, syncRender])

  // Envio das chegadas: um lote por vez, nunca durante a pausa.
  const completeRef = useRef(completeTrips)
  useEffect(() => {
    completeRef.current = completeTrips
  }, [completeTrips])
  useEffect(() => {
    let flushing = false
    const flush = async () => {
      if (flushing) return
      const batch = controller.drainCompletions(BATCH_SIZE[sourceKind])
      if (batch.length === 0) return
      flushing = true
      try {
        const delivery = await completeRef.current(batch, sourceKey)
        controller.confirm(batch, delivery)
      } catch {
        controller.confirm(batch, { delivered: [], buildings: null, citizens: null })
      } finally {
        flushing = false
      }
    }
    const intervalId = window.setInterval(() => void flush(), FLUSH_MS[sourceKind])
    return () => window.clearInterval(intervalId)
  }, [controller, sourceKind, sourceKey])

  // Pontes elevam o veículo.
  const bridges = useMemo(() => {
    const set = new Set<string>()
    for (const b of buildings) if (b.type === "BRIDGE") set.add(`${b.x}:${b.z}`)
    return set
  }, [buildings])

  useFrame((_, delta) => {
    // Pausado: `step` não move nada (os veículos ficam onde estão).
    controller.step(Math.min(delta, 0.25))
    const heightAt = (x: number, z: number) => (bridges.has(`${x}:${z}`) ? 0.72 : 0.12)
    for (const car of controller.listCars()) {
      const group = groups.get(car.id)
      if (!group) continue
      const pose = carPose(car)
      const y = heightAt(pose.from.x, pose.from.z) + (heightAt(pose.to.x, pose.to.z) - heightAt(pose.from.x, pose.from.z)) * car.progress
      group.position.set(tileToWorld(pose.x), y, tileToWorld(pose.z))
      group.rotation.y = pose.heading
    }
    syncRender()
  })

  return (
    <>
      {cars.map((car) => (
        <CarMesh
          key={car.id}
          id={car.id}
          groups={groups}
          start={car.start}
        />
      ))}
    </>
  )
}

function CarMesh({
  id,
  groups,
  start,
}: {
  id: string
  groups: Map<string, THREE.Group>
  start: { x: number; z: number; heading: number }
}) {
  const register = useCallback(
    (group: THREE.Group | null) => {
      if (group) groups.set(id, group)
      else groups.delete(id)
    },
    [groups, id],
  )
  return (
    <group ref={register} position={[tileToWorld(start.x), 0.12, tileToWorld(start.z)]} rotation={[0, start.heading, 0]}>
      <mesh castShadow position={[0, 0.05, 0]}>
        <boxGeometry args={[0.34, 0.16, 0.55]} />
        <meshStandardMaterial color="#d64545" flatShading />
      </mesh>
      <mesh position={[0, 0.13, -0.03]}>
        <boxGeometry args={[0.26, 0.1, 0.28]} />
        <meshStandardMaterial color="#cfe8ff" flatShading />
      </mesh>
    </group>
  )
}
