"use client"

import { useCallback, useMemo, useSyncExternalStore } from "react"

import type { TimeStage } from "@/lib/game/clock"
import { getDayNightState, normalizeClockStart } from "@/lib/game/dayNight"
import { subscribeVisualClock, visualClockNow } from "@/lib/debug/visualClock"

// Estado dia/noite dos PRÉDIOS (janelas e luzes das residências), derivado do
// mesmo relógio e da mesma curva do céu (lib/game/dayNight.ts, Sprint 02).
//
// - Verifica o relógio 1 vez por segundo (setInterval), nunca por quadro.
// - O snapshot é uma string primitiva ("NIGHT:0.75"): o React só
//   re-renderiza quando o estágio ou o degrau de intensidade muda (algumas
//   vezes por anoitecer/amanhecer), e não a cada segundo.
// - Não depende da resposta do servidor (SYNC_TIME_STAGE): a aparência não
//   fica presa ao estágio anterior se a rede falhar, e é igual após um F5.

export interface DayNightVisual {
  stage: TimeStage
  isNight: boolean
  nightIntensity: number
}

const CHECK_INTERVAL_MS = 1_000
const DEFAULT_KEY = "DAY:0"

function visualKey(start: number | null, now: number) {
  if (start === null) return DEFAULT_KEY
  const state = getDayNightState(start, visualClockNow(start, now))
  return `${state.stage}:${state.nightIntensity}`
}

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, CHECK_INTERVAL_MS)
  // DebugTools (02.1): o relógio visual muda na hora, sem esperar o próximo segundo.
  const unsubscribe = subscribeVisualClock(onChange)
  return () => {
    window.clearInterval(id)
    unsubscribe()
  }
}

export function useDayNightVisual(clockStartedAt: unknown): DayNightVisual {
  const start = normalizeClockStart(clockStartedAt)
  const getSnapshot = useCallback(() => visualKey(start, Date.now()), [start])
  const key = useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_KEY)
  return useMemo(() => {
    const [stage, intensity] = key.split(":")
    const isNight = stage === "NIGHT"
    return { stage: isNight ? "NIGHT" : "DAY", isNight, nightIntensity: Number(intensity) || 0 }
  }, [key])
}
