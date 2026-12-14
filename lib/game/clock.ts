export type TimeStage =
  | "DAY"
  | "NIGHT"

export interface GameClock {
  day: number
  hour: number
  minute: number
  totalMinutes: number
  stage: TimeStage
}

export interface GameClockConfig {
  /**
   * Quantos minutos reais representam um dia inteiro no jogo.
   *
   * Padrão: 24 minutos reais = 1 dia do jogo (1 s real = 1 min de jogo).
   */
  realMinutesPerGameDay: number

  /**
   * Minuto inicial do mundo.
   *
   * 00:00 = meia-noite.
   */
  initialGameMinute: number
}

export const MINUTES_PER_GAME_DAY = 1440

const MS_PER_REAL_MINUTE = 60_000

export const DEFAULT_GAME_CLOCK_CONFIG: GameClockConfig = {
  realMinutesPerGameDay: 24,
  initialGameMinute: 7 * 60,
}

/**
 * Retorna o estágio do dia com base no horário.
 *
 * Comportamento vigente (fixado por CLK-09/CLK-11):
 *
 * 18:00 → 05:59 = NIGHT (moradores em casa)
 * 06:00 → 17:59 = DAY (moradores trabalhando)
 *
 * O estágio é discreto e governa o estado de trabalho no servidor. A
 * aparência do céu e das luzes usa a curva contínua de `lib/game/dayNight.ts`,
 * derivada do mesmo relógio (Sprint 02).
 */
export function getTimeStage(
  minuteOfDay: number,
): TimeStage {
  const normalized =
    ((minuteOfDay % 1440) + 1440) % 1440

  const dayStart = 6 * 60
  const nightStart = 18 * 60

  if (
    normalized >= dayStart &&
    normalized < nightStart
  ) {
    return "DAY"
  }

  return "NIGHT"
}

/**
 * Cria o relógio a partir de um timestamp.
 *
 * O timestamp representa o momento em que o relógio do jogo começou.
 * A partir dele conseguimos reconstruir o horário mesmo depois que o
 * jogador fecha o jogo.
 */
export function createGameClock(
  startedAt: number,
  now: number = Date.now(),
  config: GameClockConfig = DEFAULT_GAME_CLOCK_CONFIG,
): GameClock {
  // KD-01 (Sprint 02): a versão anterior dividia em etapas
  // ((ms / 60000) / 24 * 1440) e o `floor` perdia 1 minuto em fronteiras
  // exatas de segundo (21 000 ms → 20,999999999999996 → 20). Aqui a
  // multiplicação inteira vem ANTES da única divisão: para ms inteiros, o
  // quociente exato não sofre arredondamento para baixo.
  const elapsedGameMinutes =
    Math.floor(
      getElapsedGameMinutesPrecise(
        startedAt,
        now,
        config,
      ),
    )

  const totalMinutes =
    config.initialGameMinute +
    elapsedGameMinutes

  const day =
    Math.floor(totalMinutes / 1440) + 1

  const minuteOfDay =
    ((totalMinutes % 1440) + 1440) % 1440

  const hour =
    Math.floor(minuteOfDay / 60)

  const minute =
    minuteOfDay % 60

  return {
    day,
    hour,
    minute,
    totalMinutes,
    stage: getTimeStage(
      minuteOfDay,
    ),
  }
}

/**
 * Minutos de jogo decorridos desde `startedAt`, com fração (sem `floor`).
 *
 * Mesma aritmética de `createGameClock`: `Math.floor` deste valor é sempre o
 * número de minutos inteiros do relógio. Usado pela cena para transições
 * visuais contínuas (dia/noite) sem uma segunda fonte de tempo.
 */
export function getElapsedGameMinutesPrecise(
  startedAt: number,
  now: number = Date.now(),
  config: GameClockConfig = DEFAULT_GAME_CLOCK_CONFIG,
): number {
  const elapsedMs =
    Math.max(0, now - startedAt)

  const msPerGameDay =
    config.realMinutesPerGameDay *
    MS_PER_REAL_MINUTE

  return (
    (elapsedMs * MINUTES_PER_GAME_DAY) /
    msPerGameDay
  )
}

/**
 * Minuto do dia (0 ≤ valor < 1440) com fração, para a aparência dia/noite.
 */
export function getGameMinuteOfDayPrecise(
  startedAt: number,
  now: number = Date.now(),
  config: GameClockConfig = DEFAULT_GAME_CLOCK_CONFIG,
): number {
  const total =
    config.initialGameMinute +
    getElapsedGameMinutesPrecise(
      startedAt,
      now,
      config,
    )

  return (
    ((total % MINUTES_PER_GAME_DAY) +
      MINUTES_PER_GAME_DAY) %
    MINUTES_PER_GAME_DAY
  )
}

/**
 * Converte o relógio para HH:MM.
 */
export function formatGameTime(
  clock: GameClock,
): string {
  return `${String(clock.hour).padStart(
    2,
    "0",
  )}:${String(clock.minute).padStart(
    2,
    "0",
  )}`
}

/**
 * Retorna quantos minutos do jogo passaram entre dois relógios.
 */
export function getElapsedGameMinutes(
  previous: GameClock,
  current: GameClock,
): number {
  return Math.max(
    0,
    current.totalMinutes -
      previous.totalMinutes,
  )
}

/**
 * Retorna quantos dias completos passaram.
 */
export function getElapsedGameDays(
  previous: GameClock,
  current: GameClock,
): number {
  return Math.floor(
    getElapsedGameMinutes(
      previous,
      current,
    ) / 1440,
  )
}