import { createGameClock, DEFAULT_GAME_CLOCK_CONFIG, MINUTES_PER_GAME_DAY } from "@/lib/game/clock"
import type { SandboxSimState } from "./types"

// ---------------------------------------------------------------------------
// Relógio virtual dos cenários experimentais (Sprint 02.1).
//
// O cenário guarda uma âncora (instante real ↔ instante virtual). Pausado, o
// instante virtual não muda; em execução, avança `speed` × o tempo real. Os
// saltos SEMPRE movem o instante virtual para frente: retroceder só por
// snapshot (nunca subtraindo timestamps), conforme a especificação.
// ---------------------------------------------------------------------------

/** Milissegundos reais por minuto de jogo (24 min reais por dia → 1000 ms). */
export const MS_PER_GAME_MINUTE = (DEFAULT_GAME_CLOCK_CONFIG.realMinutesPerGameDay * 60_000) / MINUTES_PER_GAME_DAY

export const ALLOWED_SPEEDS: readonly number[] = [0.5, 1, 2, 5, 10, 30, 60]

export function effectiveVirtualNow(sim: SandboxSimState, realNow: number): number {
  if (sim.paused) return sim.anchorVirtualMs
  const elapsed = Math.max(0, realNow - sim.anchorRealMs)
  return Math.floor(sim.anchorVirtualMs + elapsed * sim.speed)
}

/** Reancora o relógio no instante virtual `virtualNow` (após cada comando). */
export function reanchor(sim: SandboxSimState, realNow: number, virtualNow: number): SandboxSimState {
  return { ...sim, anchorRealMs: realNow, anchorVirtualMs: virtualNow }
}

export function simulatedLabel(clockStartedAt: number, virtualNow: number): string {
  const clock = createGameClock(clockStartedAt, virtualNow)
  return `Dia ${clock.day} ${String(clock.hour).padStart(2, "0")}:${String(clock.minute).padStart(2, "0")}`
}

/** Minutos de jogo até a PRÓXIMA ocorrência de hh:mm (1..1440; nunca 0). */
export function minutesUntilTimeOfDay(clockStartedAt: number, virtualNow: number, hour: number, minute: number): number {
  const clock = createGameClock(clockStartedAt, virtualNow)
  const current = clock.hour * 60 + clock.minute
  const target = hour * 60 + minute
  const delta = (target - current + MINUTES_PER_GAME_DAY) % MINUTES_PER_GAME_DAY
  return delta === 0 ? MINUTES_PER_GAME_DAY : delta
}

/** Minutos de jogo até o dia `day` no mesmo horário; null se o dia já passou. */
export function minutesUntilDay(clockStartedAt: number, virtualNow: number, day: number): number | null {
  const clock = createGameClock(clockStartedAt, virtualNow)
  if (day <= clock.day) return null
  return (day - clock.day) * MINUTES_PER_GAME_DAY
}

/**
 * Divide um salto em passos (granularidade). "single" = um passo; "hour"/"day"
 * = passos de 60/1440 min (o último pode ser menor).
 */
export function planAdvanceSteps(minutes: number, granularity: "single" | "hour" | "day"): number[] {
  if (granularity === "single") return [minutes]
  const size = granularity === "hour" ? 60 : MINUTES_PER_GAME_DAY
  const steps: number[] = []
  let remaining = minutes
  while (remaining > 0) {
    const step = Math.min(size, remaining)
    steps.push(step)
    remaining -= step
  }
  return steps
}
