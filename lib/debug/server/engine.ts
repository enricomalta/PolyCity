import "server-only"

import type { City, CityPolicy, CityState } from "@/types/city"
import type { BuildingType, GameAction } from "@/types/game"
import { getBuilding } from "@/lib/game/buildings"
import { applyBudgetTicks, toCents } from "@/lib/game/economy"
import { TICK_MS, type BudgetCoefficients } from "@/lib/game/balance"
import { createGameClock } from "@/lib/game/clock"
import { createGameTime } from "@/lib/game/time"
import {
  applyActionToCityDoc,
  cityDocToState,
  reconcileCityDoc,
  refreshCommuteStates,
  roadStatusForWear,
  settleHousehold,
  type CityDoc,
  type EngineOptions,
  type PendingCityWrites,
} from "@/lib/game/server"
import { coefficientKeyFor, PARAMETER_BY_ID, PRESET_BY_ID, UNLIMITED_MONEY_VALUE } from "../registry"
import { SANDBOX_MAX_ADVANCE_STEPS, SANDBOX_MAX_CITIZENS } from "../registry/parameters"
import { checkIntegrity, collectIntegrityIssues } from "../invariants"
import { validateArgs } from "../validation"
import { validateGameAction } from "@/lib/game/validation"
import { COMMAND_BY_ID } from "../registry/commands"
import { validateConfigPatch, type ScenarioCityPayload, type ScenarioConfigs, type MetricMap } from "../contracts"
import {
  ALLOWED_SPEEDS,
  MS_PER_GAME_MINUTE,
  effectiveVirtualNow,
  minutesUntilDay,
  minutesUntilTimeOfDay,
  planAdvanceSteps,
  reanchor,
  simulatedLabel,
} from "../time"
import type {
  CommandLogEntry,
  FlowFreezeState,
  GodModeState,
  HistoryEntry,
  IntegrityReport,
  SandboxSimState,
  SnapshotMeta,
} from "../types"

// ---------------------------------------------------------------------------
// Motor dos cenários experimentais (Sprint 02.1).
//
// Puro em relação ao banco: recebe e devolve documentos. TODA regra de jogo
// vem de lib/game/server.ts (reconcileCityDoc, applyActionToCityDoc,
// settleHousehold, roadStatusForWear) e lib/game/economy.ts — nada é
// reimplementado aqui. O que este módulo acrescenta é só o que é próprio do
// DebugTools: relógio virtual, God Mode, substituições de balanceamento e
// overrides explícitos.
// ---------------------------------------------------------------------------

export type SandboxOrigin = "blank" | "cloneOwnCity" | "scenario" | "regression"

/** Parte restaurável do cenário (conteúdo de um snapshot). */
export interface SandboxState {
  city: CityDoc
  sim: SandboxSimState
  godMode: GodModeState
  flowFreeze: FlowFreezeState
  happinessOverride: number | null
  balanceOverrides: Record<string, number>
  commandLog: CommandLogEntry[]
  /**
   * Prompt 18 — quantas operações reexecutáveis saíram do `commandLog` por
   * causa do limite MAX_COMMAND_LOG. > 0 = o registro NÃO reproduz mais o
   * cenário a partir do estado inicial: a exportação B/C é recusada (nunca
   * exporta um replay infiel em silêncio). Ausente em documentos antigos = 0.
   */
  commandLogDropped?: number
}

export interface SandboxDoc extends SandboxState {
  id: string
  ownerUid: string
  name: string
  kind: "EXPERIMENTAL"
  origin: SandboxOrigin
  createdAt: string
  updatedAt: string
  revision: number
  initialVirtualMs: number
  history: HistoryEntry[]
  recentCommandIds: string[]
  snapshots: SnapshotMeta[]
  undoStack: string[]
  redoStack: string[]
  snapshotSeq: number
  integrity: IntegrityReport
}

/**
 * Ações que o jogo dispara sozinho (chegada de carro, troca de estágio). No
 * cenário elas NÃO são executadas: o estado evolui pelo relógio virtual
 * (reconciliação determinística) e por comandos explícitos (population.fill…).
 */
export const SCENARIO_AUTOMATIC_ACTIONS: ReadonlySet<GameAction["type"]> = new Set(["OCCUPY", "ARRIVE_WORK", "ARRIVE_HOME", "SYNC_TIME_STAGE"])

export const MAX_HISTORY = 150
/**
 * Limite do registro de replay (pendência do prompt 18: lotes de chegadas do
 * tráfego também contam). Ao passar dele a operação mais antiga sai do
 * registro DE FORMA EXPLÍCITA (appendCommandLog): contador, aviso no
 * histórico e exportação recusada.
 */
export const MAX_COMMAND_LOG = 500
export const MAX_RECENT_COMMAND_IDS = 64
export const MAX_MANUAL_SNAPSHOTS = 10
export const MAX_UNDO = 10
/** Margem abaixo de 1 MiB (limite do documento Firestore). */
export const MAX_SANDBOX_BYTES = 900_000

export class DebugCommandError extends Error {
  constructor(
    readonly code: "REJECTED" | "INVALID" | "LIMIT" | "NOT_FOUND" | "CONFLICT" | "LOCKED",
    message: string,
  ) {
    super(message)
    this.name = "DebugCommandError"
  }
}

export interface CommandOutcome {
  message: string
  entity?: string | null
  parameter?: string | null
  oldValue?: unknown
  newValue?: unknown
}

export function defaultGodMode(): GodModeState {
  return { freeConstruction: false, unlimitedMoney: false, moneyBeforeUnlimited: null, freezeWear: false, freezeCitizens: false }
}

export function defaultFlowFreeze(): FlowFreezeState {
  return { freezeRevenue: false, freezeExpenses: false }
}

/** Coletor de escritas que aplica as mudanças direto no documento do cenário. */
export function writesInto(doc: CityDoc): PendingCityWrites {
  return {
    update(data) {
      Object.assign(doc, structuredClone(data))
    },
    flush() {
      // As escritas já foram aplicadas no documento; a persistência do cenário
      // é feita inteira pelo serviço (lib/debug/server/service.ts).
    },
  }
}

export function coefficientsOf(overrides: Record<string, number>): Partial<BudgetCoefficients> {
  const out: Partial<BudgetCoefficients> = {}
  for (const [id, value] of Object.entries(overrides)) {
    const key = coefficientKeyFor(id)
    if (key) out[key] = value
  }
  return out
}

// ---------------------------------------------------------------------------
// Aleatoriedade reproduzível: cada comando de topo recebe um gerador com
// semente (semente da cidade + posição no log de comandos). O replay de um
// cenário exportado repete as mesmas famílias (idades/empregos) → métricas
// idênticas. O jogo real continua usando Math.random (padrão do motor).
// ---------------------------------------------------------------------------
const commandRandom = new WeakMap<SandboxState, () => number>()

export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function commandSeed(sb: SandboxState, command: string): number {
  let h = (Number(sb.city.seed) | 0) ^ Math.imul(sb.commandLog.length + 1, 0x9e3779b1)
  for (let i = 0; i < command.length; i++) h = Math.imul(h ^ command.charCodeAt(i), 0x01000193)
  return h >>> 0
}

export function engineOptionsFor(sb: SandboxState, process?: { economy: boolean; wear: boolean; citizens: boolean }): EngineOptions {
  const flow = {
    revenue: !sb.flowFreeze.freezeRevenue && (process?.economy ?? true),
    expenses: !sb.flowFreeze.freezeExpenses && (process?.economy ?? true),
  }
  return {
    coefficients: coefficientsOf(sb.balanceOverrides),
    budgetFlow: flow.revenue && flow.expenses ? undefined : flow,
    processWear: !sb.godMode.freezeWear && (process?.wear ?? true),
    processCitizens: !sb.godMode.freezeCitizens && (process?.citizens ?? true),
    random: commandRandom.get(sb),
  }
}

export function virtualNowOf(sb: SandboxState, realNow: number): number {
  return effectiveVirtualNow(sb.sim, realNow)
}

function pinUnlimitedMoney(sb: SandboxState) {
  if (sb.godMode.unlimitedMoney) sb.city.money = UNLIMITED_MONEY_VALUE
}

/**
 * Reconcilia o cenário até o instante virtual efetivo (o relógio pode estar
 * correndo) com o motor real e reancora o relógio. Idempotente.
 */
export function syncClock(sb: SandboxState, realNow: number): number {
  const v = virtualNowOf(sb, realNow)
  reconcileCityDoc(sb.city, v, writesInto(sb.city), engineOptionsFor(sb))
  pinUnlimitedMoney(sb)
  sb.sim = reanchor(sb.sim, realNow, v)
  return v
}

/** Avança o relógio virtual processando só as consequências escolhidas. */
export function advanceSandbox(
  sb: SandboxState,
  minutes: number,
  granularity: "single" | "hour" | "day",
  process: { economy: boolean; wear: boolean; citizens: boolean },
  realNow: number,
): { from: number; to: number; steps: number } {
  const from = syncClock(sb, realNow)
  const steps = planAdvanceSteps(minutes, granularity)
  if (steps.length > SANDBOX_MAX_ADVANCE_STEPS) {
    throw new DebugCommandError("LIMIT", `Salto com ${steps.length} passos (máximo ${SANDBOX_MAX_ADVANCE_STEPS}). Use granularidade maior.`)
  }
  const options = engineOptionsFor(sb, process)
  let current = from
  for (const step of steps) {
    current += step * MS_PER_GAME_MINUTE
    reconcileCityDoc(sb.city, current, writesInto(sb.city), options)
    pinUnlimitedMoney(sb)
  }
  sb.sim = reanchor(sb.sim, realNow, current)
  return { from, to: current, steps: steps.length }
}

async function runAction(sb: SandboxState, action: GameAction, realNow: number) {
  const v = syncClock(sb, realNow)
  const result = await applyActionToCityDoc(sb.city, action, v, writesInto(sb.city), engineOptionsFor(sb))
  pinUnlimitedMoney(sb)
  return result
}

function processArgs(args: Record<string, unknown>) {
  return {
    economy: args.processEconomy !== false,
    wear: args.processWear !== false,
    citizens: args.processCitizens !== false,
  }
}

function money(n: number) {
  return `$${toCents(n).toLocaleString("pt-BR")}`
}

function findBuildingById(sb: SandboxState, id: string) {
  const idx = sb.city.buildings.findIndex((b) => b.id === id)
  if (idx === -1) throw new DebugCommandError("NOT_FOUND", `Construção ${id} não existe no cenário.`)
  return idx
}

function setRoadWear(sb: SandboxState, idx: number, wear: number) {
  const building = sb.city.buildings[idx]
  if (building.type !== "ROAD" && building.type !== "BRIDGE") throw new DebugCommandError("REJECTED", "Desgaste só se aplica a vias e pontes.")
  const current = building.maintenance ?? { status: "REGULAR" as const, wear: 0, degradationRate: 0.02, lastMaintainedAt: new Date(0).toISOString() }
  const clamped = Math.max(0, Math.min(100, wear))
  const status = roadStatusForWear(clamped)
  sb.city.buildings[idx] = { ...building, closed: status === "CLOSED", roadCondition: status, maintenance: { ...current, wear: clamped, status } }
  // Prompt 18 — rua fechada/reaberta pelo DebugTools é mudança de
  // infraestrutura como qualquer outra: cidadãos sem rota saem do trânsito e
  // quem esperava uma rota tenta de novo (mesma regra do motor do jogo).
  if (building.roadCondition !== status || Boolean(building.closed) !== (status === "CLOSED")) refreshCommuteStates(sb.city, { retry: true })
  return { before: current.wear, after: clamped, status }
}

async function settleHouseholds(sb: SandboxState, opts: { targetCitizens?: number; households?: number; respectInfrastructure: boolean }, realNow: number) {
  const v = syncClock(sb, realNow)
  let households = 0
  let skipped = 0
  const candidates = sb.city.buildings
    .map((b, idx) => ({ b, idx }))
    .filter(({ b }) => getBuilding(b.type).category === "RESIDENTIAL" && !b.occupied && !b.closed)
  for (const { b, idx } of candidates) {
    if (opts.targetCitizens !== undefined && sb.city.citizens.length >= opts.targetCitizens) break
    if (opts.households !== undefined && households >= opts.households) break
    if (sb.city.citizens.length + getBuilding(b.type).population > SANDBOX_MAX_CITIZENS) break
    if (opts.respectInfrastructure) {
      // Regra real do jogo (acesso viário + energia + água) via ação OCCUPY.
      const result = await applyActionToCityDoc(sb.city, { type: "OCCUPY", x: b.x, z: b.z }, v, writesInto(sb.city), engineOptionsFor(sb))
      if (result.success) households++
      else skipped++
    } else {
      settleHousehold(sb.city, idx, commandRandom.get(sb))
      households++
    }
  }
  pinUnlimitedMoney(sb)
  return { households, skipped }
}

async function evictHouseholds(sb: SandboxState, count: number, realNow: number) {
  const occupied = sb.city.buildings.filter((b) => getBuilding(b.type).category === "RESIDENTIAL" && b.occupied && !b.closed).reverse()
  let removed = 0
  for (const b of occupied) {
    if (removed >= count) break
    const result = await runAction(sb, { type: "VACATE", x: b.x, z: b.z }, realNow)
    if (result.success) removed++
  }
  return removed
}

function setPolicy(sb: SandboxState, mutate: (policy: CityPolicy) => void, realNow: number) {
  const policy = structuredClone(sb.city.policy)
  mutate(policy)
  return runAction(sb, { type: "SET_POLICY", policy }, realNow)
}


// ---------------------------------------------------------------------------
// Prompt 17 — lote de chegadas do tráfego (traffic.completeTrips)
// ---------------------------------------------------------------------------
export const MAX_TRIPS_PER_BATCH = 40
export const TRAFFIC_TRIP_ACTIONS: ReadonlySet<GameAction["type"]> = new Set(["OCCUPY", "ARRIVE_WORK", "ARRIVE_HOME"])
type TripAction = Extract<GameAction, { type: "OCCUPY" | "ARRIVE_WORK" | "ARRIVE_HOME" }>

/** `batch` = `{ trips: [...] }` (argumentos `json` do registro são objetos). */
export function parseTripBatch(batch: unknown): TripAction[] {
  const raw = batch && typeof batch === "object" && !Array.isArray(batch) ? (batch as { trips?: unknown }).trips : undefined
  if (!Array.isArray(raw) || raw.length === 0) throw new DebugCommandError("INVALID", "batch.trips: lista não vazia de ações OCCUPY / ARRIVE_WORK / ARRIVE_HOME.")
  if (raw.length > MAX_TRIPS_PER_BATCH) throw new DebugCommandError("INVALID", `batch.trips: no máximo ${MAX_TRIPS_PER_BATCH} chegadas por lote.`)
  return raw.map((item, index) => {
    const validation = validateGameAction(item)
    if (validation.kind !== "valid" || !TRAFFIC_TRIP_ACTIONS.has(validation.action.type)) {
      throw new DebugCommandError("INVALID", `batch.trips[${index}]: somente OCCUPY, ARRIVE_WORK ou ARRIVE_HOME válidos.`)
    }
    return validation.action as TripAction
  })
}

export interface TripCounts {
  occupy: number
  work: number
  home: number
  rejected: number
  batches: number
}

export function tripSummary(c: TripCounts): string {
  return `Deslocamentos concluídos: ${c.occupy} mudança(s), ${c.work} chegada(s) ao trabalho, ${c.home} chegada(s) em casa${c.rejected ? `; ${c.rejected} recusada(s)` : ""}${c.batches > 1 ? ` — ${c.batches} lotes acumulados` : ""}.`
}

export interface ApplyContext {
  realNow: number
  commit: string
  /** Profundidade de presets (evita recursão). */
  depth?: number
}

/**
 * Aplica um comando de CENÁRIO (allowlist) ao documento. Lança
 * DebugCommandError em recusas; o serviço desfaz tudo nesse caso.
 */
export async function applySandboxCommand(
  sb: SandboxDoc,
  command: string,
  args: Record<string, unknown>,
  ctx: ApplyContext,
): Promise<CommandOutcome> {
  if ((ctx.depth ?? 0) > 0 || commandRandom.has(sb)) return applyCommandInner(sb, command, args, ctx)
  commandRandom.set(sb, seededRandom(commandSeed(sb, command)))
  try {
    return await applyCommandInner(sb, command, args, ctx)
  } finally {
    commandRandom.delete(sb)
  }
}

async function applyCommandInner(
  sb: SandboxDoc,
  command: string,
  args: Record<string, unknown>,
  ctx: ApplyContext,
): Promise<CommandOutcome> {
  const { realNow } = ctx
  switch (command) {
    case "sandbox.rename": {
      const before = sb.name
      sb.name = String(args.name)
      sb.city.name = sb.name
      return { message: `Cenário renomeado para "${sb.name}".`, parameter: "name", oldValue: before, newValue: sb.name }
    }
    case "sandbox.recalculate": {
      syncClock(sb, realNow)
      return { message: "Estado derivado recalculado no instante simulado atual." }
    }
    case "time.pause": {
      const v = syncClock(sb, realNow)
      sb.sim = { ...sb.sim, paused: true }
      return { message: `Relógio pausado em ${simulatedLabel(sb.city.clockStartedAt, v)}.`, parameter: "paused", oldValue: false, newValue: true }
    }
    case "time.resume": {
      const v = syncClock(sb, realNow)
      sb.sim = { ...reanchor(sb.sim, realNow, v), paused: false }
      return { message: `Relógio em execução (${sb.sim.speed}×).`, parameter: "paused", oldValue: true, newValue: false }
    }
    case "time.setSpeed": {
      const speed = Number(args.speed)
      if (!ALLOWED_SPEEDS.includes(speed)) throw new DebugCommandError("INVALID", "Velocidade não permitida.")
      const v = syncClock(sb, realNow)
      const before = sb.sim.speed
      sb.sim = { ...reanchor(sb.sim, realNow, v), speed }
      return { message: `Velocidade ${speed}×.`, parameter: "speed", oldValue: before, newValue: speed }
    }
    case "time.advance":
    case "time.step":
    case "time.setTimeOfDay":
    case "time.advanceToDay": {
      const v0 = syncClock(sb, realNow)
      let minutes: number
      if (command === "time.advance") minutes = Number(args.minutes)
      else if (command === "time.step") minutes = (Number(args.ticks) * TICK_MS) / MS_PER_GAME_MINUTE
      else if (command === "time.setTimeOfDay") minutes = minutesUntilTimeOfDay(sb.city.clockStartedAt, v0, Number(args.hour), Number(args.minute))
      else {
        const m = minutesUntilDay(sb.city.clockStartedAt, v0, Number(args.day))
        if (m === null) throw new DebugCommandError("REJECTED", "Dia já passou. Para voltar no tempo, restaure um snapshot (replay arbitrário: Sprint 00.4).")
        minutes = m
      }
      const granularity = (command === "time.step" ? "single" : (args.granularity as "single" | "hour" | "day")) ?? "single"
      const process = processArgs(args)
      const moneyBefore = sb.city.money
      const r = advanceSandbox(sb, minutes, granularity, process, realNow)
      const processed = [process.economy ? "economia" : null, process.wear ? "desgaste" : null, process.citizens ? "cidadãos" : null].filter(Boolean).join(", ") || "nada (só o relógio)"
      return {
        message: `Avançou ${minutes} min de jogo em ${r.steps} passo(s): ${simulatedLabel(sb.city.clockStartedAt, r.from)} → ${simulatedLabel(sb.city.clockStartedAt, r.to)}. Processado: ${processed}. Caixa ${money(moneyBefore)} → ${money(sb.city.money)}.`,
        parameter: "virtualNow",
        oldValue: r.from,
        newValue: r.to,
      }
    }
    case "economy.adjustBalance": {
      syncClock(sb, realNow)
      if (sb.godMode.unlimitedMoney) throw new DebugCommandError("REJECTED", "Dinheiro ilimitado está ligado: desligue o God Mode para ajustar o caixa.")
      const before = sb.city.money
      const amount = Number(args.amount ?? 0)
      const mode = String(args.mode)
      const next = mode === "add" ? before + Math.abs(amount) : mode === "remove" ? before - Math.abs(amount) : mode === "set" ? amount : 0
      sb.city.money = toCents(next)
      return { message: `Caixa ${money(before)} → ${money(sb.city.money)} (mudança de estado).`, parameter: "money", oldValue: before, newValue: sb.city.money }
    }
    case "economy.runBudgetCycles": {
      syncClock(sb, realNow)
      const cycles = Number(args.cycles)
      const before = sb.city.money
      const options = engineOptionsFor(sb)
      const result = applyBudgetTicks(
        sb.city.money,
        { buildings: sb.city.buildings, citizens: sb.city.citizens, regions: sb.city.regions ?? [], policy: sb.city.policy, coefficients: options.coefficients },
        0,
        cycles * TICK_MS,
        options.budgetFlow,
      )
      sb.city.money = result.money
      pinUnlimitedMoney(sb)
      return { message: `${cycles} lançamento(s) manuais fora do relógio: ${money(before)} → ${money(sb.city.money)}.`, parameter: "money", oldValue: before, newValue: sb.city.money }
    }
    case "economy.setFlowFreeze": {
      syncClock(sb, realNow)
      const before = { ...sb.flowFreeze }
      sb.flowFreeze = { freezeRevenue: args.freezeRevenue === true, freezeExpenses: args.freezeExpenses === true }
      return { message: `Receitas ${sb.flowFreeze.freezeRevenue ? "congeladas" : "ativas"}; despesas ${sb.flowFreeze.freezeExpenses ? "congeladas" : "ativas"}.`, parameter: "flowFreeze", oldValue: before, newValue: sb.flowFreeze }
    }
    case "economy.setTaxRate": {
      const [group, key] = String(args.tax).split(".")
      const rate = Number(args.rate)
      let before = 0
      const result = await setPolicy(sb, (policy) => {
        if (group === "income") {
          const k = key as keyof CityPolicy["classTaxRates"]
          before = policy.classTaxRates[k]
          policy.classTaxRates[k] = rate
        } else {
          const k = key as keyof CityPolicy["selectiveTaxes"]
          before = policy.selectiveTaxes[k]
          policy.selectiveTaxes[k] = rate
        }
      }, realNow)
      if (!result.success) throw new DebugCommandError("REJECTED", result.message ?? "Política recusada pelo motor.")
      return { message: `Alíquota ${String(args.tax)}: ${before}% → ${rate}% (SET_POLICY).`, parameter: `policy.${String(args.tax)}`, oldValue: before, newValue: rate }
    }
    case "economy.setServiceFunding": {
      const service = String(args.service) as keyof CityPolicy["services"]
      const level = Number(args.level) as CityPolicy["services"][typeof service]
      const before = sb.city.policy.services[service]
      const result = await setPolicy(sb, (policy) => { policy.services[service] = level }, realNow)
      if (!result.success) throw new DebugCommandError("REJECTED", result.message ?? "Política recusada pelo motor.")
      return { message: `Verba de ${service}: ${before} → ${level} (SET_POLICY).`, parameter: `policy.services.${service}`, oldValue: before, newValue: level }
    }
    case "balance.setParameter": {
      const id = String(args.parameterId)
      const def = PARAMETER_BY_ID.get(id)
      if (!def || !coefficientKeyFor(id)) throw new DebugCommandError("INVALID", "Parâmetro não substituível em cenário.")
      const value = Number(args.value)
      if ((def.min !== undefined && value < def.min) || (def.max !== undefined && value > def.max)) throw new DebugCommandError("INVALID", `${def.name}: faixa ${def.min}–${def.max}.`)
      syncClock(sb, realNow) // fecha o período anterior com o valor antigo
      const before = sb.balanceOverrides[id] ?? def.defaultValue
      if (value === def.defaultValue) delete sb.balanceOverrides[id]
      else sb.balanceOverrides[id] = value
      return { message: `${def.name}: ${String(before)} → ${value} ${def.unit} (somente neste cenário).`, parameter: id, oldValue: before, newValue: value }
    }
    case "balance.resetParameter": {
      const id = String(args.parameterId)
      const def = PARAMETER_BY_ID.get(id)
      if (!def) throw new DebugCommandError("INVALID", "Parâmetro desconhecido.")
      syncClock(sb, realNow)
      const before = sb.balanceOverrides[id] ?? def.defaultValue
      delete sb.balanceOverrides[id]
      return { message: `${def.name} restaurado para ${String(def.defaultValue)}.`, parameter: id, oldValue: before, newValue: def.defaultValue }
    }
    case "balance.resetAll": {
      syncClock(sb, realNow)
      const before = { ...sb.balanceOverrides }
      sb.balanceOverrides = {}
      return { message: `${Object.keys(before).length} substituição(ões) removida(s).`, parameter: "balanceOverrides", oldValue: before, newValue: {} }
    }
    case "balance.applyPatch": {
      const validation = validateConfigPatch(args.patch, ctx.commit)
      if (!validation.ok || !validation.value) throw new DebugCommandError("INVALID", `Patch inválido: ${validation.issues.filter((i) => i.level === "error").map((i) => `${i.path}: ${i.message}`).slice(0, 3).join("; ")}`)
      const restart = validation.value.changes.filter((c) => c.requiresRestart)
      if (restart.length) throw new DebugCommandError("REJECTED", `O patch contém ${restart.length} item(ns) que exigem reinício; remova-os para aplicar em cenário.`)
      syncClock(sb, realNow)
      const before = { ...sb.balanceOverrides }
      for (const change of validation.value.changes) {
        const def = PARAMETER_BY_ID.get(change.parameterId)
        if (!def) continue
        if (change.newValue === def.defaultValue) delete sb.balanceOverrides[def.id]
        else sb.balanceOverrides[def.id] = change.newValue
      }
      return { message: `Patch "${validation.value.profileName}" aplicado (${validation.value.changes.length} parâmetro(s)).`, parameter: "balanceOverrides", oldValue: before, newValue: { ...sb.balanceOverrides } }
    }
    case "population.fill": {
      const target = Number(args.targetPopulation)
      const before = sb.city.citizens.length
      if (target <= before) return { message: `O cenário já tem ${before} cidadãos (meta ${target}).`, parameter: "citizens", oldValue: before, newValue: before }
      const respect = args.respectInfrastructure !== false
      const r = await settleHouseholds(sb, { targetCitizens: target, respectInfrastructure: respect }, realNow)
      const after = sb.city.citizens.length
      const shortfall = Math.max(0, target - after)
      return {
        message: `${r.households} família(s) mudaram (${before} → ${after} cidadãos)${respect ? `; ${r.skipped} residência(s) recusadas pela regra do OCCUPY` : " SEM exigir via/redes (God Mode)"}${shortfall ? `; faltaram ${shortfall} por capacidade/limite` : ""}.`,
        parameter: "citizens", oldValue: before, newValue: after,
      }
    }
    case "population.evictHouseholds": {
      syncClock(sb, realNow)
      const before = sb.city.citizens.length
      const removed = await evictHouseholds(sb, Number(args.households), realNow)
      return { message: `${removed} família(s) removida(s) pela ação VACATE (${before} → ${sb.city.citizens.length} cidadãos).`, parameter: "citizens", oldValue: before, newValue: sb.city.citizens.length }
    }
    case "population.evictBuilding": {
      const idx = findBuildingById(sb, String(args.buildingId))
      const b = sb.city.buildings[idx]
      const before = sb.city.citizens.length
      const result = await runAction(sb, { type: "VACATE", x: b.x, z: b.z }, realNow)
      if (!result.success) throw new DebugCommandError("REJECTED", result.message ?? "VACATE recusado.")
      return { message: `Residência ${b.id} desocupada (${before} → ${sb.city.citizens.length} cidadãos).`, entity: b.id, parameter: "citizens", oldValue: before, newValue: sb.city.citizens.length }
    }
    case "happiness.setOverride": {
      syncClock(sb, realNow)
      const before = sb.happinessOverride
      sb.happinessOverride = Number(args.value)
      return { message: `Override de felicidade: ${sb.happinessOverride}.`, parameter: "happiness", oldValue: before, newValue: sb.happinessOverride }
    }
    case "happiness.clearOverride": {
      syncClock(sb, realNow)
      const before = sb.happinessOverride
      sb.happinessOverride = null
      return { message: "Felicidade volta a ser a derivada pelo motor.", parameter: "happiness", oldValue: before, newValue: null }
    }
    case "buildings.build": {
      const type = String(args.buildingType) as BuildingType
      const def = getBuilding(type)
      syncClock(sb, realNow)
      const saved = sb.city.money
      if (sb.godMode.freeConstruction) sb.city.money = Math.max(saved, def.cost, 0)
      const result = await runAction(sb, { type: "BUILD", buildingType: type, x: Number(args.x), z: Number(args.z), rotation: Number(args.rotation ?? 0) }, realNow)
      if (sb.godMode.freeConstruction) sb.city.money = saved
      pinUnlimitedMoney(sb)
      if (!result.success) throw new DebugCommandError("REJECTED", result.message ?? "Construção recusada pelo motor.")
      return { message: `${def.name} em (${String(args.x)}, ${String(args.z)})${sb.godMode.freeConstruction ? " — gratuita (God Mode)" : ` — ${money(def.cost)}`}.`, entity: `${String(args.x)}:${String(args.z)}`, parameter: "money", oldValue: saved, newValue: sb.city.money }
    }
    case "buildings.demolish": {
      const before = sb.city.money
      const result = await runAction(sb, { type: "DEMOLISH", x: Number(args.x), z: Number(args.z) }, realNow)
      if (!result.success) throw new DebugCommandError("REJECTED", result.message ?? "Demolição recusada pelo motor.")
      return { message: result.message ?? "Demolido.", entity: `${String(args.x)}:${String(args.z)}`, parameter: "money", oldValue: before, newValue: sb.city.money }
    }
    case "buildings.setClosed": {
      const closed = args.closed === true
      const result = await runAction(sb, { type: closed ? "CLOSE" : "OPEN", x: Number(args.x), z: Number(args.z) }, realNow)
      if (!result.success) throw new DebugCommandError("REJECTED", result.message ?? "Ação recusada pelo motor.")
      return { message: result.message ?? (closed ? "Fechada." : "Aberta."), entity: `${String(args.x)}:${String(args.z)}`, parameter: "closed", oldValue: !closed, newValue: closed }
    }
    case "game.action": {
      const validation = validateGameAction(args.action)
      if (validation.kind !== "valid") throw new DebugCommandError("INVALID", validation.kind === "invalid" ? validation.message : "Ação do jogo desconhecida.")
      const action = validation.action
      if (SCENARIO_AUTOMATIC_ACTIONS.has(action.type)) {
        throw new DebugCommandError("REJECTED", `Ação automática ${action.type} não é aceita no cenário: ele evolui pelo relógio virtual e pelos comandos explícitos.`)
      }
      // BUILD segue exatamente o comando buildings.build (inclui o God Mode
      // "construção gratuita", cujo escopo declarado é esse comando).
      if (action.type === "BUILD") {
        return applyCommandInner(sb, "buildings.build", { buildingType: action.buildingType, x: action.x, z: action.z, rotation: action.rotation ?? 0 }, ctx)
      }
      const before = sb.city.money
      const result = await runAction(sb, action, realNow)
      if (!result.success) throw new DebugCommandError("REJECTED", result.message ?? "Ação recusada pelo motor.")
      if (action.type === "RENAME_CITY") sb.name = sb.city.name
      const at = "x" in action && "z" in action ? `${String(action.x)}:${String(action.z)}` : null
      return { message: `${action.type}: ${result.message ?? "ok"}`, entity: at, parameter: "money", oldValue: before, newValue: sb.city.money }
    }
    case "traffic.completeTrips": {
      const trips = parseTripBatch(args.batch)
      const v = syncClock(sb, realNow)
      const counts = { occupy: 0, work: 0, home: 0, rejected: 0, batches: 1 }
      const refusals: string[] = []
      for (const action of trips) {
        const label = action.type === "OCCUPY" ? `OCCUPY ${action.x}:${action.z}` : `${action.type} ${action.citizenId}`
        if (action.type === "OCCUPY") {
          const target = sb.city.buildings.find((b) => b.x === action.x && b.z === action.z)
          if (target && sb.city.citizens.length + getBuilding(target.type).population > SANDBOX_MAX_CITIZENS) {
            counts.rejected++
            refusals.push(`${label}: limite de ${SANDBOX_MAX_CITIZENS} cidadãos do cenário`)
            continue
          }
        }
        // Ação REAL do motor (mesma validação da cidade oficial).
        const result = await applyActionToCityDoc(sb.city, action, v, writesInto(sb.city), engineOptionsFor(sb))
        if (!result.success) {
          counts.rejected++
          refusals.push(`${label}: ${result.message ?? "recusada"}`)
          continue
        }
        if (action.type === "OCCUPY") counts.occupy++
        else if (action.type === "ARRIVE_WORK") counts.work++
        else counts.home++
      }
      pinUnlimitedMoney(sb)
      if (counts.occupy + counts.work + counts.home === 0) {
        throw new DebugCommandError("REJECTED", `Nenhuma chegada registrada (${counts.rejected} recusada(s)): ${refusals.slice(0, 3).join("; ")}.`)
      }
      return { message: tripSummary(counts), parameter: "trips", oldValue: null, newValue: counts }
    }
    case "roads.setWear": {
      syncClock(sb, realNow)
      const idx = findBuildingById(sb, String(args.buildingId))
      const r = setRoadWear(sb, idx, Number(args.wear))
      return { message: `Desgaste ${r.before.toFixed(1)} → ${r.after.toFixed(1)} (${r.status}).`, entity: String(args.buildingId), parameter: "maintenance.wear", oldValue: r.before, newValue: r.after }
    }
    case "godMode.set": {
      syncClock(sb, realNow)
      const option = String(args.option) as keyof Omit<GodModeState, "moneyBeforeUnlimited">
      const enabled = args.enabled === true
      const before = sb.godMode[option]
      if (option === "unlimitedMoney") {
        if (enabled && !before) {
          sb.godMode.moneyBeforeUnlimited = sb.city.money
        } else if (!enabled && before) {
          sb.city.money = sb.godMode.moneyBeforeUnlimited ?? sb.city.money
          sb.godMode.moneyBeforeUnlimited = null
        }
      }
      sb.godMode[option] = enabled
      pinUnlimitedMoney(sb)
      return { message: `God Mode ${option}: ${enabled ? "LIGADO" : "desligado"}.`, parameter: `godMode.${option}`, oldValue: before, newValue: enabled }
    }
    case "event.trigger": {
      const eventId = String(args.eventId)
      const magnitude = Number(args.magnitude)
      syncClock(sb, realNow)
      if (eventId === "budgetShock") {
        if (sb.godMode.unlimitedMoney) throw new DebugCommandError("REJECTED", "Dinheiro ilimitado está ligado: o choque não teria efeito.")
        const before = sb.city.money
        sb.city.money = toCents(before + magnitude)
        return { message: `Evento: choque orçamentário de ${money(magnitude)} (${money(before)} → ${money(sb.city.money)}).`, parameter: "money", oldValue: before, newValue: sb.city.money }
      }
      if (eventId === "roadDamage") {
        if (magnitude <= 0 || magnitude > 100) throw new DebugCommandError("INVALID", "Dano às vias: intensidade de 1 a 100 pontos.")
        let count = 0
        sb.city.buildings.forEach((b, idx) => {
          if (b.type !== "ROAD" && b.type !== "BRIDGE") return
          setRoadWear(sb, idx, (b.maintenance?.wear ?? 0) + magnitude)
          count++
        })
        return { message: `Evento: dano às vias (+${magnitude}) em ${count} trecho(s).`, parameter: "maintenance.wear", oldValue: null, newValue: magnitude }
      }
      if (eventId === "migrationWave" || eventId === "exodus") {
        if (!Number.isInteger(magnitude) || magnitude < 1 || magnitude > 1000) throw new DebugCommandError("INVALID", "Intensidade = número de famílias (1 a 1000).")
        const before = sb.city.citizens.length
        if (eventId === "migrationWave") {
          const r = await settleHouseholds(sb, { households: magnitude, respectInfrastructure: true }, realNow)
          return { message: `Evento: ${r.households} família(s) chegaram (${before} → ${sb.city.citizens.length}).`, parameter: "citizens", oldValue: before, newValue: sb.city.citizens.length }
        }
        const removed = await evictHouseholds(sb, magnitude, realNow)
        return { message: `Evento: ${removed} família(s) partiram (${before} → ${sb.city.citizens.length}).`, parameter: "citizens", oldValue: before, newValue: sb.city.citizens.length }
      }
      throw new DebugCommandError("LOCKED", `Evento bloqueado ou desconhecido: ${eventId}.`)
    }
    case "scenario.applyPreset": {
      if ((ctx.depth ?? 0) > 0) throw new DebugCommandError("INVALID", "Presets não podem ser aninhados.")
      const preset = PRESET_BY_ID.get(String(args.presetId))
      if (!preset) throw new DebugCommandError("INVALID", "Preset desconhecido.")
      const messages: string[] = []
      for (const step of preset.steps) {
        const def = COMMAND_BY_ID.get(step.command)
        if (!def) throw new DebugCommandError("INVALID", `Preset com comando desconhecido: ${step.command}.`)
        const parsed = validateArgs(def, step.args)
        if (!parsed.ok) throw new DebugCommandError("INVALID", parsed.message)
        const outcome = await applySandboxCommand(sb, step.command, parsed.args, { ...ctx, depth: 1 })
        messages.push(outcome.message)
      }
      return { message: `Preset "${preset.name}": ${messages.join(" | ")}`, parameter: "preset", newValue: preset.id }
    }
    default:
      throw new DebugCommandError("INVALID", `Comando sem handler de cenário: ${command}.`)
  }
}

// ---------------------------------------------------------------------------
// Visão do cenário (DTO para o cliente) e métricas
// ---------------------------------------------------------------------------
export interface SandboxView {
  id: string
  name: string
  origin: SandboxOrigin
  revision: number
  createdAt: string
  updatedAt: string
  city: City
  state: CityState
  derivedHappiness: number
  sim: SandboxSimState & { virtualNow: number; serverNow: number; label: string }
  godMode: GodModeState
  flowFreeze: FlowFreezeState
  happinessOverride: number | null
  balanceOverrides: Record<string, number>
  history: HistoryEntry[]
  snapshots: SnapshotMeta[]
  undoDepth: number
  redoDepth: number
  commandLogLength: number
  /** Prompt 18: limite do registro e operações já fora dele (0 = replay fiel). */
  commandLogCapacity: number
  commandLogDropped: number
  integrity: IntegrityReport
  sizeBytes: number
}

/** Estado derivado no instante virtual efetivo, sem alterar o documento. */
export function deriveSandboxState(sb: SandboxDoc, realNow: number): { state: CityState; derivedHappiness: number; virtualNow: number } {
  const clone = structuredClone(sandboxStateOf(sb))
  const virtualNow = syncClock(clone, realNow)
  const state = cityDocToState(clone.city, virtualNow, engineOptionsFor(clone))
  const derivedHappiness = state.happiness
  if (sb.happinessOverride !== null) state.happiness = sb.happinessOverride
  return { state, derivedHappiness, virtualNow }
}

export function sandboxSizeBytes(sb: SandboxDoc): number {
  return JSON.stringify(sb).length
}

export function buildSandboxView(sb: SandboxDoc, realNow: number): SandboxView {
  const { state, derivedHappiness, virtualNow } = deriveSandboxState(sb, realNow)
  return {
    id: sb.id,
    name: sb.name,
    origin: sb.origin,
    revision: sb.revision,
    createdAt: sb.createdAt,
    updatedAt: sb.updatedAt,
    city: {
      id: sb.id,
      ownerId: "debug-sandbox",
      name: sb.name,
      seed: sb.city.seed,
      clockStartedAt: sb.city.clockStartedAt,
      createdAt: sb.city.createdAt,
      updatedAt: sb.city.updatedAt,
    },
    state,
    derivedHappiness,
    sim: { ...sb.sim, virtualNow, serverNow: realNow, label: simulatedLabel(sb.city.clockStartedAt, virtualNow) },
    godMode: sb.godMode,
    flowFreeze: sb.flowFreeze,
    happinessOverride: sb.happinessOverride,
    balanceOverrides: sb.balanceOverrides,
    history: sb.history.slice(-100).reverse(),
    snapshots: sb.snapshots,
    undoDepth: sb.undoStack.length,
    redoDepth: sb.redoStack.length,
    commandLogLength: sb.commandLog.length,
    commandLogCapacity: MAX_COMMAND_LOG,
    commandLogDropped: sb.commandLogDropped ?? 0,
    // Documentos anteriores ao prompt 14 não têm `total`: recalcula do estado
    // guardado (mesmo resultado que o servidor gravaria hoje).
    integrity: typeof sb.integrity?.total === "number" ? sb.integrity : integrityOf(sb),
    sizeBytes: sandboxSizeBytes(sb),
  }
}

export function sandboxStateOf(sb: SandboxState): SandboxState {
  return {
    city: sb.city,
    sim: sb.sim,
    godMode: sb.godMode,
    flowFreeze: sb.flowFreeze,
    happinessOverride: sb.happinessOverride,
    balanceOverrides: sb.balanceOverrides,
    commandLog: sb.commandLog,
    commandLogDropped: sb.commandLogDropped ?? 0,
  }
}

/**
 * Acrescenta uma operação ao registro de replay. Se o limite for excedido, a
 * mais antiga sai, o contador `commandLogDropped` sobe e a função devolve o
 * aviso que o chamador PRECISA anexar ao histórico (nada é descartado em
 * silêncio). Devolve null quando o registro continua fiel.
 */
export function appendCommandLog(sb: SandboxState, entry: CommandLogEntry): string | null {
  const next = [...sb.commandLog, entry]
  if (next.length <= MAX_COMMAND_LOG) {
    sb.commandLog = next
    return null
  }
  const dropped = next.length - MAX_COMMAND_LOG
  sb.commandLog = next.slice(dropped)
  sb.commandLogDropped = (sb.commandLogDropped ?? 0) + dropped
  return replayTruncationMessage(sb.commandLogDropped)
}

export const REPLAY_TRUNCATION_PREFIX = "Registro de replay no limite"

export function replayTruncationMessage(dropped: number): string {
  return `${REPLAY_TRUNCATION_PREFIX} (${MAX_COMMAND_LOG}): ${dropped} operação(ões) mais antiga(s) fora do registro — este cenário não pode mais ser exportado como replay fiel (B/C). Restaure um snapshot anterior ou crie um novo cenário a partir deste estado.`
}

function integritySubjectOf(sb: SandboxState) {
  return { money: sb.city.money, buildings: sb.city.buildings, citizens: sb.city.citizens }
}

/** Relatório armazenável (lista limitada; `total` real). */
export function integrityOf(sb: SandboxState): IntegrityReport {
  return checkIntegrity(integritySubjectOf(sb))
}

/** TODAS as inconsistências do estado, calculadas agora (sem limite). */
export function allIntegrityIssuesOf(sb: SandboxState) {
  return collectIntegrityIssues(integritySubjectOf(sb))
}

/**
 * Quantidade REAL calculada do estado — a ÚNICA usada para decidir se um
 * comando piorou a integridade (nunca a lista armazenada/truncada).
 */
export function integrityCountOf(sb: SandboxState): number {
  return allIntegrityIssuesOf(sb).length
}

export function metricsOf(sb: SandboxDoc, realNow: number): MetricMap {
  const { state, virtualNow } = deriveSandboxState(sb, realNow)
  const clock = createGameClock(sb.city.clockStartedAt, virtualNow)
  return {
    money: state.money,
    population: state.population,
    citizens: sb.city.citizens.length,
    buildings: sb.city.buildings.length,
    happiness: state.happiness,
    energy: state.energy,
    water: state.water,
    day: clock.day,
    totalMinutes: clock.totalMinutes,
    budgetNet: state.budget?.net ?? 0,
    employed: sb.city.citizens.filter((c) => c.employed).length,
  }
}

// ---------------------------------------------------------------------------
// Conversões cidade ↔ payload exportável (sem dono/uid/e-mail)
// ---------------------------------------------------------------------------
export function cityToPayload(city: CityDoc): ScenarioCityPayload {
  return {
    name: city.name,
    seed: city.seed,
    money: city.money,
    lastTickAt: city.lastTickAt,
    clockStartedAt: city.clockStartedAt,
    timeStage: city.timeStage,
    policy: structuredClone(city.policy) as unknown as Record<string, unknown>,
    regions: structuredClone(city.regions ?? []),
    buildings: structuredClone(city.buildings),
    citizens: structuredClone(city.citizens),
    terrainOverrides: structuredClone((city.terrainOverrides ?? {}) as Record<string, string>),
  }
}

export function payloadToCity(payload: ScenarioCityPayload, id: string, nowIso: string): CityDoc {
  return {
    id,
    ownerId: "debug-sandbox",
    name: payload.name,
    seed: payload.seed,
    createdAt: nowIso,
    updatedAt: nowIso,
    money: payload.money,
    lastTickAt: payload.lastTickAt,
    clockStartedAt: payload.clockStartedAt,
    gameTime: createGameTime(),
    timeStage: payload.timeStage,
    policy: structuredClone(payload.policy) as unknown as CityPolicy,
    regions: structuredClone(payload.regions) as CityDoc["regions"],
    buildings: structuredClone(payload.buildings) as CityDoc["buildings"],
    terrainOverrides: structuredClone(payload.terrainOverrides) as CityDoc["terrainOverrides"],
    citizens: structuredClone(payload.citizens) as CityDoc["citizens"],
  }
}

export function configsOf(sb: SandboxState): ScenarioConfigs {
  return {
    balanceOverrides: { ...sb.balanceOverrides },
    godMode: {
      freeConstruction: sb.godMode.freeConstruction,
      unlimitedMoney: sb.godMode.unlimitedMoney,
      freezeWear: sb.godMode.freezeWear,
      freezeCitizens: sb.godMode.freezeCitizens,
    },
    flowFreeze: { ...sb.flowFreeze },
    happinessOverride: sb.happinessOverride,
  }
}
