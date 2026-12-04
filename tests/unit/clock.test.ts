import { describe, expect, it } from "vitest"
import {
  DEFAULT_GAME_CLOCK_CONFIG,
  createGameClock,
  formatGameTime,
  getElapsedGameDays,
  getElapsedGameMinutes,
  getTimeStage,
} from "@/lib/game/clock"
import { REAL_MINUTE, REAL_SECOND, T0 } from "../support/clock"

// Matriz: Relógio e tempo (CLK-xx). Ver docs/BASELINE_0.6.0.2.md.
// Contrato preservado pelo PROMPT_MESTRE: 1 s real = 1 min de jogo e
// 24 min reais = 1 dia de jogo. O relógio começa às 07:00 do dia 1.

describe("lib/game/clock — createGameClock", () => {
  it("CLK-01: configuração padrão é 24 min reais por dia, iniciando às 07:00", () => {
    expect(DEFAULT_GAME_CLOCK_CONFIG).toEqual({ realMinutesPerGameDay: 24, initialGameMinute: 420 })
    expect(createGameClock(T0, T0)).toEqual({ day: 1, hour: 7, minute: 0, totalMinutes: 420, stage: "DAY" })
  })

  it("CLK-02: 1 segundo real avança exatamente 1 minuto de jogo (meio de cada segundo, 3 dias)", () => {
    // Amostra no meio de cada segundo. Nas fronteiras EXATAS de segundo existe
    // um erro de ponto flutuante conhecido (KD-01, tests/regression/pending).
    for (let seconds = 0; seconds <= 3 * 24 * 60; seconds++) {
      const clock = createGameClock(T0, T0 + seconds * REAL_SECOND + 500)
      expect(clock.totalMinutes).toBe(420 + seconds)
    }
  })

  it("CLK-03: frações de segundo não avançam o minuto (floor)", () => {
    expect(createGameClock(T0, T0 + 999).totalMinutes).toBe(420)
    expect(createGameClock(T0, T0 + 1000).totalMinutes).toBe(421)
  })

  it("CLK-04: 24 minutos reais equivalem a 1 dia de jogo", () => {
    const later = createGameClock(T0, T0 + 24 * REAL_MINUTE)
    expect(later.day).toBe(2)
    expect(later.hour).toBe(7)
    expect(later.minute).toBe(0)
    expect(later.totalMinutes - 420).toBe(1440)
  })

  it("CLK-05: virada de hora e de dia (23:59 → 00:00 do dia 2)", () => {
    // 07:00 + 1019 min = 23:59 do dia 1
    const beforeMidnight = createGameClock(T0, T0 + 1019 * REAL_SECOND)
    expect([beforeMidnight.day, beforeMidnight.hour, beforeMidnight.minute]).toEqual([1, 23, 59])
    const midnight = createGameClock(T0, T0 + 1020 * REAL_SECOND)
    expect([midnight.day, midnight.hour, midnight.minute]).toEqual([2, 0, 0])
  })

  it("CLK-06: tempo offline é reconstruído só a partir do timestamp (sem estado acumulado)", () => {
    const offline = 3 * 24 * REAL_MINUTE + 90 * REAL_SECOND // 3 dias + 90 min de jogo
    const clock = createGameClock(T0, T0 + offline)
    expect(clock.day).toBe(4)
    expect(formatGameTime(clock)).toBe("08:30")
  })

  it("CLK-07: instante anterior ao início não produz tempo negativo", () => {
    expect(createGameClock(T0, T0 - 10 * REAL_MINUTE).totalMinutes).toBe(420)
  })

  it("CLK-08: aceita configuração injetável (relógio parametrizável)", () => {
    const clock = createGameClock(T0, T0 + 12 * REAL_MINUTE, { realMinutesPerGameDay: 12, initialGameMinute: 0 })
    expect(clock.day).toBe(2)
    expect(clock.totalMinutes).toBe(1440)
  })
})

describe("lib/game/clock — dia/noite (getTimeStage)", () => {
  // Comportamento real do código: DIA de 06:00 até 17:59, NOITE de 18:00 até
  // 05:59. O comentário JSDoc do arquivo cita 20:00, o que diverge do código
  // (registrado em docs/SIMULACAO.md). O teste fixa o comportamento atual
  // como baseline, não como regra futura aprovada.
  it.each([
    [0, "NIGHT"],
    [5 * 60 + 59, "NIGHT"],
    [6 * 60, "DAY"],
    [12 * 60, "DAY"],
    [17 * 60 + 59, "DAY"],
    [18 * 60, "NIGHT"],
    [23 * 60 + 59, "NIGHT"],
  ] as const)("CLK-09: minuto %i → %s", (minute, stage) => {
    expect(getTimeStage(minute)).toBe(stage)
  })

  it("CLK-10: normaliza minutos fora de 0..1439 (negativos e > 1 dia)", () => {
    expect(getTimeStage(1440 + 6 * 60)).toBe("DAY")
    expect(getTimeStage(-60)).toBe("NIGHT")
  })

  it("CLK-11: transição dia→noite ocorre 11 min reais após o início (07:00 → 18:00)", () => {
    expect(createGameClock(T0, T0 + 659 * REAL_SECOND).stage).toBe("DAY")
    expect(createGameClock(T0, T0 + 660 * REAL_SECOND).stage).toBe("NIGHT")
  })
})

describe("lib/game/clock — utilitários", () => {
  it("CLK-12: formatGameTime usa HH:MM com zero à esquerda", () => {
    expect(formatGameTime({ day: 1, hour: 7, minute: 5, totalMinutes: 425, stage: "DAY" })).toBe("07:05")
  })

  it("CLK-13: minutos e dias decorridos entre relógios nunca são negativos", () => {
    const a = createGameClock(T0, T0)
    const b = createGameClock(T0, T0 + 30 * REAL_MINUTE)
    expect(getElapsedGameMinutes(a, b)).toBe(1800)
    expect(getElapsedGameDays(a, b)).toBe(1)
    expect(getElapsedGameMinutes(b, a)).toBe(0)
  })
})
