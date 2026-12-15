import { DEFAULT_GAME_CLOCK_CONFIG, MINUTES_PER_GAME_DAY, getGameMinuteOfDayPrecise } from "@/lib/game/clock"
import { ALLOWED_SPEEDS } from "./time"
import { sourceNow, subscribeActiveScenario } from "./activeScenario"

// ---------------------------------------------------------------------------
// Relógio VISUAL (DebugTools, Sprint 02.1) — só neste navegador.
//
// Afeta exclusivamente o céu, a iluminação e as janelas (CityScene e
// useDayNightVisual). NÃO altera o relógio do HUD, o estágio de trabalho
// enviado ao servidor (SYNC_TIME_STAGE), o caixa nem os cidadãos: é a
// separação "relógio visual ≠ avanço efetivo ≠ reconciliação econômica".
// Não persiste: recarregar a página volta ao relógio real.
//
// Integração com o cenário ativo (02.1): em "real", o instante base é o da
// FONTE ATIVA (lib/debug/activeScenario.ts) — cidade oficial = Date.now();
// cenário = instante virtual (pausado congela o céu; velocidade acelera).
// ---------------------------------------------------------------------------

export type VisualClockMode = "real" | "fixed" | "accelerated"

export interface VisualClockOverride {
  mode: VisualClockMode
  /** Minuto do dia (0..1439) para "fixed"; ponto de partida para "accelerated". */
  minuteOfDay: number
  speed: number
  /** Instante real em que o modo acelerado começou. */
  anchorRealMs: number
}

const MS_PER_GAME_MINUTE = (DEFAULT_GAME_CLOCK_CONFIG.realMinutesPerGameDay * 60_000) / MINUTES_PER_GAME_DAY

let override: VisualClockOverride = { mode: "real", minuteOfDay: 0, speed: 1, anchorRealMs: 0 }
const listeners = new Set<() => void>()

export function getVisualClockOverride(): VisualClockOverride {
  return override
}

export function subscribeVisualClock(listener: () => void): () => void {
  listeners.add(listener)
  // Trocar de fonte (entrar/sair do cenário, nova visão) muda o céu na hora.
  const unsubscribeSource = subscribeActiveScenario(listener)
  return () => {
    listeners.delete(listener)
    unsubscribeSource()
  }
}

export function setVisualClock(input: { mode: VisualClockMode; hour?: number; minute?: number; speed?: number }, realNow: number = Date.now()) {
  const hour = Math.min(23, Math.max(0, Math.floor(input.hour ?? 18)))
  const minute = Math.min(59, Math.max(0, Math.floor(input.minute ?? 0)))
  const speed = ALLOWED_SPEEDS.includes(Number(input.speed)) ? Number(input.speed) : 10
  override = input.mode === "real" ? { mode: "real", minuteOfDay: 0, speed: 1, anchorRealMs: 0 } : { mode: input.mode, minuteOfDay: hour * 60 + minute, speed, anchorRealMs: realNow }
  for (const l of listeners) l()
}

export function resetVisualClock() {
  setVisualClock({ mode: "real" })
}

/**
 * Instante a ser usado pelo dia/noite. Em "real" devolve o instante da fonte
 * ativa: sem cenário é exatamente `realNow` (comportamento da Sprint 02).
 */
export function visualClockNow(startedAt: number, realNow: number): number {
  const o = override
  if (o.mode === "real") return sourceNow(realNow)
  const current = getGameMinuteOfDayPrecise(startedAt, realNow)
  const elapsedGameMinutes = o.mode === "accelerated" ? (Math.max(0, realNow - o.anchorRealMs) * o.speed) / MS_PER_GAME_MINUTE : 0
  const target = (o.minuteOfDay + elapsedGameMinutes) % MINUTES_PER_GAME_DAY
  return realNow + (target - current) * MS_PER_GAME_MINUTE
}

/** Rótulo curto para o indicador fixo de "relógio visual ativo". */
export function visualClockLabel(realNow: number = Date.now()): string | null {
  const o = override
  if (o.mode === "real") return null
  const minutes = o.mode === "accelerated" ? (o.minuteOfDay + (Math.max(0, realNow - o.anchorRealMs) * o.speed) / MS_PER_GAME_MINUTE) % MINUTES_PER_GAME_DAY : o.minuteOfDay
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0")
  const mm = String(Math.floor(minutes % 60)).padStart(2, "0")
  return o.mode === "fixed" ? `fixo ${hh}:${mm}` : `${o.speed}× · ${hh}:${mm}`
}
