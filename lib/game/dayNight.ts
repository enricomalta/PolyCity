import {
  DEFAULT_GAME_CLOCK_CONFIG,
  getGameMinuteOfDayPrecise,
  getTimeStage,
  MINUTES_PER_GAME_DAY,
  type GameClockConfig,
  type TimeStage,
} from "./clock"

// ---------------------------------------------------------------------------
// Aparência dia/noite (Sprint 02).
//
// Fonte ÚNICA do fator de iluminação para céu, neblina, luzes da cena,
// janelas e luzes das residências. Tudo é derivado do mesmo relógio
// (`clockStartedAt` + instante atual, mesma aritmética de createGameClock),
// sem estado acumulado entre quadros: o resultado num instante é o mesmo
// com a cena aberta desde cedo ou depois de um F5 (recarga) — essa é a
// correção do "escurecimento incompleto às 19h".
//
// Curva e constantes visuais idênticas às da baseline (LiveDayNightController
// antes da Sprint 02), para preservar o visual noturno aprovado. Nenhum valor
// aqui afeta regras do jogo: o estágio DAY/NIGHT que governa o trabalho dos
// moradores continua sendo `getTimeStage` (18:00 → 05:59 = NIGHT).
// ---------------------------------------------------------------------------

/** Janelas de transição, em minutos do dia (05:00–07:00 e 18:00–20:00). */
export const DAY_NIGHT_CURVE = {
  dawnStart: 5 * 60,
  dawnEnd: 7 * 60,
  duskStart: 18 * 60,
  duskEnd: 20 * 60,
} as const

/** Paleta e intensidades da baseline (0 = noite plena, 1 = dia pleno). */
export const DAY_NIGHT_PALETTE = {
  skyNight: "#18243d",
  skyDay: "#9fc9e8",
  groundNight: "#111827",
  groundDay: "#4a6b3a",
  hemisphereNight: "#445b92",
  hemisphereDay: "#dcefff",
  ambient: { night: 0.28, range: 0.47 },
  hemisphere: { night: 0.16, range: 0.54 },
  directional: { night: 0.35, range: 1.15 },
} as const

/**
 * Degraus do brilho das janelas e das luzes das residências. A intensidade
 * contínua é arredondada para degraus para que os prédios (componentes
 * `memo`) só re-renderizem algumas vezes por transição, nunca por quadro.
 */
export const NIGHT_INTENSITY_STEPS = 4

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function normalizeMinute(minuteOfDay: number) {
  return ((minuteOfDay % MINUTES_PER_GAME_DAY) + MINUTES_PER_GAME_DAY) % MINUTES_PER_GAME_DAY
}

/** Fator de luz do dia (0 = noite plena, 1 = dia pleno), contínuo. */
export function getDaylightFactor(minuteOfDay: number): number {
  const minute = normalizeMinute(minuteOfDay)
  return Math.min(
    smoothstep(DAY_NIGHT_CURVE.dawnStart, DAY_NIGHT_CURVE.dawnEnd, minute),
    1 - smoothstep(DAY_NIGHT_CURVE.duskStart, DAY_NIGHT_CURVE.duskEnd, minute),
  )
}

export interface DayNightLighting {
  /** 0 = noite plena, 1 = dia pleno (fator de interpolação das cores). */
  daylight: number
  ambientIntensity: number
  hemisphereIntensity: number
  directionalIntensity: number
}

/** Intensidades das luzes fixas da cena para um fator de luz do dia. */
export function getDayNightLighting(daylight: number): DayNightLighting {
  const light = Math.max(0, Math.min(1, daylight))
  const { ambient, hemisphere, directional } = DAY_NIGHT_PALETTE
  return {
    daylight: light,
    ambientIntensity: ambient.night + light * ambient.range,
    hemisphereIntensity: hemisphere.night + light * hemisphere.range,
    directionalIntensity: directional.night + light * directional.range,
  }
}

/**
 * Brilho noturno das janelas e das luzes das residências, em degraus de
 * 1 / NIGHT_INTENSITY_STEPS. Zero durante o estágio DAY (como na baseline:
 * janelas só acendem no estágio NIGHT), e no estágio NIGHT acompanha a
 * escuridão do céu (1 na noite plena, igual à baseline).
 */
export function getNightIntensity(stage: TimeStage, daylight: number): number {
  if (stage !== "NIGHT") return 0
  const darkness = 1 - Math.max(0, Math.min(1, daylight))
  return Math.round(darkness * NIGHT_INTENSITY_STEPS) / NIGHT_INTENSITY_STEPS
}

export interface DayNightState extends DayNightLighting {
  minuteOfDay: number
  stage: TimeStage
  isNight: boolean
  nightIntensity: number
}

/**
 * Estado visual completo num instante. Função pura do relógio: não depende
 * de quadros anteriores, do delta do renderizador nem da resposta do
 * servidor. Mesma entrada → mesma saída (equivalência após F5).
 */
export function getDayNightState(
  startedAt: number,
  now: number,
  config: GameClockConfig = DEFAULT_GAME_CLOCK_CONFIG,
): DayNightState {
  const minuteOfDay = getGameMinuteOfDayPrecise(startedAt, now, config)
  const daylight = getDaylightFactor(minuteOfDay)
  // O estágio usa o minuto INTEIRO, exatamente como createGameClock.
  const stage = getTimeStage(Math.floor(minuteOfDay))
  return {
    ...getDayNightLighting(daylight),
    minuteOfDay,
    stage,
    isNight: stage === "NIGHT",
    nightIntensity: getNightIntensity(stage, daylight),
  }
}

/**
 * Normaliza `clockStartedAt` (número em ms ou data serializada) para ms.
 * Devolve `null` se ausente ou inválido.
 */
export function normalizeClockStart(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

// ---------------------------------------------------------------------------
// Sincronização do estágio de trabalho com o servidor (SYNC_TIME_STAGE).
//
// O cliente verifica o relógio 1 vez por segundo (setInterval, nunca por
// quadro) e pede ao servidor para reconciliar quando o estágio local muda.
// Antes da Sprint 02, uma falha de rede era ignorada e o pedido nunca era
// repetido: prédios e moradores ficavam no estágio anterior até o F5.
// Agora a falha é repetida com espera exponencial (5 s, 10 s, 20 s, 40 s e
// depois a cada 60 s), até STAGE_SYNC_MAX_ATTEMPTS por transição (≈ 16 min,
// mais que um período de 12 min reais). Uma resposta bem-sucedida do servidor
// (autoritativa) encerra a pendência. Nunca há dois pedidos simultâneos.
// ---------------------------------------------------------------------------

export const STAGE_SYNC_RETRY_MS = 5_000
export const STAGE_SYNC_MAX_RETRY_MS = 60_000
export const STAGE_SYNC_MAX_ATTEMPTS = 20

/** Espera antes da próxima tentativa, depois de `failedAttempts` falhas seguidas. */
export function stageSyncRetryDelay(failedAttempts: number, baseMs = STAGE_SYNC_RETRY_MS, maxMs = STAGE_SYNC_MAX_RETRY_MS) {
  const exponent = Math.max(0, failedAttempts - 1)
  return Math.min(maxMs, baseMs * 2 ** Math.min(exponent, 30))
}

export interface StageSyncTracker {
  /** Chamado a cada verificação; devolve true se deve enviar SYNC_TIME_STAGE agora. */
  tick(localStage: TimeStage, now: number): boolean
  /** Resposta bem-sucedida do servidor: encerra a pendência. */
  succeed(): void
  /** Falha (rede ou `success: false`): agenda nova tentativa. */
  fail(now: number): void
  /** Estado interno, para diagnóstico e testes. */
  snapshot(): { lastStage: TimeStage; pending: boolean; inFlight: boolean; attempts: number }
}

export function createStageSyncTracker(
  initialStage: TimeStage,
  options: { retryMs?: number; maxRetryMs?: number; maxAttempts?: number } = {},
): StageSyncTracker {
  const retryMs = options.retryMs ?? STAGE_SYNC_RETRY_MS
  const maxRetryMs = options.maxRetryMs ?? STAGE_SYNC_MAX_RETRY_MS
  const maxAttempts = options.maxAttempts ?? STAGE_SYNC_MAX_ATTEMPTS
  let lastStage = initialStage
  let pending = false
  let inFlight = false
  let inFlightStage: TimeStage | null = null
  let attempts = 0
  let nextAttemptAt = 0

  return {
    tick(localStage, now) {
      if (localStage !== lastStage) {
        // Nova transição: pendência nova, com o contador zerado.
        lastStage = localStage
        pending = true
        attempts = 0
        nextAttemptAt = 0
      }
      if (!pending || inFlight || attempts >= maxAttempts || now < nextAttemptAt) return false
      inFlight = true
      inFlightStage = lastStage
      attempts += 1
      return true
    },
    succeed() {
      inFlight = false
      // Se o estágio local mudou de novo durante o pedido, a pendência nova
      // continua aberta.
      if (inFlightStage === lastStage) pending = false
      inFlightStage = null
    },
    fail(now) {
      inFlight = false
      inFlightStage = null
      nextAttemptAt = now + stageSyncRetryDelay(attempts, retryMs, maxRetryMs)
    },
    snapshot() {
      return { lastStage, pending, inFlight, attempts }
    },
  }
}
