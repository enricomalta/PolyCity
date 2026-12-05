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
//
// FPS mínimo/médio/máximo (correção após a validação manual da Sprint 00.2):
//   - Antes, os "segundos" eram alinhados ao início do monitor e o mais
//     antigo era cortado pelo limite móvel de 60 s (agora − 60 s quase nunca
//     cai numa fronteira de segundo). Esse segundo truncado só tinha parte
//     dos quadros e virava o "mínimo": a 75 FPS estáveis o mínimo variava
//     entre ~1 e 75 conforme a fase da leitura de 250 ms.
//   - Agora só entram SEGUNDOS COMPLETOS: inteiramente dentro da janela de
//     60 s, depois do primeiro quadro e cobertos pelo histórico retido.
//     Cada segundo vale (quadros chegados nele) ÷ 1 s — a duração real.
//     Segundos com pausa real (inclusive congelamento em andamento) entram
//     com os quadros que tiveram, mesmo 0: nada é suavizado.
//   - Segundos em que a aba estava oculta não entram (o navegador suspende
//     os quadros; não é desempenho do jogo). A pausa continua registrada
//     como evento "aba oculta".
//   - FPS atual = quadros chegados no último segundo ÷ duração real coberta
//     (menor que 1 s logo após iniciar o monitor ou voltar da aba oculta).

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
// Capacidade do histórico de quadros (60 s a até 240 Hz). Acima disso o
// início da janela deixa de estar coberto e esses segundos não entram.
const FRAME_CAPACITY = 240 * 60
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

// Frame time médio dos quadros recentes (sem intervalos com aba oculta).
function frameTimeOf(frames: { dts: number[]; hidden: boolean[] }) {
  let sum = 0
  let count = 0
  for (let i = 0; i < frames.dts.length; i += 1) {
    if (frames.hidden[i]) continue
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

  // Histórico circular de quadros: instante de chegada e intervalo.
  private readonly frameAt = new Float64Array(FRAME_CAPACITY)
  private readonly frameDt = new Float64Array(FRAME_CAPACITY)
  // 1 = o intervalo que termina neste quadro incluiu tempo com a aba oculta.
  private readonly frameHidden = new Uint8Array(FRAME_CAPACITY)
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
  }

  // Chamado uma vez por quadro, com os totais do quadro ANTERIOR.
  recordFrame(renderer: RendererSample | null) {
    const at = this.now()
    if (this.isHidden()) this.hiddenDuringGap = true
    if (this.lastFrameAt !== null) {
      const dt = at - this.lastFrameAt
      this.frameAt[this.frameHead] = at
      this.frameDt[this.frameHead] = dt
      this.frameHidden[this.frameHead] = this.hiddenDuringGap ? 1 : 0
      this.frameHead = (this.frameHead + 1) % FRAME_CAPACITY
      this.frameCount = Math.min(FRAME_CAPACITY, this.frameCount + 1)
      if (dt >= FREEZE_THRESHOLD_MS) this.recordFreeze(this.lastFrameAt, dt, renderer)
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
    this.firstFrameAt = null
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
    const hidden: boolean[] = []
    for (let i = 0; i < this.frameCount; i += 1) {
      const index = (this.frameHead - 1 - i + FRAME_CAPACITY) % FRAME_CAPACITY
      if (now - this.frameAt[index] > ms) break
      dts.push(this.frameDt[index])
      ats.push(this.frameAt[index])
      hidden.push(this.frameHidden[index] === 1)
    }
    return { dts: dts.reverse(), ats: ats.reverse(), hidden: hidden.reverse() }
  }

  // Início do trecho em que TODO quadro chegado está no histórico: o
  // primeiro quadro, ou o mais antigo retido se o buffer já descartou algum.
  private coverageStart() {
    if (this.firstFrameAt === null) return null
    if (this.frameCount < FRAME_CAPACITY) return this.firstFrameAt
    return this.frameAt[this.frameHead]
  }

  // FPS de cada segundo completo da janela de 60 s. Segundo k = intervalo
  // (âncora + k s, âncora + (k+1) s]; quadro conta no segundo em que chegou.
  private completeSeconds(window60: { dts: number[]; ats: number[]; hidden: boolean[] }, now: number, hiddenNow: boolean) {
    const anchor = this.firstFrameAt
    const coverage = this.coverageStart()
    if (anchor === null || coverage === null) return []
    const from = Math.max(coverage, now - WINDOW_MS)
    const firstK = Math.ceil((from - anchor) / SECOND_MS)
    const lastK = Math.floor((now - anchor) / SECOND_MS) - 1
    if (lastK < firstK) return []
    const total = lastK - firstK + 1
    const counts = new Array<number>(total).fill(0)
    const excluded = new Array<boolean>(total).fill(false)
    const indexOf = (time: number) => Math.ceil((time - anchor) / SECOND_MS) - 1 - firstK
    for (let i = 0; i < window60.ats.length; i += 1) {
      const at = window60.ats[i]
      const k = indexOf(at)
      if (k >= 0 && k < total) counts[k] += 1
      if (window60.hidden[i]) {
        // Segundos tocados pelo intervalo com aba oculta ficam de fora.
        const fromK = Math.max(0, Math.floor((at - window60.dts[i] - anchor) / SECOND_MS) - firstK)
        const toK = Math.min(total - 1, k)
        for (let j = fromK; j <= toK; j += 1) excluded[j] = true
      }
    }
    if (hiddenNow && this.lastFrameAt !== null) {
      for (let j = Math.max(0, Math.floor((this.lastFrameAt - anchor) / SECOND_MS) - firstK); j < total; j += 1) excluded[j] = true
    }
    return counts.filter((_, k) => !excluded[k])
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

    // Aba oculta agora, ou ficou oculta desde o último quadro (já voltou,
    // mas o próximo quadro ainda não chegou).
    const hiddenGap = hidden || this.hiddenDuringGap
    const perSecond = this.completeSeconds(window60, now, hiddenGap)

    // Intervalos com aba oculta não são quadros do jogo: ficam fora das
    // estatísticas de frame (o evento de pausa continua registrado).
    const visibleDts = window60.dts.filter((_, i) => !window60.hidden[i])
    const sorted = Float64Array.from(visibleDts).sort()
    const ongoing = msSinceLastFrame !== null && msSinceLastFrame >= FREEZE_THRESHOLD_MS && !hiddenGap ? msSinceLastFrame : null

    // FPS atual: quadros chegados no último segundo ÷ duração real coberta.
    // Pausa em andamento conta como tempo sem quadros (0 FPS real).
    let fps: number | null = null
    const coverage = this.coverageStart()
    if (!hiddenGap && coverage !== null) {
      let from = Math.max(now - SECOND_MS, coverage)
      // Logo após voltar da aba oculta, mede só o período visível.
      for (let i = 0; i < lastSecond.ats.length; i += 1) {
        if (lastSecond.hidden[i]) from = Math.max(from, lastSecond.ats[i])
      }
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
      hitches60s: visibleDts.filter((dt) => dt >= HITCH_THRESHOLD_MS).length,
      frames60s: visibleDts.length,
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
