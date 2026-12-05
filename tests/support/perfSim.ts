import { PerformanceTracker, type TrackerSnapshot } from "@/lib/game/performance/tracker"
import { mulberry32 } from "./rng"

// Simulador determinístico do navegador para o monitor F3 (Sprint 00.2).
//
// - Quadros na grade de vsync do monitor (período 1000/Hz), com atraso de
//   callback pseudoaleatório e reprodutível (semente) — "variação natural"
//   do requestAnimationFrame. O atraso é sempre menor que o período, então
//   nenhum vsync é perdido sem que o cenário peça.
// - Painel lido a cada 250 ms, com deriva de setInterval (0–drift ms).
// - Aba oculta em diferentes ordens de eventos que o navegador pode gerar.
// - Relógio simulado: 300 s rodam em milissegundos.

export interface SimOptions {
  hz: number
  // Atraso máximo do callback em relação ao vsync (ms).
  jitterMs?: number
  // Deriva máxima do intervalo de 250 ms do painel (ms).
  readDriftMs?: number
  seed?: number
  start?: number
}

export interface SimRead {
  time: number
  snap: TrackerSnapshot
}

// Ordem dos eventos numa troca de aba.
export type HideOrder =
  // visibilitychange(hidden) → nenhum quadro → visibilitychange(visible) → quadro.
  | "events"
  // Como "events", mas o navegador ainda executa um último rAF já oculto.
  | "last-raf-hidden"
  // O primeiro quadro na volta chega antes do visibilitychange(visible).
  | "frame-before-visible"
  // Nenhum evento chega: só document.visibilityState muda (reserva).
  | "no-events"

export class BrowserSim {
  readonly tracker: PerformanceTracker
  readonly reads: SimRead[] = []
  hidden = false
  now: number
  private readonly period: number
  private readonly jitter: number
  private readonly drift: number
  private readonly rng: () => number
  private vsync: number
  private nextRead: number
  private readonly origin: number

  constructor(options: SimOptions) {
    this.period = 1000 / options.hz
    this.jitter = Math.min(options.jitterMs ?? 1.5, this.period * 0.45)
    this.drift = options.readDriftMs ?? 3
    this.rng = mulberry32(options.seed ?? 2026)
    this.now = options.start ?? 3_600_000.37
    this.origin = this.now
    this.vsync = this.now
    this.nextRead = this.now + 250
    this.tracker = new PerformanceTracker({ now: () => this.now, isHidden: () => this.hidden })
    this.frame()
  }

  // Segundos desde o início da simulação.
  get elapsedS() {
    return (this.now - this.origin) / 1000
  }

  // Lê o painel em todos os instantes de leitura até `until`.
  private readUntil(until: number) {
    while (this.nextRead < until) {
      this.now = this.nextRead
      this.reads.push({ time: this.now, snap: this.tracker.snapshot() })
      this.nextRead += 250 + this.rng() * this.drift
    }
  }

  private frame() {
    this.tracker.recordFrame(null)
  }

  private frameAt(at: number) {
    this.readUntil(at)
    this.now = at
    this.frame()
  }

  // Renderiza `ms` de quadros; `skipEvery` = só desenha 1 a cada N vsyncs
  // (queda real de FPS por vsync perdido: 75 Hz com N=2 → 37,5 FPS).
  run(ms: number, skipEvery = 1) {
    // Número de vsyncs calculado antes (somar o período repetidamente em
    // instantes ~3,6e6 ms acumula erro de ponto flutuante).
    const base = this.vsync
    const count = Math.floor(ms / this.period + 1e-6)
    for (let index = 1; index <= count; index += 1) {
      this.vsync = base + index * this.period
      if (index % skipEvery !== 0) continue
      this.frameAt(this.vsync + this.rng() * this.jitter)
    }
  }

  // Congelamento real com a aba visível: nenhum quadro por `ms`.
  freeze(ms: number) {
    this.vsync += ms
  }

  // Aba oculta por `ms`, na ordem de eventos pedida.
  hide(ms: number, order: HideOrder = "events") {
    const hideAt = this.vsync + this.period * 0.5
    this.readUntil(hideAt)
    this.now = hideAt
    this.hidden = true
    if (order !== "no-events") this.tracker.markHidden()
    if (order === "last-raf-hidden") this.frameAt(hideAt + 2)
    const showAt = hideAt + ms
    this.readUntil(showAt)
    this.now = showAt
    this.hidden = false
    this.vsync = Math.ceil(showAt / this.period) * this.period
    if (order === "frame-before-visible") {
      // O quadro chega com o documento ainda "hidden"; o evento vem depois.
      this.hidden = true
      this.frameAt(this.vsync + this.rng() * this.jitter)
      this.hidden = false
      this.tracker.markVisible()
    } else if (order !== "no-events") {
      this.tracker.markVisible()
    }
  }

  reset() {
    this.tracker.reset()
  }

  snapshot() {
    return this.tracker.snapshot()
  }

  // Leituras feitas a partir de `fromS` segundos de simulação.
  readsAfter(fromS: number, toS = Infinity) {
    return this.reads.filter((read) => {
      const s = (read.time - this.origin) / 1000
      return s >= fromS && s < toS
    })
  }
}
