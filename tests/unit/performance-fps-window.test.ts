import { describe, expect, it } from "vitest"
import { HITCH_THRESHOLD_MS, PerformanceTracker, WINDOW_MS } from "@/lib/game/performance/tracker"

// Matriz: Desempenho (PERF-xx). Sprint 00.2 — correção do FPS mín/méd/máx
// dos últimos 60 s do monitor F3. Relógio determinístico: os quadros chegam
// em instantes exatos (t0 + i × intervalo), sem aleatoriedade.
//
// Defeito validado pelo proprietário: renderização estável a ~75 FPS (frame
// 13,3 ms, p99 14 ms, 0 engasgos) com "FPS mínimo" oscilando entre 5 e ~42.

function clock(start = 10_000.37) {
  let now = start
  let hidden = false
  const tracker = new PerformanceTracker({ now: () => now, isHidden: () => hidden })
  return {
    tracker,
    get now() {
      return now
    },
    set now(value: number) {
      now = value
    },
    setHidden(value: boolean) {
      hidden = value
    },
  }
}

// Renderiza quadros em `fps` constantes até `until`, a partir do instante
// do último quadro; lê o painel a cada 250 ms (como o F3) e devolve as leituras.
function render(ctx: ReturnType<typeof clock>, fps: number, durationMs: number, onRead?: (time: number) => void) {
  const interval = 1000 / fps
  const start = ctx.now
  const frames = Math.round(durationMs / interval)
  let nextRead = Math.ceil(start / 250) * 250
  for (let i = 1; i <= frames; i += 1) {
    const at = start + i * interval
    if (onRead) {
      while (nextRead < at) {
        ctx.now = nextRead
        onRead(nextRead)
        nextRead += 250
      }
    }
    ctx.now = at
    ctx.tracker.recordFrame(null)
  }
}

describe("PERF — FPS mín/méd/máx dos últimos 60 s", () => {
  it("PERF-33: 75 FPS estáveis: mínimo, médio, máximo e atual ficam em 75 em todas as leituras de 250 ms", () => {
    const ctx = clock()
    ctx.tracker.recordFrame(null)
    const mins: number[] = []
    const maxs: number[] = []
    render(ctx, 75, 30_000)
    render(ctx, 75, 60_000, () => {
      const snap = ctx.tracker.snapshot()
      mins.push(snap.fpsMin!)
      maxs.push(snap.fpsMax!)
      expect(snap.fps).toBeGreaterThanOrEqual(74)
      expect(snap.fps).toBeLessThanOrEqual(76)
      expect(snap.fpsAvg).toBeGreaterThanOrEqual(74.5)
      expect(snap.fpsAvg).toBeLessThanOrEqual(75.5)
    })
    expect(mins.length).toBeGreaterThan(200)
    // Janela incompleta não pode aparecer como queda: o defeito dava 5–42.
    expect(Math.min(...mins)).toBeGreaterThanOrEqual(74)
    expect(Math.max(...maxs)).toBeLessThanOrEqual(76)
  })

  it("PERF-34: FPS e frame time consistentes (FPS médio ≈ 1000 / frame time)", () => {
    for (const fps of [30, 60, 75, 144]) {
      const ctx = clock()
      ctx.tracker.recordFrame(null)
      render(ctx, fps, 70_000)
      const snap = ctx.tracker.snapshot()
      expect(snap.frameTime).toBeCloseTo(1000 / fps, 3)
      expect(snap.frameP99).toBeCloseTo(1000 / fps, 3)
      expect(Math.abs(snap.fpsAvg! - 1000 / snap.frameTime!)).toBeLessThan(1)
      expect(snap.fpsMin).toBeGreaterThanOrEqual(fps - 1)
      expect(snap.fpsMax).toBeLessThanOrEqual(fps + 1)
      expect(Math.abs(snap.fps! - fps)).toBeLessThanOrEqual(1)
    }
  })

  it("PERF-35: monitor recém-iniciado: sem segundo completo é '—'; FPS atual normalizado pela duração real", () => {
    const ctx = clock()
    ctx.tracker.recordFrame(null)
    render(ctx, 75, 500)
    const early = ctx.tracker.snapshot()
    // 0,5 s de histórico: nenhum segundo completo ainda.
    expect(early.fpsMin).toBeNull()
    expect(early.fpsAvg).toBeNull()
    expect(early.fpsMax).toBeNull()
    // 37 quadros em 0,5 s são 75 FPS, não 37.
    expect(early.fps).toBeGreaterThanOrEqual(74)
    expect(early.fps).toBeLessThanOrEqual(76)
    render(ctx, 75, 1_300)
    const later = ctx.tracker.snapshot()
    expect(later.fpsMin).toBeGreaterThanOrEqual(74)
    expect(later.fpsMax).toBeLessThanOrEqual(76)
  })

  it("PERF-36: queda real de FPS aparece inteira no mínimo e no médio (sem suavização)", () => {
    const ctx = clock()
    ctx.tracker.recordFrame(null)
    render(ctx, 75, 20_000)
    render(ctx, 20, 3_000) // queda real: 3 s a 20 FPS (50 ms por quadro)
    render(ctx, 75, 20_000)
    const snap = ctx.tracker.snapshot()
    expect(snap.fpsMin).toBe(20)
    expect(snap.fpsMax).toBeLessThanOrEqual(76)
    // Média normalizada pelo tempo real: (40 s × 75 + 3 s × 20) / 43 s ≈ 71,2.
    expect(snap.fpsAvg).toBeGreaterThan(70)
    expect(snap.fpsAvg).toBeLessThan(72.5)
    expect(snap.frameMax60s).toBeCloseTo(50, 3)
    expect(snap.hitches60s).toBe(60)
  })

  it("PERF-37: pausa curta (< congelamento) derruba o FPS do segundo em que ocorre", () => {
    const ctx = clock()
    ctx.tracker.recordFrame(null)
    render(ctx, 75, 10_000)
    ctx.now += 180 // pausa real de 180 ms, abaixo do limiar de congelamento
    ctx.tracker.recordFrame(null)
    render(ctx, 75, 10_000)
    const snap = ctx.tracker.snapshot()
    // 180 ms parado ≈ 13 quadros a menos num segundo (com o alinhamento,
    // dividido entre no máximo dois segundos).
    expect(snap.fpsMin).toBeLessThanOrEqual(68)
    expect(snap.fpsMin).toBeGreaterThanOrEqual(61)
    expect(snap.freezeCount).toBe(0)
    expect(snap.hitches60s).toBe(1)
  })

  it("PERF-38: limite da janela deslizante: a queda sai do mínimo depois de 60 s, nem antes nem depois", () => {
    const ctx = clock()
    ctx.tracker.recordFrame(null)
    render(ctx, 75, 5_000)
    render(ctx, 10, 2_000)
    const dropEnd = ctx.now
    render(ctx, 75, WINDOW_MS - 5_000)
    // A queda começa e termina exatamente em fronteiras de segundo: o quadro
    // que cai na fronteira pertence a um dos dois segundos (±1 quadro).
    const during = ctx.tracker.snapshot().fpsMin!
    expect(during).toBeGreaterThanOrEqual(9)
    expect(during).toBeLessThanOrEqual(10)
    render(ctx, 75, 6_000)
    expect(ctx.now - dropEnd).toBeGreaterThan(WINDOW_MS)
    const after = ctx.tracker.snapshot()
    expect(after.fpsMin).toBeGreaterThanOrEqual(74)
    expect(after.frameMax60s).toBeLessThan(HITCH_THRESHOLD_MS)
  })

  it("PERF-39: acima da capacidade do histórico (300 FPS) o segundo mais antigo, truncado, não conta", () => {
    const ctx = clock()
    ctx.tracker.recordFrame(null)
    render(ctx, 300, 70_000)
    const snap = ctx.tracker.snapshot()
    expect(snap.fpsMin).toBeGreaterThanOrEqual(299)
    expect(snap.fpsMax).toBeLessThanOrEqual(301)
  })

  it("PERF-40: congelamento em andamento conta como segundos com 0 quadros (queda real)", () => {
    const ctx = clock()
    ctx.tracker.recordFrame(null)
    render(ctx, 75, 10_000)
    ctx.now += 2_500
    const snap = ctx.tracker.snapshot()
    expect(snap.fps).toBe(0)
    expect(snap.fpsMin).toBe(0)
    expect(snap.ongoingFreezeMs).toBeCloseTo(2_500, 6)
  })

  it("PERF-41: aba oculta não é queda de FPS do jogo; a pausa fica registrada como suspensão", () => {
    const ctx = clock()
    ctx.tracker.recordFrame(null)
    render(ctx, 75, 10_000)
    ctx.setHidden(true)
    ctx.tracker.markHidden()
    ctx.now += 5_000
    expect(ctx.tracker.snapshot().fps).toBeNull()
    ctx.setHidden(false)
    ctx.tracker.recordFrame(null)
    render(ctx, 75, 400)
    // Logo após voltar, o FPS atual mede só o período visível.
    expect(ctx.tracker.snapshot().fps).toBeGreaterThanOrEqual(74)
    render(ctx, 75, 10_000)
    const snap = ctx.tracker.snapshot()
    expect(snap.fpsMin).toBeGreaterThanOrEqual(74)
    expect(snap.frameMax60s).toBeLessThan(HITCH_THRESHOLD_MS)
    expect(snap.frameP99).toBeLessThan(HITCH_THRESHOLD_MS)
    // Sprint 00.2 r3: suspensão à parte, fora dos congelamentos reais.
    expect(snap.freezeCount).toBe(0)
    expect(snap.freezeTotalMs).toBe(0)
    expect(snap.suspensionCount).toBe(1)
  })

  it("PERF-42: 75 FPS com jitter de vsync determinístico (±1,5 ms) não gera mínimo falso", () => {
    const ctx = clock()
    ctx.tracker.recordFrame(null)
    const jitter = [-1.5, 1.5, -0.7, 0.7, 0.3, -0.3]
    const mins: number[] = []
    let nextRead = Math.ceil(ctx.now / 250) * 250
    let at = ctx.now
    for (let i = 0; i < 75 * 90; i += 1) {
      at += 1000 / 75 + jitter[i % jitter.length]
      while (nextRead < at) {
        ctx.now = nextRead
        if (nextRead - 10_000 > 61_000) mins.push(ctx.tracker.snapshot().fpsMin!)
        nextRead += 250
      }
      ctx.now = at
      ctx.tracker.recordFrame(null)
    }
    expect(mins.length).toBeGreaterThan(100)
    expect(Math.min(...mins)).toBeGreaterThanOrEqual(73)
    const snap = ctx.tracker.snapshot()
    expect(snap.fpsMax).toBeLessThanOrEqual(77)
    expect(snap.frameMax60s).toBeLessThan(15)
    expect(Math.abs(snap.fpsAvg! - 1000 / (1000 / 75))).toBeLessThan(0.5)
  })
})
