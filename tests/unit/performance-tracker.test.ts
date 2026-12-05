import { describe, expect, it } from "vitest"
import {
  describeCityStateChange,
  FREEZE_THRESHOLD_MS,
  PerformanceTracker,
  type RendererSample,
} from "@/lib/game/performance/tracker"

// Matriz: Desempenho (PERF-xx). Sprint 00.2 — DevTools (F3): precisão das
// métricas, distinção entre "sem amostras" e congelamento real, histórico
// que não some a cada atualização de 250 ms.

function setup() {
  let now = 1_000
  let hidden = false
  const tracker = new PerformanceTracker({ now: () => now, isHidden: () => hidden })
  return {
    tracker,
    advance: (ms: number) => {
      now += ms
    },
    setHidden: (value: boolean) => {
      hidden = value
    },
    now: () => now,
  }
}

const renderer = (programs = 11, extra: Partial<RendererSample> = {}): RendererSample => ({
  calls: 1168,
  triangles: 16295,
  points: 0,
  lines: 0,
  geometries: 845,
  textures: 5,
  programs,
  ...extra,
})

// `n` quadros com intervalo `dt`.
function frames(ctx: ReturnType<typeof setup>, n: number, dt: number, sample: RendererSample | null = renderer()) {
  for (let i = 0; i < n; i += 1) {
    ctx.advance(dt)
    ctx.tracker.recordFrame(sample)
  }
}

describe("PERF — DevTools / rastreador de desempenho", () => {
  it("PERF-22: antes do primeiro quadro é 'aguardando' (null), nunca 0", () => {
    const ctx = setup()
    const snap = ctx.tracker.snapshot()
    expect(snap.status).toBe("WAITING")
    expect(snap.fps).toBeNull()
    expect(snap.frameTime).toBeNull()
    expect(snap.frameMax60s).toBeNull()
    expect(snap.renderer).toBeNull()
  })

  it("PERF-23: FPS, frame time, p95/p99 e máximo corretos em ritmo estável", () => {
    const ctx = setup()
    ctx.tracker.recordFrame(renderer())
    frames(ctx, 600, 1000 / 60) // 10 s a 60 Hz
    const snap = ctx.tracker.snapshot()
    expect(snap.status).toBe("OK")
    expect(snap.fps).toBeGreaterThanOrEqual(59)
    expect(snap.fps).toBeLessThanOrEqual(61)
    expect(snap.frameTime).toBeCloseTo(16.67, 1)
    expect(snap.frameP95).toBeCloseTo(16.67, 1)
    expect(snap.frameP99).toBeCloseTo(16.67, 1)
    expect(snap.frameMax60s).toBeCloseTo(16.67, 1)
    expect(snap.fpsMin).toBeGreaterThanOrEqual(59)
    expect(snap.fpsMax).toBeLessThanOrEqual(61)
    expect(snap.freezeCount).toBe(0)
    expect(snap.renderer?.calls).toBe(1168)
  })

  it("PERF-24: leitura sem quadros novos é 'sem amostras', e o histórico continua", () => {
    const ctx = setup()
    ctx.tracker.recordFrame(renderer())
    frames(ctx, 120, 1000 / 60)
    ctx.tracker.snapshot()
    ctx.advance(100) // < limiar de congelamento, nenhum quadro
    const snap = ctx.tracker.snapshot()
    expect(snap.status).toBe("NO_SAMPLES")
    expect(snap.ongoingFreezeMs).toBeNull()
    // FPS do último segundo ainda é medido — não vira 0.
    expect(snap.fps).toBeGreaterThan(50)
    expect(snap.frameMax60s).toBeCloseTo(16.67, 1)
  })

  it("PERF-25: congelamento real vira evento que sobrevive às leituras de 250 ms", () => {
    const ctx = setup()
    ctx.tracker.recordFrame(renderer(11))
    frames(ctx, 60, 1000 / 60)
    // Pausa de 900 ms em andamento: aparece como 'parado há'.
    ctx.advance(900)
    const during = ctx.tracker.snapshot()
    expect(during.ongoingFreezeMs).toBeCloseTo(900, 6)
    expect(during.fps).toBeGreaterThanOrEqual(0)
    // O quadro que encerra a pausa traz 10 programas novos (compilação).
    ctx.tracker.recordFrame(renderer(21))
    frames(ctx, 60, 1000 / 60, renderer(21))
    // 20 leituras do painel (5 s) com quadros normais entre elas.
    for (let i = 0; i < 20; i += 1) {
      frames(ctx, 15, 1000 / 60, renderer(21))
      ctx.tracker.snapshot()
    }
    const snap = ctx.tracker.snapshot()
    expect(snap.freezeCount).toBe(1)
    expect(snap.freezeWorstMs).toBeCloseTo(900, 6)
    expect(snap.freezes[0].programsDelta).toBe(10)
    expect(snap.freezes[0].longTask).toBe(false)
    expect(snap.programCompilations).toBe(10)
    // Ainda está no máximo dos últimos 60 s, e no p99.
    expect(snap.frameMax60s).toBeGreaterThan(FREEZE_THRESHOLD_MS)
    // Só o reset apaga.
    ctx.tracker.reset()
    expect(ctx.tracker.snapshot().freezeCount).toBe(0)
  })

  it("PERF-26: congelamento com Long Task sobreposta é marcado como da thread principal", () => {
    const ctx = setup()
    ctx.tracker.recordFrame(renderer())
    frames(ctx, 10, 16)
    const start = ctx.now()
    ctx.tracker.recordLongTask(start + 5, 400)
    ctx.advance(420)
    ctx.tracker.recordFrame(renderer())
    const event = ctx.tracker.snapshot().freezes[0]
    expect(event.longTask).toBe(true)
    expect(event.longTaskMs).toBe(400)
    // Long Task fora da pausa não conta.
    ctx.tracker.recordLongTask(ctx.now() + 10_000, 80)
    ctx.advance(300)
    ctx.tracker.recordFrame(renderer())
    expect(ctx.tracker.snapshot().freezes[1].longTask).toBe(false)
    expect(ctx.tracker.snapshot().longTaskCount).toBe(2)
    expect(ctx.tracker.snapshot().longTaskMaxMs).toBe(400)
  })

  it("PERF-27: correlação com atualização do estado da cidade", () => {
    const ctx = setup()
    ctx.tracker.recordFrame(renderer())
    frames(ctx, 10, 16)
    ctx.tracker.recordStateUpdate("ocupação 10→11")
    ctx.advance(30)
    ctx.tracker.recordFrame(renderer())
    ctx.advance(500)
    ctx.tracker.recordFrame(renderer())
    const event = ctx.tracker.snapshot().freezes[0]
    expect(event.stateUpdateLabel).toBe("ocupação 10→11")
    expect(event.stateUpdateMsBefore).toBe(30)
    // Atualização antiga (> 1 s antes do início da pausa) não é correlacionada.
    frames(ctx, 100, 16)
    ctx.advance(400)
    ctx.tracker.recordFrame(renderer())
    expect(ctx.tracker.snapshot().freezes[1].stateUpdateLabel).toBeNull()
  })

  it("PERF-28: aba oculta é identificada como suspensão (pausa não é do jogo)", () => {
    const ctx = setup()
    ctx.tracker.recordFrame(renderer())
    frames(ctx, 10, 16)
    ctx.setHidden(true)
    ctx.tracker.markHidden()
    ctx.advance(5_000)
    expect(ctx.tracker.snapshot().status).toBe("HIDDEN")
    expect(ctx.tracker.snapshot().ongoingFreezeMs).toBeNull()
    ctx.setHidden(false)
    ctx.tracker.recordFrame(renderer())
    // Sprint 00.2 r3: suspensão registrada à parte, nunca como congelamento.
    const snap = ctx.tracker.snapshot()
    expect(snap.freezeCount).toBe(0)
    expect(snap.freezes).toHaveLength(0)
    expect(snap.suspensionCount).toBe(1)
    expect(snap.suspensions[0].hiddenMs).toBe(5_000)
  })

  it("PERF-29: descrição das mudanças de estado", () => {
    const base = { buildings: 10, occupied: 3, citizens: 6, timeStage: "DAY", money: 100 }
    expect(describeCityStateChange(null, base)).toBe("estado inicial")
    expect(describeCityStateChange(base, { ...base, occupied: 4, citizens: 9 })).toBe("ocupação 3→4, cidadãos 6→9")
    expect(describeCityStateChange(base, { ...base, timeStage: "NIGHT" })).toBe("período DAY→NIGHT")
    expect(describeCityStateChange(base, { ...base, money: 120 })).toBe("economia")
    expect(describeCityStateChange(base, { ...base, buildings: 11 })).toBe("construções 10→11")
  })

  it("PERF-30: histórico limitado a 60 s (memória constante)", () => {
    const ctx = setup()
    ctx.tracker.recordFrame(renderer())
    ctx.advance(10)
    ctx.tracker.recordFrame(renderer())
    ctx.advance(300) // congelamento antigo
    ctx.tracker.recordFrame(renderer())
    frames(ctx, 65 * 60, 1000 / 60)
    const snap = ctx.tracker.snapshot()
    expect(snap.frames60s).toBeLessThanOrEqual(60 * 60 + 1)
    expect(snap.frameMax60s).toBeLessThan(20)
    // O evento de congelamento continua registrado (só some no reset).
    expect(snap.freezeCount).toBe(1)
  })
})
