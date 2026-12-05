// Rastreador de desempenho do PolyCity DevTools (F3) — Sprint 00.2.
//
// Lógica pura, sem React nem three.js, com relógio injetável (testável em
// tests/unit/performance-tracker.test.ts).
//
// Correções em relação ao painel anterior:
//   - O painel publicava a cada 250 ms e ZERAVA contagem e máximo de quadros
//     a cada publicação. Num intervalo sem nenhum quadro (aba oculta, GPU
//     parada, thread principal ocupada) FPS, frame time e frame máximo iam a
//     0 juntos — "sem amostras" era exibido como 0. E o quadro longo que
//     encerrava o congelamento sumia na publicação seguinte.
//   - Agora cada quadro entra num histórico de 60 s; a ausência de amostras é
//     um estado explícito; congelamentos viram eventos que só o botão
//     "resetar" apaga.
//   - Draw calls/triângulos são o TOTAL do quadro (sombra, ContactShadows e
//     cena principal), não só a última chamada de render.

export const WINDOW_MS = 60_000
// Intervalo entre quadros a partir do qual o evento é um congelamento.
export const FREEZE_THRESHOLD_MS = 200
// Quadros acima deste valor contam como "engasgo" (não congelamento).
export const HITCH_THRESHOLD_MS = 50
const MAX_EVENTS = 30
const MAX_LONG_TASKS = 30
const MAX_STATE_UPDATES = 30
// Uma atualização de estado até este tempo antes do congelamento é
// considerada correlacionada.
export const STATE_CORRELATION_MS = 1_000
// Capacidade do histórico de quadros (60 s a até 240 Hz).
const FRAME_CAPACITY = 240 * 60

export interface RendererSample {
  calls: number
  triangles: number
  points: number
  lines: number
  geometries: number
  textures: number
  programs: number
}

export interface FreezeEvent {
  // Início (último quadro antes da pausa) e duração, em ms do relógio.
  startedAt: number
  duration: number
  // Long Task da thread principal sobreposta à pausa. Sem Long Task, a pausa
  // veio de fora da thread principal (GPU/compositor, ex.: compilação de
  // shader no processo da GPU) ou a aba estava oculta.
  longTask: boolean
  longTaskMs: number
  // Programas de shader criados durante a pausa (compilação).
  programsDelta: number
  geometriesDelta: number
  texturesDelta: number
  // Atualização do estado da cidade pouco antes da pausa.
  stateUpdateMsBefore: number | null
  stateUpdateLabel: string | null
  hidden: boolean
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

function percentile(sorted: Float64Array, p: number) {
  if (sorted.length === 0) return null
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index]
}

export class PerformanceTracker {
  private readonly now: () => number
  private readonly isHidden: () => boolean

  // Histórico circular de quadros: instante de chegada e intervalo.
  private readonly frameAt = new Float64Array(FRAME_CAPACITY)
  private readonly frameDt = new Float64Array(FRAME_CAPACITY)
  private frameHead = 0
  private frameCount = 0

  private startedAt: number
  private lastFrameAt: number | null = null
  private framesSincePublish = 0
  private lastPrograms: number | null = null
  private lastGeometries: number | null = null
  private lastTextures: number | null = null
  private renderer: RendererSample | null = null
  private programCompilations = 0
  private hiddenDuringGap = false

  private freezes: FreezeEvent[] = []
  private freezeCount = 0
  private freezeTotalMs = 0
  private freezeWorstMs = 0

  private longTasks: LongTaskEntry[] = []
  private longTaskCount = 0
  private longTaskMaxMs = 0

  private stateUpdates: StateUpdateEntry[] = []

  constructor(options: TrackerOptions) {
    this.now = options.now
    this.isHidden = options.isHidden ?? (() => false)
    this.startedAt = this.now()
  }

  // Chamado uma vez por quadro, com os totais do quadro ANTERIOR.
  recordFrame(renderer: RendererSample | null) {
    const at = this.now()
    if (this.isHidden()) this.hiddenDuringGap = true
    if (this.lastFrameAt !== null) {
      const dt = at - this.lastFrameAt
      this.frameAt[this.frameHead] = at
      this.frameDt[this.frameHead] = dt
      this.frameHead = (this.frameHead + 1) % FRAME_CAPACITY
      this.frameCount = Math.min(FRAME_CAPACITY, this.frameCount + 1)
      if (dt >= FREEZE_THRESHOLD_MS) this.recordFreeze(this.lastFrameAt, dt, renderer)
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
    this.hiddenDuringGap = false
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
      hidden: this.hiddenDuringGap || this.isHidden(),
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

  // Marca que a aba ficou oculta (pausas nesse período não são do jogo).
  markHidden() {
    this.hiddenDuringGap = true
  }

  reset() {
    this.frameHead = 0
    this.frameCount = 0
    this.startedAt = this.now()
    this.lastFrameAt = null
    this.framesSincePublish = 0
    this.lastPrograms = null
    this.lastGeometries = null
    this.lastTextures = null
    this.renderer = null
    this.programCompilations = 0
    this.freezes = []
    this.freezeCount = 0
    this.freezeTotalMs = 0
    this.freezeWorstMs = 0
    this.longTasks = []
    this.longTaskCount = 0
    this.longTaskMaxMs = 0
    this.stateUpdates = []
  }

  // Quadros dos últimos `ms` (mais antigo → mais recente).
  private recentFrames(ms: number, now: number) {
    const dts: number[] = []
    const ats: number[] = []
    for (let i = 0; i < this.frameCount; i += 1) {
      const index = (this.frameHead - 1 - i + FRAME_CAPACITY) % FRAME_CAPACITY
      if (now - this.frameAt[index] > ms) break
      dts.push(this.frameDt[index])
      ats.push(this.frameAt[index])
    }
    return { dts: dts.reverse(), ats: ats.reverse() }
  }

  snapshot(): TrackerSnapshot {
    const now = this.now()
    const hidden = this.isHidden()
    const msSinceLastFrame = this.lastFrameAt === null ? null : now - this.lastFrameAt
    const status: SampleStatus = hidden
      ? "HIDDEN"
      : this.lastFrameAt === null
        ? "WAITING"
        : this.framesSincePublish === 0
          ? "NO_SAMPLES"
          : "OK"
    this.framesSincePublish = 0

    const window60 = this.recentFrames(WINDOW_MS, now)
    const lastSecond = this.recentFrames(1_000, now)
    const last250 = this.recentFrames(250, now)

    // FPS por segundo completo dentro da janela (desde o início do monitor).
    const secondCounts = new Map<number, number>()
    for (const at of window60.ats) {
      const second = Math.floor((at - this.startedAt) / 1000)
      secondCounts.set(second, (secondCounts.get(second) ?? 0) + 1)
    }
    const currentSecond = Math.floor((now - this.startedAt) / 1000)
    const firstSecond = Math.max(0, currentSecond - WINDOW_MS / 1000)
    const perSecond: number[] = []
    for (let second = firstSecond; second < currentSecond; second += 1) {
      // Segundos antes do primeiro quadro não contam (monitor recém-aberto).
      if (window60.ats.length === 0 || second < Math.floor((window60.ats[0] - this.startedAt) / 1000)) continue
      perSecond.push(secondCounts.get(second) ?? 0)
    }

    const sorted = Float64Array.from(window60.dts).sort()
    const ongoing = msSinceLastFrame !== null && msSinceLastFrame >= FREEZE_THRESHOLD_MS && !hidden ? msSinceLastFrame : null

    // Sem quadros no último segundo: FPS é desconhecido (null), não 0 —
    // salvo se há uma pausa em andamento, aí são 0 quadros medidos.
    const fps = lastSecond.dts.length > 0 ? lastSecond.dts.length : ongoing !== null ? 0 : null

    return {
      status,
      msSinceLastFrame,
      fps,
      fpsMin: perSecond.length ? Math.min(...perSecond) : null,
      fpsAvg: perSecond.length ? perSecond.reduce((a, b) => a + b, 0) / perSecond.length : null,
      fpsMax: perSecond.length ? Math.max(...perSecond) : null,
      frameTime: last250.dts.length ? last250.dts.reduce((a, b) => a + b, 0) / last250.dts.length : null,
      frameP95: percentile(sorted, 95),
      frameP99: percentile(sorted, 99),
      frameMax60s: sorted.length ? Math.max(sorted[sorted.length - 1], ongoing ?? 0) : ongoing,
      hitches60s: window60.dts.filter((dt) => dt >= HITCH_THRESHOLD_MS).length,
      frames60s: window60.dts.length,
      renderer: this.renderer,
      programCompilations: this.programCompilations,
      freezeCount: this.freezeCount,
      freezeTotalMs: this.freezeTotalMs,
      freezeWorstMs: this.freezeWorstMs,
      freezes: [...this.freezes],
      ongoingFreezeMs: ongoing,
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
