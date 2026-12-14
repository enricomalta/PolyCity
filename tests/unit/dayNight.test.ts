import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { createGameClock, getGameMinuteOfDayPrecise } from "@/lib/game/clock"
import {
  createStageSyncTracker,
  DAY_NIGHT_PALETTE,
  getDaylightFactor,
  getDayNightLighting,
  getDayNightState,
  getNightIntensity,
  normalizeClockStart,
  NIGHT_INTENSITY_STEPS,
  STAGE_SYNC_MAX_ATTEMPTS,
  STAGE_SYNC_MAX_RETRY_MS,
  STAGE_SYNC_RETRY_MS,
  stageSyncRetryDelay,
} from "@/lib/game/dayNight"
import { REAL_MINUTE, REAL_SECOND, T0 } from "../support/clock"

// Matriz: Relógio e tempo (CLK-xx). Sprint 02 — dia/noite, céu, iluminação e
// sincronização. O relógio começa às 07:00 (minuto 420) e 1 s real = 1 min.

/** Instante real em que o relógio iniciado em T0 marca `hh:mm` do dia `day`. */
const at = (hh: number, mm = 0, day = 1) => T0 + ((day - 1) * 1440 + hh * 60 + mm - 420) * REAL_SECOND

// Fórmula da baseline (LiveDayNightController antes da Sprint 02), reescrita
// aqui como referência independente para provar que a curva foi preservada.
function baselineDaylight(minute: number) {
  const smoothstep = (a: number, b: number, value: number) => {
    const t = Math.max(0, Math.min(1, (value - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  return Math.min(smoothstep(300, 420, minute), 1 - smoothstep(1080, 1200, minute))
}

describe("Sprint 02 — curva dia/noite (fonte única)", () => {
  it("CLK-17: curva idêntica à baseline em todos os minutos do dia; pontos de referência", () => {
    for (let minute = 0; minute < 1440; minute++) {
      expect(getDaylightFactor(minute)).toBeCloseTo(baselineDaylight(minute), 12)
    }
    expect(getDaylightFactor(0)).toBe(0)
    expect(getDaylightFactor(5 * 60)).toBe(0)
    expect(getDaylightFactor(6 * 60)).toBeCloseTo(0.5)
    expect(getDaylightFactor(7 * 60)).toBe(1)
    expect(getDaylightFactor(12 * 60)).toBe(1)
    expect(getDaylightFactor(18 * 60)).toBe(1)
    expect(getDaylightFactor(19 * 60)).toBeCloseTo(0.5)
    expect(getDaylightFactor(20 * 60)).toBe(0)
    expect(getDaylightFactor(1440 + 12 * 60)).toBe(1)
    expect(getDaylightFactor(-60)).toBe(0)
  })

  it("CLK-18: visual noturno preservado — paleta e intensidades iguais às da baseline", () => {
    expect(DAY_NIGHT_PALETTE.skyNight).toBe("#18243d")
    expect(DAY_NIGHT_PALETTE.skyDay).toBe("#9fc9e8")
    expect(DAY_NIGHT_PALETTE.groundNight).toBe("#111827")
    expect(DAY_NIGHT_PALETTE.groundDay).toBe("#4a6b3a")
    expect(DAY_NIGHT_PALETTE.hemisphereNight).toBe("#445b92")
    expect(DAY_NIGHT_PALETTE.hemisphereDay).toBe("#dcefff")
    const night = getDayNightLighting(0)
    expect([night.ambientIntensity, night.hemisphereIntensity, night.directionalIntensity]).toEqual([0.28, 0.16, 0.35])
    const day = getDayNightLighting(1)
    expect(day.ambientIntensity).toBeCloseTo(0.75)
    expect(day.hemisphereIntensity).toBeCloseTo(0.7)
    expect(day.directionalIntensity).toBeCloseTo(1.5)
    // Fora de 0..1 é limitado (sem luz negativa ou acima do dia pleno).
    expect(getDayNightLighting(-1)).toEqual(night)
    expect(getDayNightLighting(2)).toEqual(day)
  })

  it("CLK-19: equivalência após F5 — o estado num instante não depende do histórico (18h, 19h, noite, amanhecer, virada)", () => {
    // O relógio começa às 07:00 do dia 1: madrugada e amanhecer são do dia 2.
    const moments = [at(18), at(19), at(23, 30), at(23, 59), at(0, 0, 2), at(5, 30, 2), at(6, 0, 2), at(8, 0, 2)]
    // "Cena aberta desde cedo": percorre o dia inteiro em ordem, segundo a segundo.
    const continuous = new Map<number, ReturnType<typeof getDayNightState>>()
    for (let now = at(7); now <= at(8, 0, 2); now += REAL_SECOND) {
      const state = getDayNightState(T0, now)
      if (moments.includes(now)) continuous.set(now, state)
    }
    // "F5": cálculo isolado, em ordem invertida.
    for (const now of [...moments].reverse()) {
      expect(getDayNightState(T0, now)).toEqual(continuous.get(now))
    }
    expect(getDayNightState(T0, at(19)).daylight).toBeCloseTo(0.5)
    expect(getDayNightState(T0, at(23, 30)).daylight).toBe(0)
  })

  it("CLK-20: reabrir após período offline mostra o mesmo estado do horário equivalente (3 dias depois)", () => {
    for (const [hh, mm] of [[19, 0], [2, 0], [6, 30], [12, 0]] as const) {
      const fresh = getDayNightState(T0, at(hh, mm, 2))
      const afterOffline = getDayNightState(T0, at(hh, mm, 5) + 250)
      expect(afterOffline.stage).toBe(fresh.stage)
      expect(afterOffline.nightIntensity).toBe(fresh.nightIntensity)
      expect(afterOffline.daylight).toBeCloseTo(fresh.daylight, 1)
    }
  })

  it("CLK-21: transições contínuas — sem saltos entre amostras de 100 ms e monótonas no entardecer/amanhecer", () => {
    let previous = getDayNightState(T0, at(7)).daylight
    let maxJump = 0
    for (let now = at(7) + 100; now <= at(7, 0, 2); now += 100) {
      const current = getDayNightState(T0, now).daylight
      maxJump = Math.max(maxJump, Math.abs(current - previous))
      if (now > at(18) && now <= at(20)) expect(current).toBeLessThanOrEqual(previous + 1e-12)
      if (now > at(5, 0, 2) && now <= at(7, 0, 2)) expect(current).toBeGreaterThanOrEqual(previous - 1e-12)
      previous = current
    }
    // Pior caso da curva: derivada máxima 1,5/120 por minuto ≈ 0,0021 por 100 ms.
    expect(maxJump).toBeLessThan(0.003)
  })

  it("CLK-22: mesma fonte de tempo — minuto e estágio visuais coincidem com createGameClock a cada segundo (3 dias)", () => {
    for (let s = 0; s <= 3 * 1440; s++) {
      const now = T0 + s * REAL_SECOND
      const clock = createGameClock(T0, now)
      const state = getDayNightState(T0, now)
      expect(Math.floor(state.minuteOfDay)).toBe(clock.hour * 60 + clock.minute)
      expect(state.stage).toBe(clock.stage)
    }
    // Instantes arbitrários (ms) também coincidem.
    for (const offset of [1, 499, 999, 1001, 21_000, 659_999, 660_000]) {
      const clock = createGameClock(T0, T0 + offset)
      expect(Math.floor(getGameMinuteOfDayPrecise(T0, T0 + offset))).toBe(clock.hour * 60 + clock.minute)
    }
  })

  it("CLK-23: janelas e luzes das casas — 0 de dia, acompanham a escuridão à noite, em degraus de 1/4", () => {
    expect(getNightIntensity("DAY", 0)).toBe(0)
    expect(getNightIntensity("NIGHT", 0)).toBe(1)
    expect(getDayNightState(T0, at(12)).nightIntensity).toBe(0)
    expect(getDayNightState(T0, at(18)).nightIntensity).toBe(0)
    expect(getDayNightState(T0, at(19)).nightIntensity).toBe(0.5)
    expect(getDayNightState(T0, at(20)).nightIntensity).toBe(1)
    expect(getDayNightState(T0, at(3, 0, 2)).nightIntensity).toBe(1)
    expect(getDayNightState(T0, at(5, 59, 2)).isNight).toBe(true)
    expect(getDayNightState(T0, at(6, 0, 2)).nightIntensity).toBe(0)
    const allowed = Array.from({ length: NIGHT_INTENSITY_STEPS + 1 }, (_, i) => i / NIGHT_INTENSITY_STEPS)
    let changes = 0
    let last = getDayNightState(T0, at(7)).nightIntensity
    for (let now = at(7); now <= at(7, 0, 2); now += REAL_SECOND) {
      const value = getDayNightState(T0, now).nightIntensity
      expect(allowed).toContain(value)
      if (value !== last) changes += 1
      last = value
    }
    // Prédios re-renderizam só nos degraus: poucas vezes por dia de jogo, nunca por quadro.
    expect(changes).toBeLessThanOrEqual(2 * NIGHT_INTENSITY_STEPS + 2)
  })

  it("CLK-24: clockStartedAt normalizado (número, data serializada, inválido)", () => {
    expect(normalizeClockStart(T0)).toBe(T0)
    expect(normalizeClockStart(new Date(T0).toISOString())).toBe(T0)
    expect(normalizeClockStart(null)).toBeNull()
    expect(normalizeClockStart(undefined)).toBeNull()
    expect(normalizeClockStart(Number.NaN)).toBeNull()
    expect(normalizeClockStart("não é data")).toBeNull()
    expect(normalizeClockStart("")).toBeNull()
  })
})

describe("Sprint 02 — sincronização do estágio de trabalho (SYNC_TIME_STAGE)", () => {
  it("CLK-25: sem transição não há pedido; na transição, exatamente um pedido por vez", () => {
    const tracker = createStageSyncTracker("DAY")
    for (let s = 0; s < 10; s++) expect(tracker.tick("DAY", T0 + s * REAL_SECOND)).toBe(false)
    expect(tracker.tick("NIGHT", T0 + 10 * REAL_SECOND)).toBe(true)
    // Pedido em andamento: nenhuma duplicata nas verificações seguintes.
    for (let s = 11; s < 30; s++) expect(tracker.tick("NIGHT", T0 + s * REAL_SECOND)).toBe(false)
    tracker.succeed()
    for (let s = 30; s < 60; s++) expect(tracker.tick("NIGHT", T0 + s * REAL_SECOND)).toBe(false)
    expect(tracker.snapshot()).toMatchObject({ pending: false, inFlight: false, attempts: 1 })
  })

  it("CLK-26: falha de rede é repetida após o intervalo mínimo (antes: nunca repetida até o F5)", () => {
    const tracker = createStageSyncTracker("DAY")
    expect(tracker.tick("NIGHT", T0)).toBe(true)
    tracker.fail(T0 + 200)
    expect(tracker.tick("NIGHT", T0 + 200 + STAGE_SYNC_RETRY_MS - 1)).toBe(false)
    expect(tracker.tick("NIGHT", T0 + 200 + STAGE_SYNC_RETRY_MS)).toBe(true)
    tracker.succeed()
    expect(tracker.snapshot()).toMatchObject({ pending: false, attempts: 2 })
  })

  it("CLK-27: espera exponencial limitada (5 s → 60 s); tentativas cobrem mais que um período; a transição seguinte reabre", () => {
    expect([1, 2, 3, 4, 5, 6, 50].map((n) => stageSyncRetryDelay(n))).toEqual([5_000, 10_000, 20_000, 40_000, 60_000, 60_000, 60_000])
    const tracker = createStageSyncTracker("DAY")
    let now = T0
    const sentAt: number[] = []
    // Rede indisponível por 30 min reais, verificação a 1 Hz.
    for (let s = 0; s < 30 * 60; s++) {
      now += REAL_SECOND
      if (tracker.tick("NIGHT", now)) {
        sentAt.push(now)
        tracker.fail(now)
      }
    }
    expect(sentAt).toHaveLength(STAGE_SYNC_MAX_ATTEMPTS)
    // Nunca mais de 1 pedido por minuto depois da 5ª falha (sem martelar o servidor).
    for (let i = 5; i < sentAt.length; i++) expect(sentAt[i] - sentAt[i - 1]).toBeGreaterThanOrEqual(STAGE_SYNC_MAX_RETRY_MS)
    // As tentativas cobrem mais de 12 min reais (um período DAY ou NIGHT inteiro).
    expect(sentAt[sentAt.length - 1] - sentAt[0]).toBeGreaterThan(12 * REAL_MINUTE)
    expect(tracker.tick("DAY", now + REAL_MINUTE)).toBe(true)
  })

  it("CLK-28: nova transição durante um pedido em andamento continua pendente após a resposta", () => {
    const tracker = createStageSyncTracker("DAY")
    expect(tracker.tick("NIGHT", T0)).toBe(true)
    expect(tracker.tick("DAY", T0 + REAL_SECOND)).toBe(false)
    tracker.succeed()
    expect(tracker.snapshot().pending).toBe(true)
    expect(tracker.tick("DAY", T0 + 2 * REAL_SECOND)).toBe(true)
  })
})

describe("Sprint 02 — guarda de regressão do controlador da cena", () => {
  // Só o código: comentários (que explicam o defeito antigo) são removidos.
  const scene = readFileSync("components/game/CityScene.tsx", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")

  it("UI-40: o controlador dia/noite não usa clock.getDelta() e deriva o quadro do relógio compartilhado", () => {
    // getDelta() dentro do useFrame devolve ~0 (o R3F já consumiu o delta):
    // essa era a causa do céu congelado até o F5.
    expect(scene).not.toMatch(/getDelta\s*\(/)
    // 02.1: o instante passa pelo relógio visual do DebugTools (em "real" = Date.now()).
    expect(scene).toMatch(/getDayNightState\(start, visualClockNow\(start, Date\.now\(\)\)\)/)
    // Fundo e neblina não dependem mais do estágio do servidor (sem recriação a cada troca).
    expect(scene).not.toMatch(/skyColor/)
    expect(scene).toMatch(/timeStage=\{workStage\}/)
  })
})
