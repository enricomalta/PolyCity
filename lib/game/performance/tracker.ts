// Rastreador de desempenho do PolyCity DevTools (F3) — Sprint 00.2.
//
// Lógica pura, sem React nem three.js, com relógio injetável (testável em
// tests/unit/performance-*.test.ts).
//
// Histórico das correções (todas na Sprint 00.2):
//
// r1 (PR #3) — o painel publicava a cada 250 ms e ZERAVA contagem e máximo
//   de quadros a cada publicação: um intervalo sem quadros virava 0 em FPS,
//   frame time e frame máximo juntos, e o quadro longo sumia na publicação
//   seguinte. Agora há histórico de 60 s, "sem amostras" é um estado
//   explícito e congelamentos são eventos que só o reset apaga. Draw calls e
//   triângulos são o TOTAL do quadro.
//
// r2 (PR #4) — FPS mín/méd/máx de 60 s: o segundo mais antigo da janela era
//   cortado pelo limite móvel de 60 s e virava o "mínimo" (a 75 FPS estáveis
//   oscilava entre ~1 e 75 depois que a janela enchia). Agora só entram
//   SEGUNDOS COMPLETOS: dentro dos 60 s, depois do primeiro quadro e
//   cobertos pelo histórico retido; cada segundo = quadros chegados nele ÷ 1 s.
//
// r3 — aba oculta: a ocultação era um sinalizador "por intervalo" que o
//   próprio quadro zerava. Se o navegador ainda executava um último
//   requestAnimationFrame depois do visibilitychange (já oculto), o
//   sinalizador era apagado e os ~11 s até a volta entravam como UM QUADRO
//   REAL: FPS mínimo 0, frame máximo 11 s, congelamento. E mesmo quando a
//   ocultação era reconhecida, ela contava como congelamento (quantidade e
//   duração). Agora:
//   - os períodos ocultos são registrados POR TEMPO (eventos hidden/visible
//     e, como reserva, a leitura de document.visibilityState a cada quadro
//     e a cada leitura do painel);
//   - qualquer intervalo entre quadros que toque um período oculto é uma
//     SUSPENSÃO da renderização, não um quadro: fica fora de FPS mín/méd/máx,
//     frame time, p95/p99, engasgos, congelamentos e duração acumulada;
//   - os segundos que tocam a suspensão não entram no FPS de 60 s;
//   - a suspensão é registrada à parte (lista e totais próprios).
//
// Nada é suavizado: segundos e quadros com a aba visível entram com o valor
// medido, inclusive quedas reais e congelamento em andamento (0 quadros).

// Revisão do algoritmo, exibida no rodapé do painel para o proprietário
// confirmar qual versão o navegador está executando.
export const TRACKER_REVISION = "00.2-r3"

export const WINDOW_MS = 60_000
// Intervalo entre quadros a partir do qual o evento é um congelamento.
export const FREEZE_THRESHOLD_MS = 200
// Quadros acima deste valor contam como "engasgo" (não congelamento).
export const HITCH_THRESHOLD_MS = 50
const MAX_EVENTS = 30
const MAX_LONG_TASKS = 30
const MAX_STATE_UPDATES = 30
const MAX_HIDDEN_RANGES = 64
// Uma atualização de estado até este tempo antes do congelamento é
// considerada correlacionada.
export const STATE_CORRELATION_MS = 1_000
// Capacidade do histórico: 60 s a até 300 Hz (folga sobre monitores de
// 240 Hz). Acima disso o início da janela deixa de estar coberto e esses
// segundos não entram (nunca entram truncados).
export const FRAME_CAPACITY = 300 * 60
const SECOND_MS = 1_000
// FPS atual exige pelo menos este tempo de cobertura (senão "—").
const MIN_CURRENT_FPS_SPAN_MS = 250

export interface RendererSample {
  calls: number
  triangles: number
  points: number
  lines: number
  geometries: number
  textures: number
  programs: number
}

// Congelamento REAL: aba visível e nenhum quadro por >= FREEZE_THRESHOLD_MS.
export interface FreezeEvent {
  // Início (último quadro antes da pausa) e duração, em ms do relógio.
  startedAt: number
  duration: number
  // Long Task da thread principal sobreposta à pausa. Sem Long Task, a pausa
  // veio de fora da thread principal (GPU/compositor, ex.: compilação de
  // shader no processo da GPU).
  longTask: boolean
  longTaskMs: number
  // Programas de shader criados durante a pausa (compilação).
  programsDelta: number
  geometriesDelta: number
  texturesDelta: number
  // Atualização do estado da cidade pouco antes da pausa.
  stateUpdateMsBefore: number | null
  stateUpdateLabel: string | null
}

// Renderização suspensa pelo navegador (aba oculta). Não é desempenho do jogo.
export interface SuspensionEvent {
  // Último quadro antes da suspensão e tempo até o primeiro quadro depois.
  startedAt: number
  duration: number
  // Quanto desse tempo a aba ficou efetivamente oculta.
  hiddenMs: number
}

export interface LongTaskEntry {
  startTime: number
  duration: number
}

export interface StateUpdateEntry {
  at: number
  label: string
}

export type SampleStatus =
  | "OK"
  // Monitor iniciado, nenhum quadro ainda.
  | "WAITING"
  // Nenhum quadro desde a última publicação (pausa em andamento).
  | "NO_SAMPLES"
  // Aba em segundo plano: o navegador suspende os quadros.
  | "HIDDEN"

export interface TrackerSnapshot {
  status: SampleStatus
  msSinceLastFrame: number | null

  fps: number | null
  fpsMin: number | null
  fpsAvg: number | null
  fpsMax: number | null

  frameTime: number | null
  frameP95: number | null
  frameP99: number | null
  frameMax60s: number | null
  hitches60s: number
  frames60s: number

  renderer: RendererSample | null
  programCompilations: number

  freezeCount: number
  freezeTotalMs: number
  freezeWorstMs: number
  freezes: FreezeEvent[]
  ongoingFreezeMs: number | null

  suspensionCount: number
  suspensionTotalMs: number
  suspensions: SuspensionEvent[]

  longTaskCount: number
  longTaskMaxMs: number
  longTasks: LongTaskEntry[]

  stateUpdates: StateUpdateEntry[]

  timestamp: number
}

export interface TrackerOptions {
  now: () => number
  isHidden?: () => boolean
}

interface Range {
  start: number
  end: number
}

interface FrameWindow {
  dts: number[]
  ats: number[]
  suspended: boolean[]
}

function overlaps(range: Range, start: number, end: number) {
  return range.start < end && range.end > start
}

// Frame time médio dos quadros reais recentes (sem suspensões).
function frameTimeOf(frames: FrameWindow) {
  let sum = 0
  let count = 0
  for (let i = 0; i < frames.dts.length; i += 1) {
    if (frames.suspended[i]) continue
    sum += frames.dts[i]
    count += 1
  }
  return count ? sum / count : null
}

function percentile(sorted: Float64Array, p: number) {
  if (sorted.length === 0) return null
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index]
}

export class PerformanceTracker {
  private readonly now: () => number
  private readonly isHidden: () => boolean

  // Histórico circular de quadros: instante de chegada, intervalo desde o
  // quadro anterior e se esse intervalo foi uma suspensão (aba oculta).
  private readonly frameAt = new Float64Array(FRAME_CAPACITY)
  private readonly frameDt = new Float64Array(FRAME_CAPACITY)
  private readonly frameSuspended = new Uint8Array(FRAME_CAPACITY)
  private frameHead = 0
  private frameCount = 0

  // Primeiro quadro do histórico: âncora dos segundos completos.
  private firstFrameAt: number | null = null
  private lastFrameAt: number | null = null
  private framesSincePublish = 0
  private lastPrograms: number | null = null
  private lastGeometries: number | null = null
  private lastTextures: number | null = null
  private renderer: RendererSample | null = null
  private programCompilations = 0

  // Visibilidade, por tempo: período oculto em andamento e períodos já
  // encerrados (os dos últimos 60 s bastam para excluir segundos).
  private hiddenSince: number | null = null
  private hiddenRanges: Range[] = []
  // markHidden() chamado desde o último quadro (reserva, caso o relógio do
  // evento e o do quadro não se cruzem).
  private hiddenMarkedSinceFrame = false

  private freezes: FreezeEvent[] = []
  private freezeCount = 0
  private freezeTotalMs = 0
  private freezeWorstMs = 0

  private suspensions: SuspensionEvent[] = []
  private suspensionCount = 0
  private suspensionTotalMs = 0

  private longTasks: LongTaskEntry[] = []
  private longTaskCount = 0
  private longTaskMaxMs = 0

  private stateUpdates: StateUpdateEntry[] = []

  constructor(options: TrackerOptions) {
    this.now = options.now
    this.isHidden = options.isHidden ?? (() => false)
    if (this.isHidden()) this.hiddenSince = this.now()
  }

  // ---- visibilidade ------------------------------------------------------

  // visibilitychange → hidden (ou pagehide).
  markHidden() {
    const now = this.now()
    if (this.hiddenSince === null) this.hiddenSince = now
    this.hiddenMarkedSinceFrame = true
  }

  // visibilitychange → visible (ou pageshow).
  markVisible() {
    this.closeHidden(this.now())
  }

  private closeHidden(at: number) {
    if (this.hiddenSince === null) return
    this.hiddenRanges.push({ start: this.hiddenSince, end: Math.max(at, this.hiddenSince) })
    if (this.hiddenRanges.length > MAX_HIDDEN_RANGES) this.hiddenRanges.shift()
    this.hiddenSince = null
  }

  // Reserva: se algum evento se perdeu, a leitura direta do estado corrige.
  private syncVisibility(at: number) {
    const hidden = this.isHidden()
    if (hidden && this.hiddenSince === null) {
      this.hiddenSince = at
      this.hiddenMarkedSinceFrame = true
    } else if (!hidden && this.hiddenSince !== null) {
      this.closeHidden(at)
    }
  }

  // Tempo oculto dentro de (start, end].
  private hiddenOverlap(start: number, end: number) {
    let total = 0
    for (const range of this.hiddenRanges) {
      if (overlaps(range, start, end)) total += Math.min(end, range.end) - Math.max(start, range.start)
    }
    if (this.hiddenSince !== null && this.hiddenSince < end) total += end - Math.max(start, this.hiddenSince)
    return total
  }

  // O intervalo (start, end] tocou algum período oculto?
  private isSuspended(start: number, end: number) {
    if (this.hiddenMarkedSinceFrame) return true
    if (this.hiddenSince !== null && this.hiddenSince <= end) return true
    // Estrito no início: o quadro que encerra a suspensão é o começo do
    // próximo intervalo, que já é visível.
    return this.hiddenRanges.some((range) => range.start <= end && range.end > start)
  }

  // ---- quadros e eventos ---------------------------------------------------

  // Chamado uma vez por quadro, com os totais do quadro ANTERIOR.
  recordFrame(renderer: RendererSample | null) {
    const at = this.now()
    this.syncVisibility(at)
    if (this.lastFrameAt !== null) {
      const start = this.lastFrameAt
      const dt = at - start
      const suspended = this.isSuspended(start, at)
      this.frameAt[this.frameHead] = at
      this.frameDt[this.frameHead] = dt
      this.frameSuspended[this.frameHead] = suspended ? 1 : 0
      this.frameHead = (this.frameHead + 1) % FRAME_CAPACITY
      this.frameCount = Math.min(FRAME_CAPACITY, this.frameCount + 1)
      if (dt >= FREEZE_THRESHOLD_MS) {
        if (suspended) this.recordSuspension(start, dt)
        else this.recordFreeze(start, dt, renderer)
      }
    } else {
      this.firstFrameAt = at
    }
    if (renderer) {
      if (this.lastPrograms !== null && renderer.programs > this.lastPrograms) {
        this.programCompilations += renderer.programs - this.lastPrograms
      }
      this.lastPrograms = renderer.programs
      this.lastGeometries = renderer.geometries
      this.lastTextures = renderer.textures
      this.renderer = renderer
    }
    this.lastFrameAt = at
    this.framesSincePublish += 1
    this.hiddenMarkedSinceFrame = false
  }

  private recordSuspension(startedAt: number, duration: number) {
    this.suspensions.push({ startedAt, duration, hiddenMs: Math.round(this.hiddenOverlap(startedAt, startedAt + duration)) })
    if (this.suspensions.length > MAX_EVENTS) this.suspensions.shift()
    this.suspensionCount += 1
    this.suspensionTotalMs += duration
  }

  private recordFreeze(startedAt: number, duration: number, renderer: RendererSample | null) {
    const end = startedAt + duration
    let longTaskMs = 0
    for (const task of this.longTasks) {
      const overlap = Math.min(end, task.startTime + task.duration) - Math.max(startedAt, task.startTime)
      if (overlap > 0) longTaskMs += overlap
    }
    const lastUpdate = [...this.stateUpdates].reverse().find((update) => update.at <= end)
    const msBefore = lastUpdate ? startedAt - lastUpdate.at : null
    const correlated = msBefore !== null && msBefore <= STATE_CORRELATION_MS && msBefore >= -duration
    const event: FreezeEvent = {
      startedAt,
      duration,
      longTask: longTaskMs > 0,
      longTaskMs: Math.round(longTaskMs),
      programsDelta: renderer && this.lastPrograms !== null ? renderer.programs - this.lastPrograms : 0,
      geometriesDelta: renderer && this.lastGeometries !== null ? renderer.geometries - this.lastGeometries : 0,
      texturesDelta: renderer && this.lastTextures !== null ? renderer.textures - this.lastTextures : 0,
      stateUpdateMsBefore: correlated ? Math.round(msBefore) : null,
      stateUpdateLabel: correlated && lastUpdate ? lastUpdate.label : null,
    }
    this.freezes.push(event)
    if (this.freezes.length > MAX_EVENTS) this.freezes.shift()
    this.freezeCount += 1
    this.freezeTotalMs += duration
    this.freezeWorstMs = Math.max(this.freezeWorstMs, duration)
  }

  recordLongTask(startTime: number, duration: number) {
    this.longTasks.push({ startTime, duration })
    if (this.longTasks.length > MAX_LONG_TASKS) this.longTasks.shift()
    this.longTaskCount += 1
    this.longTaskMaxMs = Math.max(this.longTaskMaxMs, duration)
  }

  recordStateUpdate(label: string) {
    this.stateUpdates.push({ at: this.now(), label })
    if (this.stateUpdates.length > MAX_STATE_UPDATES) this.stateUpdates.shift()
  }

  reset() {
    const now = this.now()
    this.frameHead = 0
    this.frameCount = 0
    this.firstFrameAt = null
    this.lastFrameAt = null
    this.framesSincePublish = 0
    this.lastPrograms = null
    this.lastGeometries = null
    this.lastTextures = null
    this.renderer = null
    this.programCompilations = 0
    this.hiddenRanges = []
    this.hiddenSince = this.isHidden() ? now : null
    this.hiddenMarkedSinceFrame = false
    this.freezes = []
    this.freezeCount = 0
    this.freezeTotalMs = 0
    this.freezeWorstMs = 0
    this.suspensions = []
    this.suspensionCount = 0
    this.suspensionTotalMs = 0
    this.longTasks = []
    this.longTaskCount = 0
    this.longTaskMaxMs = 0
    this.stateUpdates = []
  }

  // ---- leitura ---------------------------------------------------------------

  // Quadros dos últimos `ms` (mais antigo → mais recente).
  private recentFrames(ms: number, now: number): FrameWindow {
    const dts: number[] = []
    const ats: number[] = []
    const suspended: boolean[] = []
    for (let i = 0; i < this.frameCount; i += 1) {
      const index = (this.frameHead - 1 - i + FRAME_CAPACITY) % FRAME_CAPACITY
      if (now - this.frameAt[index] > ms) break
      dts.push(this.frameDt[index])
      ats.push(this.frameAt[index])
      suspended.push(this.frameSuspended[index] === 1)
    }
    return { dts: dts.reverse(), ats: ats.reverse(), suspended: suspended.reverse() }
  }

  // Início do trecho em que TODO quadro chegado está no histórico: o
  // primeiro quadro, ou o mais antigo retido se o buffer já descartou algum.
  private coverageStart() {
    if (this.firstFrameAt === null) return null
    if (this.frameCount < FRAME_CAPACITY) return this.firstFrameAt
    return this.frameAt[this.frameHead]
  }

  // Trechos sem renderização por causa do navegador: intervalos suspensos
  // entre quadros, períodos ocultos e a pausa atual, se for suspensão.
  private suspendedRanges(window60: FrameWindow, now: number, currentGapSuspended: boolean) {
    const ranges: Range[] = []
    for (let i = 0; i < window60.ats.length; i += 1) {
      if (window60.suspended[i]) ranges.push({ start: window60.ats[i] - window60.dts[i], end: window60.ats[i] })
    }
    for (const range of this.hiddenRanges) if (range.end >= now - WINDOW_MS) ranges.push(range)
    if (this.hiddenSince !== null) ranges.push({ start: this.hiddenSince, end: now })
    if (currentGapSuspended && this.lastFrameAt !== null) ranges.push({ start: this.lastFrameAt, end: now })
    return ranges
  }

  // FPS de cada segundo completo da janela de 60 s. Segundo k = intervalo
  // (âncora + k s, âncora + (k+1) s]; quadro conta no segundo em que chegou.
  // Segundos que tocam uma suspensão não entram.
  private completeSeconds(window60: FrameWindow, now: number, suspendedRanges: Range[]) {
    const anchor = this.firstFrameAt
    const coverage = this.coverageStart()
    if (anchor === null || coverage === null) return []
    const from = Math.max(coverage, now - WINDOW_MS)
    const firstK = Math.ceil((from - anchor) / SECOND_MS)
    const lastK = Math.floor((now - anchor) / SECOND_MS) - 1
    if (lastK < firstK) return []
    const total = lastK - firstK + 1
    const counts = new Array<number>(total).fill(0)
    for (const at of window60.ats) {
      const k = Math.ceil((at - anchor) / SECOND_MS) - 1 - firstK
      if (k >= 0 && k < total) counts[k] += 1
    }
    const result: number[] = []
    for (let k = 0; k < total; k += 1) {
      const start = anchor + (firstK + k) * SECOND_MS
      const end = start + SECOND_MS
      if (suspendedRanges.some((range) => overlaps(range, start, end))) continue
      result.push(counts[k])
    }
    return result
  }

  snapshot(): TrackerSnapshot {
    const now = this.now()
    this.syncVisibility(now)
    const hidden = this.hiddenSince !== null
    const msSinceLastFrame = this.lastFrameAt === null ? null : now - this.lastFrameAt
    const status: SampleStatus = hidden
      ? "HIDDEN"
      : this.lastFrameAt === null
        ? "WAITING"
        : this.framesSincePublish === 0
          ? "NO_SAMPLES"
          : "OK"
    this.framesSincePublish = 0
    if (this.hiddenRanges.length > 0) this.hiddenRanges = this.hiddenRanges.filter((range) => range.end >= now - WINDOW_MS - SECOND_MS)

    const window60 = this.recentFrames(WINDOW_MS, now)
    const lastSecond = this.recentFrames(SECOND_MS, now)
    const last250 = this.recentFrames(250, now)

    // A pausa atual (desde o último quadro) é suspensão se tocou a ocultação.
    const currentGapSuspended = this.lastFrameAt !== null && this.isSuspended(this.lastFrameAt, now)
    const suspendedRanges = this.suspendedRanges(window60, now, currentGapSuspended)
    const perSecond = this.completeSeconds(window60, now, suspendedRanges)

    // Só quadros reais entram nas estatísticas de frame.
    const realDts = window60.dts.filter((_, i) => !window60.suspended[i])
    const sorted = Float64Array.from(realDts).sort()
    const ongoing =
      msSinceLastFrame !== null && msSinceLastFrame >= FREEZE_THRESHOLD_MS && !currentGapSuspended ? msSinceLastFrame : null

    // FPS atual: quadros chegados no último segundo ÷ duração real coberta,
    // a partir do fim da última suspensão. Pausa real em andamento conta
    // como tempo sem quadros (0 FPS medido).
    let fps: number | null = null
    const coverage = this.coverageStart()
    if (!hidden && !currentGapSuspended && coverage !== null) {
      let from = Math.max(now - SECOND_MS, coverage)
      for (const range of suspendedRanges) if (range.end <= now) from = Math.max(from, range.end)
      const span = now - from
      if (span >= MIN_CURRENT_FPS_SPAN_MS) {
        const arrived = lastSecond.ats.filter((at) => at > from).length
        fps = Math.round((arrived * SECOND_MS) / span)
      }
    }

    return {
      status,
      msSinceLastFrame,
      fps,
      fpsMin: perSecond.length ? Math.min(...perSecond) : null,
      fpsAvg: perSecond.length ? perSecond.reduce((a, b) => a + b, 0) / perSecond.length : null,
      fpsMax: perSecond.length ? Math.max(...perSecond) : null,
      frameTime: frameTimeOf(last250),
      frameP95: percentile(sorted, 95),
      frameP99: percentile(sorted, 99),
      frameMax60s: sorted.length ? Math.max(sorted[sorted.length - 1], ongoing ?? 0) : ongoing,
      hitches60s: realDts.filter((dt) => dt >= HITCH_THRESHOLD_MS).length,
      frames60s: realDts.length,
      renderer: this.renderer,
      programCompilations: this.programCompilations,
      freezeCount: this.freezeCount,
      freezeTotalMs: this.freezeTotalMs,
      freezeWorstMs: this.freezeWorstMs,
      freezes: [...this.freezes],
      ongoingFreezeMs: ongoing,
      suspensionCount: this.suspensionCount,
      suspensionTotalMs: this.suspensionTotalMs,
      suspensions: [...this.suspensions],
      longTaskCount: this.longTaskCount,
      longTaskMaxMs: this.longTaskMaxMs,
      longTasks: [...this.longTasks],
      stateUpdates: [...this.stateUpdates],
      timestamp: now,
    }
  }
}

// Resumo do estado da cidade para correlacionar congelamentos com
// atualizações (cada resposta da API substitui o estado inteiro).
export interface CityStateSummary {
  buildings: number
  occupied: number
  citizens: number
  timeStage: string
  money: number
}

export function describeCityStateChange(previous: CityStateSummary | null, next: CityStateSummary) {
  if (!previous) return "estado inicial"
  const parts: string[] = []
  if (next.buildings !== previous.buildings) parts.push(`construções ${previous.buildings}→${next.buildings}`)
  if (next.occupied !== previous.occupied) parts.push(`ocupação ${previous.occupied}→${next.occupied}`)
  if (next.citizens !== previous.citizens) parts.push(`cidadãos ${previous.citizens}→${next.citizens}`)
  if (next.timeStage !== previous.timeStage) parts.push(`período ${previous.timeStage}→${next.timeStage}`)
  if (parts.length === 0) parts.push(next.money !== previous.money ? "economia" : "sem mudança visível")
  return parts.join(", ")
}
