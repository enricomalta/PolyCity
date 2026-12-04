import { vi } from "vitest"

// Relógio controlável. Apenas `Date` é falsificado: timers reais continuam
// funcionando (o Firestore em memória usa microtasks/setImmediate para
// simular a latência e permitir intercalação de operações concorrentes).
// Nunca usar sleep real para simular a passagem de dias.

export const REAL_SECOND = 1_000
export const REAL_MINUTE = 60 * REAL_SECOND
export const REAL_HOUR = 60 * REAL_MINUTE
export const REAL_DAY = 24 * REAL_HOUR

// Instante base fixo e arbitrário (UTC) usado pelas fixtures.
export const T0 = Date.UTC(2026, 0, 5, 12, 0, 0)

export function freezeTime(at: number = T0) {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(at)
  return {
    now: () => Date.now(),
    set: (ms: number) => vi.setSystemTime(ms),
    advance: (ms: number) => vi.setSystemTime(Date.now() + ms),
  }
}
