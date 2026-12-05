import { describe, expect, it } from "vitest"
import { FREEZE_THRESHOLD_MS, FRAME_CAPACITY, HITCH_THRESHOLD_MS, WINDOW_MS } from "@/lib/game/performance/tracker"
import { BrowserSim, type HideOrder, type SimRead } from "../support/perfSim"

// Matriz: Desempenho (PERF-xx). Sprint 00.2 — ajuste final do monitor F3:
// cenários longos e determinísticos (relógio simulado, quadros na grade de
// vsync com variação natural, painel lido a cada 250 ms com deriva).
//
// Relatos do proprietário reproduzidos aqui:
//   1. 75 FPS estáveis: depois de 60 s o "FPS mínimo" oscilava (58…),
//      com 4.499 quadros, 0 engasgos e frame máximo de 20 ms.
//   2. Aba oculta ~11 s: FPS mínimo 0, médio 60,2, frame máximo 11.051 ms e
//      1 congelamento "aba oculta".

const HZ = [60, 75, 120, 144, 240]

function values(reads: SimRead[], pick: (read: SimRead) => number | null) {
  return reads.map(pick).filter((value): value is number => value !== null)
}

// Renderização estável a `hz`: cada segundo completo tem hz ± 1 quadros
// (o ±1 é a quantização de contar quadros inteiros num segundo).
function expectStable(reads: SimRead[], hz: number) {
  const mins = values(reads, (read) => read.snap.fpsMin)
  const maxs = values(reads, (read) => read.snap.fpsMax)
  const avgs = values(reads, (read) => read.snap.fpsAvg)
  expect(mins.length).toBeGreaterThan(0)
  expect(Math.min(...mins)).toBeGreaterThanOrEqual(Math.floor(hz) - 1)
  expect(Math.max(...maxs)).toBeLessThanOrEqual(Math.ceil(hz) + 1)
  expect(Math.min(...avgs)).toBeGreaterThanOrEqual(hz - 1)
  expect(Math.max(...avgs)).toBeLessThanOrEqual(hz + 1)
  for (const read of reads) {
    expect(read.snap.hitches60s).toBe(0)
    expect(read.snap.freezeCount).toBe(0)
    expect(read.snap.ongoingFreezeMs).toBeNull()
  }
}

describe("PERF — monitor F3 em execuções longas", () => {
  it.each([30, 60, 120, 300])("PERF-43: 75 FPS estáveis por %i s com variação natural: mín/méd/máx estáveis em todas as leituras", (seconds) => {
    const sim = new BrowserSim({ hz: 75, jitterMs: 3, seed: seconds })
    sim.run(seconds * 1000)
    // Desde o primeiro segundo completo até o fim, inclusive depois de a
    // janela de 60 s encher e de o histórico começar a descartar.
    const reads = sim.readsAfter(1.25)
    expect(reads.length).toBeGreaterThan(seconds * 3.5)
    expectStable(reads, 75)
    // O mínimo não "oscila": no máximo os valores da quantização (74/75/76).
    expect(new Set(values(reads, (read) => read.snap.fpsMin)).size).toBeLessThanOrEqual(3)
    const last = sim.snapshot()
    // FPS × frame time: média ≈ 1000 / frame time (≈ 13,33 ms).
    expect(Math.abs(last.fpsAvg! - 1000 / last.frameTime!)).toBeLessThan(1.5)
    if (seconds >= 60) {
      // 60 s cheios: ~4.500 quadros, como no painel do proprietário.
      expect(last.frames60s).toBeGreaterThanOrEqual(4_499)
      expect(last.frames60s).toBeLessThanOrEqual(4_501)
    }
  })

  it.each(HZ)("PERF-44: monitor de %i Hz por 150 s (histórico enche e descarta várias vezes a 240 Hz)", (hz) => {
    const sim = new BrowserSim({ hz, jitterMs: 1.5, seed: hz })
    sim.run(150_000)
    expectStable(sim.readsAfter(1.25), hz)
    const last = sim.snapshot()
    expect(last.frameP99).toBeLessThan(1000 / hz + 2)
    if (hz * 150 > FRAME_CAPACITY) {
      // O buffer circular já sobrescreveu quadros e a janela continua cheia.
      expect(last.frames60s).toBeGreaterThanOrEqual(hz * 60 - 2)
    }
  })

  it("PERF-45: reprodução do relato 1 — depois de completar 60 s o mínimo continua estável (reset, 75 Hz, 90 s)", () => {
    const sim = new BrowserSim({ hz: 75, jitterMs: 6, readDriftMs: 4, seed: 58 })
    sim.run(20_000)
    sim.reset()
    sim.run(90_000)
    const before = sim.readsAfter(21.25, 79)
    const after = sim.readsAfter(81)
    expectStable(before, 75)
    expectStable(after, 75)
    // Relato: mínimo 58 e média 74,7 com 4.499 quadros. Aqui nenhuma leitura
    // depois de 60 s fica abaixo de 74.
    expect(Math.min(...values(after, (read) => read.snap.fpsMin))).toBeGreaterThanOrEqual(74)
  })

  const ORDERS: HideOrder[] = ["events", "last-raf-hidden", "frame-before-visible", "no-events"]

  it.each(ORDERS)("PERF-46: reprodução do relato 2 — aba oculta 11 s antes e depois dos 60 s (%s)", (order) => {
    const sim = new BrowserSim({ hz: 75, jitterMs: 3, seed: 11 })
    sim.run(30_000)
    sim.hide(11_050, order) // antes de a janela encher
    sim.run(50_000)
    sim.hide(11_050, order) // depois dos 60 s
    sim.run(20_000)

    // Durante a ocultação: estado "aba oculta", sem FPS e sem congelamento.
    const hiddenReads = sim.reads.filter((read) => read.snap.status === "HIDDEN")
    expect(hiddenReads.length).toBeGreaterThan(80)
    for (const read of hiddenReads) {
      expect(read.snap.fps).toBeNull()
      expect(read.snap.ongoingFreezeMs).toBeNull()
    }
    // Em NENHUMA leitura o tempo oculto aparece nas estatísticas.
    const visible = sim.reads.filter((read) => read.snap.status !== "HIDDEN" && read.time - sim.reads[0].time > 1_250)
    for (const read of visible) {
      expect(read.snap.fpsMin ?? 75).toBeGreaterThanOrEqual(74)
      expect(read.snap.fpsAvg ?? 75).toBeGreaterThanOrEqual(74)
      expect(read.snap.frameMax60s ?? 0).toBeLessThan(20)
      expect(read.snap.frameP99 ?? 0).toBeLessThan(20)
      expect(read.snap.hitches60s).toBe(0)
      expect(read.snap.freezeCount).toBe(0)
      expect(read.snap.freezeTotalMs).toBe(0)
    }
    // A suspensão fica registrada à parte (≈ 11 s cada).
    const last = sim.snapshot()
    expect(last.suspensionCount).toBe(2)
    expect(last.suspensionTotalMs).toBeGreaterThan(22_000)
    expect(last.suspensionTotalMs).toBeLessThan(22_300)
    // Sem eventos (reserva), a ocultação só é percebida na leitura seguinte
    // de document.visibilityState (≤ 1 leitura do painel); a suspensão é
    // excluída inteira do mesmo jeito.
    // Com o rAF tardio, o intervalo suspenso começa nele, 2 ms após ocultar.
    const resolution = order === "no-events" ? 260 : order === "last-raf-hidden" ? 2 : 0
    for (const event of last.suspensions) expect(event.hiddenMs).toBeGreaterThanOrEqual(11_050 - resolution)
  })

  it("PERF-47: o intervalo entre o último quadro antes de ocultar e o primeiro após voltar não é um quadro real", () => {
    const sim = new BrowserSim({ hz: 75, jitterMs: 0, seed: 1 })
    sim.run(5_000)
    const before = sim.snapshot().frames60s
    sim.hide(11_050, "last-raf-hidden")
    sim.run(1_000)
    const after = sim.snapshot()
    // 75 quadros no segundo após a volta; o primeiro encerra a suspensão
    // (seu intervalo começa antes da ocultação) e não é um quadro real, nem o
    // rAF tardio já oculto.
    expect(after.frames60s - before).toBe(74)
    expect(after.frameMax60s).toBeLessThan(14)
    // FPS atual logo após voltar mede só o período visível.
    expect(after.fps).toBeGreaterThanOrEqual(74)
  })

  it("PERF-48: reset do monitor apaga tudo e recomeça sem segundos truncados (inclusive com a aba oculta)", () => {
    const sim = new BrowserSim({ hz: 75, jitterMs: 3, seed: 48 })
    sim.run(40_000)
    sim.freeze(600)
    sim.run(30_000)
    sim.hide(5_000)
    sim.run(5_000)
    expect(sim.snapshot().freezeCount).toBe(1)
    expect(sim.snapshot().suspensionCount).toBe(1)
    sim.reset()
    const right = sim.snapshot()
    expect(right.fpsMin).toBeNull()
    expect(right.freezeCount).toBe(0)
    expect(right.suspensionCount).toBe(0)
    expect(right.frames60s).toBe(0)
    sim.run(130_000)
    expectStable(sim.readsAfter(81.5), 75)
    // Reset com a aba oculta: a ocultação em andamento continua reconhecida.
    sim.hidden = true
    sim.tracker.markHidden()
    sim.reset()
    sim.hidden = false
    sim.tracker.markVisible()
    sim.run(10_000)
    expectStable(sim.readsAfter(sim.elapsedS - 8), 75)
  })

  it("PERF-49: queda real de FPS (vsync perdido) aparece inteira por exatamente 60 s, sem suavização", () => {
    const sim = new BrowserSim({ hz: 75, jitterMs: 1.5, seed: 49 })
    sim.run(100_000)
    const dropStart = sim.elapsedS
    sim.run(3_000, 2) // 3 s a 37,5 FPS (1 quadro a cada 2 vsyncs)
    const dropEnd = sim.elapsedS
    sim.run(100_000)
    const during = sim.readsAfter(dropEnd + 1, dropStart + 60)
    for (const read of during) {
      expect(read.snap.fpsMin).toBeGreaterThanOrEqual(36)
      expect(read.snap.fpsMin).toBeLessThanOrEqual(39)
      expect(read.snap.fpsAvg!).toBeLessThan(74)
    }
    // Saiu da janela de 60 s: volta ao valor estável.
    expectStable(sim.readsAfter(dropEnd + 61), 75)
    // 26,7 ms por quadro: não é engasgo (≥ 50 ms) nem congelamento.
    expect(sim.reads.some((read) => read.snap.hitches60s > 0)).toBe(false)
  })

  it("PERF-50: congelamentos reais com a aba visível entram em tudo (0 FPS, frame máximo, quantidade e duração)", () => {
    const sim = new BrowserSim({ hz: 75, jitterMs: 1.5, seed: 50 })
    sim.run(70_000)
    sim.freeze(600)
    sim.run(5_000)
    sim.freeze(2_500)
    sim.run(20_000)
    // Durante os congelamentos o painel mostrou "parado há" e FPS atual 0.
    const frozen = sim.reads.filter((read) => read.snap.ongoingFreezeMs !== null)
    expect(frozen.length).toBeGreaterThanOrEqual(9)
    expect(frozen.some((read) => read.snap.fps === 0)).toBe(true)
    const last = sim.snapshot()
    expect(last.freezeCount).toBe(2)
    expect(last.freezeTotalMs).toBeGreaterThan(3_100)
    expect(last.freezeTotalMs).toBeLessThan(3_160)
    expect(last.suspensionCount).toBe(0)
    // 2,5 s parado contém pelo menos um segundo completo sem quadros.
    expect(last.fpsMin).toBe(0)
    expect(last.frameMax60s).toBeGreaterThan(2_500)
    expect(last.hitches60s).toBe(2)
    expect(last.frameMax60s).toBeGreaterThan(FREEZE_THRESHOLD_MS)
  })

  it("PERF-51: congelamento real seguido de aba oculta: o congelamento conta, a ocultação não", () => {
    const sim = new BrowserSim({ hz: 75, jitterMs: 0, seed: 51 })
    sim.run(10_000)
    sim.freeze(700)
    sim.run(2_000)
    sim.hide(8_000)
    sim.run(5_000)
    const last = sim.snapshot()
    expect(last.freezeCount).toBe(1)
    expect(last.freezeTotalMs).toBeGreaterThan(700)
    expect(last.freezeTotalMs).toBeLessThan(720)
    expect(last.suspensionCount).toBe(1)
    expect(last.frameMax60s).toBeLessThan(720)
  })

  it("PERF-52: limites da janela: depois de 60 s + 1 s nenhum quadro antigo influencia mín/méd/máx", () => {
    const sim = new BrowserSim({ hz: 75, jitterMs: 1.5, seed: 52 })
    sim.run(10_000)
    sim.run(2_000, 3) // 25 FPS reais
    const end = sim.elapsedS
    sim.run(WINDOW_MS - 2_000)
    expect(sim.snapshot().fpsMin).toBeLessThanOrEqual(26)
    sim.run(3_500)
    expect(sim.elapsedS - end).toBeGreaterThan(61)
    const after = sim.snapshot()
    expect(after.fpsMin).toBeGreaterThanOrEqual(74)
    expect(after.frameMax60s).toBeLessThan(HITCH_THRESHOLD_MS)
  })

  it("PERF-53: as leituras de 250 ms não alteram os valores (ler mais ou menos vezes dá o mesmo resultado)", () => {
    const a = new BrowserSim({ hz: 75, jitterMs: 3, readDriftMs: 0, seed: 53 })
    const b = new BrowserSim({ hz: 75, jitterMs: 3, readDriftMs: 0, seed: 53 })
    a.run(90_000)
    b.run(90_000)
    // `b` lê o painel 3 vezes a mais no mesmo instante: nada muda.
    b.snapshot()
    b.snapshot()
    const sa = a.snapshot()
    const sb = b.snapshot()
    expect(sb.fpsMin).toBe(sa.fpsMin)
    expect(sb.fpsAvg).toBe(sa.fpsAvg)
    expect(sb.fpsMax).toBe(sa.fpsMax)
    expect(sb.frameP99).toBe(sa.frameP99)
    expect(sb.frames60s).toBe(sa.frames60s)
  })
})
