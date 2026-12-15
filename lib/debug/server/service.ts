import "server-only"

import type { DecodedIdToken } from "firebase-admin/auth"
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore"
import { adminDb } from "@/lib/firebase/admin"
import { buildNewCityDoc, readOwnCityDocForClone } from "@/lib/game/server"
import { MODULE_BY_ID } from "../registry"
import { validateEnvelope } from "../validation"
import {
  DEFAULT_TOLERANCES,
  FORMAT_SCENARIO,
  METRIC_IDS,
  NON_REPLAYABLE_COMMANDS,
  validateRegressionProfile,
  validateScenario,
  withinTolerance,
  type MetricId,
  type MetricMap,
  type ScenarioConfigs,
  type ScenarioFile,
  type Tolerance,
} from "../contracts"
import { checkInvariant, type InvariantId } from "../invariants"
import { simulatedLabel } from "../time"
import { DEBUGTOOLS_REGISTRY_VERSION, DEBUGTOOLS_SCHEMA_VERSION, GAME_VERSION } from "../version"
import type { CommandDef, CommandLogEntry, DebugCommandEnvelope, DebugErrorCode, HistoryEntry, SnapshotMeta } from "../types"
import { currentCommit, resolveDebugAccess, type DebugAccess } from "./access"
import { checkRateLimit } from "./rateLimit"
import {
  DebugCommandError,
  MAX_HISTORY,
  MAX_MANUAL_SNAPSHOTS,
  MAX_RECENT_COMMAND_IDS,
  MAX_SANDBOX_BYTES,
  MAX_UNDO,
  appendCommandLog,
  applySandboxCommand,
  buildSandboxView,
  cityToPayload,
  configsOf,
  defaultFlowFreeze,
  defaultGodMode,
  integrityOf,
  integrityCountOf,
  allIntegrityIssuesOf,
  metricsOf,
  payloadToCity,
  REPLAY_TRUNCATION_PREFIX,
  replayTruncationMessage,
  sandboxSizeBytes,
  sandboxStateOf,
  syncClock,
  tripSummary,
  virtualNowOf,
  type CommandOutcome,
  type TripCounts,
  type SandboxDoc,
  type SandboxOrigin,
  type SandboxState,
  type SandboxView,
} from "./engine"

// ---------------------------------------------------------------------------
// Serviço do DebugTools (Sprint 02.1): autorização, allowlist, isolamento,
// duplicidade, conflitos, histórico, snapshots e persistência.
//
// Coleções (Admin SDK; as regras do Firestore negam tudo ao cliente):
//   debugUsers/{uid}                         índice de cenários + commandIds globais
//   debugSandboxes/{uid}__{sandboxId}        cenário experimental (cidade + metadados)
//   debugSnapshots/{uid}__{sandboxId}__{id}  versões completas do cenário
// NENHUMA escrita em cities/ ou users/. A única leitura fora destas coleções é
// cities/{uid} do PRÓPRIO usuário, para "cópia da minha cidade".
// ---------------------------------------------------------------------------

export const COLLECTION_SANDBOXES = "debugSandboxes"
export const COLLECTION_SNAPSHOTS = "debugSnapshots"
export const COLLECTION_USERS = "debugUsers"
export const MAX_SANDBOXES_PER_USER = 5

export interface DebugHttpResult {
  status: number
  body: Record<string, unknown>
}

interface UserIndexDoc {
  uid: string
  sandboxIds: string[]
  recentCommandIds: string[]
  updatedAt: string
}

interface SnapshotDoc {
  meta: SnapshotMeta
  state: SandboxState
}

function sandboxRef(db: Firestore, uid: string, sandboxId: string) {
  return db.collection(COLLECTION_SANDBOXES).doc(`${uid}__${sandboxId}`)
}

function snapshotRef(db: Firestore, uid: string, sandboxId: string, snapshotId: string) {
  return db.collection(COLLECTION_SNAPSHOTS).doc(`${uid}__${sandboxId}__${snapshotId}`)
}

function userRef(db: Firestore, uid: string) {
  return db.collection(COLLECTION_USERS).doc(uid)
}

function fail(status: number, code: DebugErrorCode, message: string, extra: Record<string, unknown> = {}): DebugHttpResult {
  return { status, body: { ok: false, error: { code, message }, ...extra } }
}

function newSandboxId(): string {
  return `sb_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
}

function denied(access: DebugAccess): DebugHttpResult | null {
  if (!access.enabled) return fail(403, "DISABLED", "DebugTools desativado no servidor (DEBUGTOOLS_ENABLED).")
  if (!access.authorized) return fail(403, "FORBIDDEN", "Usuário fora de DEBUGTOOLS_ALLOWED_UIDS.")
  return null
}

function pushCapped<T>(list: T[], item: T, max: number): T[] {
  const next = [...list, item]
  return next.length > max ? next.slice(next.length - max) : next
}

function historyEntry(
  sb: SandboxDoc,
  envelope: DebugCommandEnvelope,
  def: CommandDef,
  realNow: number,
  simulatedAt: number,
  result: HistoryEntry["result"],
  outcome: CommandOutcome | null,
  errors: string[],
): HistoryEntry {
  const mod = MODULE_BY_ID.get(def.moduleId)
  return {
    id: `h_${realNow.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    at: new Date(realNow).toISOString(),
    simulatedAt,
    simulatedLabel: simulatedLabel(sb.city.clockStartedAt, simulatedAt),
    category: mod ? `${mod.category} · ${mod.name}` : def.moduleId,
    entity: outcome?.entity ?? null,
    parameter: outcome?.parameter ?? null,
    oldValue: outcome?.oldValue ?? null,
    newValue: outcome?.newValue ?? null,
    command: def.id,
    commandId: envelope.commandId,
    result,
    message: outcome?.message ?? errors[0] ?? "",
    errors,
    origin: envelope.origin,
    scope: `sandbox:${sb.id}`,
  }
}

// Prompt 17 — comandos automáticos e frequentes (lotes de chegadas do
// tráfego) não podem expulsar do histórico os comandos do proprietário: lotes
// consecutivos com o mesmo resultado viram UMA entrada, com contagens somadas.
const COALESCED_HISTORY_COMMANDS: ReadonlySet<string> = new Set(["traffic.completeTrips"])

function isTripCounts(value: unknown): value is TripCounts {
  if (!value || typeof value !== "object") return false
  const v = value as Record<string, unknown>
  return ["occupy", "work", "home", "rejected", "batches"].every((k) => typeof v[k] === "number")
}

function pushHistory(list: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const last = list[list.length - 1]
  if (last && COALESCED_HISTORY_COMMANDS.has(entry.command) && last.command === entry.command && last.result === entry.result) {
    if (entry.result === "OK" && isTripCounts(last.newValue) && isTripCounts(entry.newValue)) {
      const merged: TripCounts = {
        occupy: last.newValue.occupy + entry.newValue.occupy,
        work: last.newValue.work + entry.newValue.work,
        home: last.newValue.home + entry.newValue.home,
        rejected: last.newValue.rejected + entry.newValue.rejected,
        batches: last.newValue.batches + entry.newValue.batches,
      }
      // O aviso de limite do registro de replay nunca some na coalescência.
      const cut = entry.message.indexOf(REPLAY_TRUNCATION_PREFIX)
      const warning = cut >= 0 ? ` ${entry.message.slice(cut)}` : ""
      return [...list.slice(0, -1), { ...entry, newValue: merged, message: `${tripSummary(merged)}${warning}` }]
    }
    return [...list.slice(0, -1), entry]
  }
  return pushCapped(list, entry, MAX_HISTORY)
}

/** Firestore recusa `undefined`; o histórico guarda só valores JSON. */
function jsonSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function newSandboxDoc(input: {
  uid: string
  id: string
  name: string
  origin: SandboxOrigin
  state: SandboxState
  realNow: number
}): SandboxDoc {
  const nowIso = new Date(input.realNow).toISOString()
  const doc: SandboxDoc = {
    ...input.state,
    id: input.id,
    ownerUid: input.uid,
    name: input.name,
    kind: "EXPERIMENTAL",
    origin: input.origin,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 1,
    initialVirtualMs: input.state.sim.anchorVirtualMs,
    history: [],
    recentCommandIds: [],
    snapshots: [{ id: "initial", label: "Estado inicial", kind: "INITIAL", createdAt: nowIso, revision: 1, simulatedAt: input.state.sim.anchorVirtualMs }],
    undoStack: [],
    redoStack: [],
    snapshotSeq: 0,
    integrity: { ok: true, issues: [] },
  }
  doc.city.id = input.id
  doc.city.ownerId = "debug-sandbox"
  doc.city.name = input.name
  doc.integrity = integrityOf(doc)
  return doc
}

function freshState(city: SandboxState["city"], realNow: number, configs?: ScenarioConfigs, virtualNow?: number): SandboxState {
  const v = virtualNow ?? realNow
  return {
    city,
    sim: { paused: true, speed: 1, anchorRealMs: realNow, anchorVirtualMs: v },
    godMode: configs ? { ...configs.godMode, moneyBeforeUnlimited: configs.godMode.unlimitedMoney ? city.money : null } : defaultGodMode(),
    flowFreeze: configs ? { ...configs.flowFreeze } : defaultFlowFreeze(),
    happinessOverride: configs ? configs.happinessOverride : null,
    balanceOverrides: configs ? { ...configs.balanceOverrides } : {},
    commandLog: [],
    commandLogDropped: 0,
  }
}

// ---------------------------------------------------------------------------
// Replay (cenários B e perfis C)
// ---------------------------------------------------------------------------
interface ReplayReport {
  executed: number
  errors: { index: number; command: string; message: string }[]
}

async function replayCommands(sb: SandboxDoc, commands: CommandLogEntry[], endVirtualMs: number | null, ctx: { realNow: number; commit: string }): Promise<ReplayReport> {
  const report: ReplayReport = { executed: 0, errors: [] }
  const moveTo = (target: number) => {
    const current = virtualNowOf(sb, ctx.realNow)
    if (target > current) {
      sb.sim = { ...sb.sim, paused: true, anchorRealMs: ctx.realNow, anchorVirtualMs: target }
      syncClock(sb, ctx.realNow)
    }
  }
  for (const [index, entry] of commands.entries()) {
    if (NON_REPLAYABLE_COMMANDS.has(entry.command)) {
      report.errors.push({ index, command: entry.command, message: "Comando não reexecutável." })
      continue
    }
    moveTo(entry.simulatedAt)
    try {
      await applySandboxCommand(sb, entry.command, entry.args, { realNow: ctx.realNow, commit: ctx.commit })
      // Entrada de importação tem no máximo MAX_SCENARIO_COMMANDS (= limite do
      // registro), então o replay nunca transborda; se transbordar, conta.
      appendCommandLog(sb, { command: entry.command, args: entry.args, simulatedAt: entry.simulatedAt })
      report.executed++
    } catch (err) {
      report.errors.push({ index, command: entry.command, message: err instanceof Error ? err.message : String(err) })
    }
  }
  if (endVirtualMs !== null) moveTo(endVirtualMs)
  sb.sim = { ...sb.sim, paused: true }
  return report
}

function compareMetrics(expected: MetricMap, actual: MetricMap, tolerances: Partial<Record<MetricId, Tolerance>>) {
  return (Object.keys(expected) as MetricId[])
    .filter((k) => (METRIC_IDS as readonly string[]).includes(k))
    .map((metric) => {
      const exp = expected[metric] as number
      const act = actual[metric] ?? Number.NaN
      const tolerance = tolerances[metric]
      return { metric, expected: exp, actual: act, tolerance: tolerance ?? null, pass: withinTolerance(exp, act, tolerance) }
    })
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------
export async function getDebugStatus(user: DecodedIdToken): Promise<DebugHttpResult> {
  const access = resolveDebugAccess(user.uid)
  const base = {
    enabled: access.enabled,
    authorized: access.authorized,
    uid: user.uid,
    permissions: access.permissions,
    registryVersion: DEBUGTOOLS_REGISTRY_VERSION,
    schemaVersion: DEBUGTOOLS_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    commit: currentCommit(),
  }
  if (!access.authorized) return { status: 200, body: { ok: true, ...base, sandboxes: [] } }
  const db = adminDb()
  const index = (await userRef(db, user.uid).get()).data() as UserIndexDoc | undefined
  const sandboxes: { id: string; name: string; updatedAt: string; revision: number; origin: SandboxOrigin }[] = []
  for (const id of index?.sandboxIds ?? []) {
    const doc = (await sandboxRef(db, user.uid, id).get()).data() as SandboxDoc | undefined
    if (doc) sandboxes.push({ id: doc.id, name: doc.name, updatedAt: doc.updatedAt, revision: doc.revision, origin: doc.origin })
  }
  return { status: 200, body: { ok: true, ...base, sandboxes } }
}

export async function getSandbox(user: DecodedIdToken, sandboxId: string): Promise<DebugHttpResult> {
  const access = resolveDebugAccess(user.uid)
  const block = denied(access)
  if (block) return block
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(sandboxId)) return fail(400, "INVALID", "sandboxId inválido.")
  const doc = (await sandboxRef(adminDb(), user.uid, sandboxId).get()).data() as SandboxDoc | undefined
  if (!doc) return fail(404, "NOT_FOUND", "Cenário não encontrado.")
  return { status: 200, body: { ok: true, sandbox: buildSandboxView(doc, Date.now()) } }
}

// Prompt 14 — TODAS as inconsistências do cenário, calculadas sob demanda a
// partir do estado guardado e paginadas. Somente leitura (nada é gravado).
export const INTEGRITY_PAGE_DEFAULT = 200
export const INTEGRITY_PAGE_MAX = 500

export async function getSandboxIntegrity(user: DecodedIdToken, sandboxId: string, rawOffset: string | null, rawLimit: string | null): Promise<DebugHttpResult> {
  const access = resolveDebugAccess(user.uid)
  const block = denied(access)
  if (block) return block
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(sandboxId)) return fail(400, "INVALID", "sandboxId inválido.")
  const offset = rawOffset === null ? 0 : Number(rawOffset)
  const limit = rawLimit === null ? INTEGRITY_PAGE_DEFAULT : Number(rawLimit)
  if (!Number.isInteger(offset) || offset < 0) return fail(400, "INVALID", "offset inválido (inteiro ≥ 0).")
  if (!Number.isInteger(limit) || limit < 1 || limit > INTEGRITY_PAGE_MAX) return fail(400, "INVALID", `limit inválido (1–${INTEGRITY_PAGE_MAX}).`)
  const doc = (await sandboxRef(adminDb(), user.uid, sandboxId).get()).data() as SandboxDoc | undefined
  if (!doc) return fail(404, "NOT_FOUND", "Cenário não encontrado.")
  const all = allIntegrityIssuesOf(doc)
  const issues = all.slice(offset, offset + limit)
  const nextOffset = offset + issues.length < all.length ? offset + issues.length : null
  return { status: 200, body: { ok: true, sandboxId: doc.id, revision: doc.revision, total: all.length, offset, limit, nextOffset, issues } }
}

export async function exportScenario(user: DecodedIdToken, sandboxId: string): Promise<DebugHttpResult> {
  const access = resolveDebugAccess(user.uid)
  const block = denied(access)
  if (block) return block
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(sandboxId)) return fail(400, "INVALID", "sandboxId inválido.")
  const db = adminDb()
  const sb = (await sandboxRef(db, user.uid, sandboxId).get()).data() as SandboxDoc | undefined
  if (!sb) return fail(404, "NOT_FOUND", "Cenário não encontrado.")
  const initial = (await snapshotRef(db, user.uid, sandboxId, "initial").get()).data() as SnapshotDoc | undefined
  if (!initial) return fail(404, "NOT_FOUND", "Estado inicial do cenário não encontrado.")
  // Prompt 18 — nunca exporta um replay infiel: se operações saíram do
  // registro (limite MAX_COMMAND_LOG), estado inicial + comandos não
  // reproduzem mais o cenário.
  if ((sb.commandLogDropped ?? 0) > 0) return fail(409, "CONFLICT", replayTruncationMessage(sb.commandLogDropped ?? 0))
  const realNow = Date.now()
  const endVirtual = virtualNowOf(sb, realNow)
  const startVirtual = initial.state.sim.anchorVirtualMs
  const scenario: ScenarioFile = {
    format: FORMAT_SCENARIO,
    schemaVersion: DEBUGTOOLS_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    baseCommit: currentCommit(),
    registryVersion: DEBUGTOOLS_REGISTRY_VERSION,
    exportedAt: new Date(realNow).toISOString(),
    name: sb.name,
    description: `Cenário exportado do DebugTools (${sb.origin}).`,
    seed: initial.state.city.seed,
    initialState: { city: cityToPayload(initial.state.city), virtualNow: startVirtual },
    snapshotRef: `${sb.id}/initial`,
    configs: configsOf(initial.state),
    entities: { buildings: initial.state.city.buildings.length, citizens: initial.state.city.citizens.length, regions: (initial.state.city.regions ?? []).length },
    commands: sb.commandLog,
    events: sb.commandLog.filter((c) => c.command === "event.trigger"),
    simulatedTime: {
      startVirtualMs: startVirtual,
      endVirtualMs: endVirtual,
      startLabel: simulatedLabel(initial.state.city.clockStartedAt, startVirtual),
      endLabel: simulatedLabel(sb.city.clockStartedAt, endVirtual),
    },
    expectedFinalState: metricsOf(sb, realNow),
  }
  return { status: 200, body: { ok: true, scenario: jsonSafe(scenario) } }
}

// ---------------------------------------------------------------------------
// Execução de comandos
// ---------------------------------------------------------------------------
export async function executeDebugCommand(user: DecodedIdToken, raw: unknown): Promise<DebugHttpResult> {
  const access = resolveDebugAccess(user.uid)
  const block = denied(access)
  if (block) return block
  const parsed = validateEnvelope(raw)
  if (!parsed.ok) return fail(parsed.code === "LOCKED" ? 403 : 400, parsed.code, parsed.message)
  const { envelope, def } = parsed
  if (!access.permissions.includes(def.permission)) return fail(403, "FORBIDDEN", `Permissão necessária: ${def.permission}.`)
  if (!checkRateLimit(user.uid)) return fail(429, "RATE_LIMITED", "Muitos comandos em pouco tempo. Aguarde alguns segundos.")
  try {
    if (def.scope === "GLOBAL") return await executeGlobal(user.uid, envelope, def)
    return await executeOnSandbox(user.uid, envelope, def)
  } catch (err) {
    if (err instanceof DebugCommandError) {
      const status = err.code === "NOT_FOUND" ? 404 : err.code === "CONFLICT" ? 409 : err.code === "INVALID" ? 400 : err.code === "LOCKED" ? 403 : 200
      return fail(status, err.code, err.message)
    }
    console.log("[debugtools] erro:", err instanceof Error ? err.message : err)
    return fail(500, "SERVER", "Falha interna ao executar o comando.")
  }
}

async function executeGlobal(uid: string, envelope: DebugCommandEnvelope, def: CommandDef): Promise<DebugHttpResult> {
  const db = adminDb()
  const commit = currentCommit()
  return db.runTransaction(async (tx) => {
    const uRef = userRef(db, uid)
    const index = ((await tx.get(uRef)).data() as UserIndexDoc | undefined) ?? { uid, sandboxIds: [], recentCommandIds: [], updatedAt: "" }
    if (index.recentCommandIds.includes(envelope.commandId)) {
      return { status: 200, body: { ok: true, duplicate: true, message: "Comando já executado (commandId repetido); nada foi alterado." } }
    }
    if (index.sandboxIds.length >= MAX_SANDBOXES_PER_USER) throw new DebugCommandError("LIMIT", `Limite de ${MAX_SANDBOXES_PER_USER} cenários. Exclua um antes de criar outro.`)
    const realNow = Date.now()
    const id = newSandboxId()
    let sb: SandboxDoc
    let report: Record<string, unknown> = {}

    if (def.id === "sandbox.create") {
      const name = String(envelope.args.name)
      let city: SandboxState["city"]
      if (envelope.args.origin === "cloneOwnCity") {
        const own = await readOwnCityDocForClone(tx, uid)
        if (!own) throw new DebugCommandError("NOT_FOUND", "Você ainda não tem cidade para copiar.")
        city = own
      } else {
        const seed = typeof envelope.args.seed === "number" ? envelope.args.seed : Math.floor(Math.random() * 2_000_000_000) + 1
        city = buildNewCityDoc({ id, ownerId: "debug-sandbox", name, seed, economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY", now: realNow })
      }
      // O relógio virtual começa no instante real atual (a cópia mantém o horário da cidade original).
      const state = freshState(city, realNow)
      sb = newSandboxDoc({ uid, id, name, origin: envelope.args.origin === "cloneOwnCity" ? "cloneOwnCity" : "blank", state, realNow })
      // Cópia: reconcilia uma vez no instante atual (normaliza saves antigos).
      syncClock(sb, realNow)
      sb.integrity = integrityOf(sb)
    } else if (def.id === "scenario.import") {
      const validation = validateScenario(envelope.args.scenario, commit)
      if (!validation.ok || !validation.value) {
        return fail(400, "INVALID", "Cenário inválido.", { issues: validation.issues })
      }
      const scenario = validation.value
      const city = payloadToCity(scenario.initialState.city, id, new Date(realNow).toISOString())
      sb = newSandboxDoc({ uid, id, name: scenario.name, origin: "scenario", state: freshState(city, realNow, scenario.configs, scenario.initialState.virtualNow), realNow })
      const before = sb.integrity
      const initialState = structuredClone(sandboxStateOf(sb))
      tx.set(snapshotRef(db, uid, id, "initial"), jsonSafe({ meta: sb.snapshots[0], state: initialState }))
      let comparison: ReturnType<typeof compareMetrics> = []
      let replay: ReplayReport = { executed: 0, errors: [] }
      if (envelope.args.replay !== false) {
        replay = await replayCommands(sb, scenario.commands, scenario.simulatedTime && typeof scenario.simulatedTime.endVirtualMs === "number" ? scenario.simulatedTime.endVirtualMs : null, { realNow, commit })
        if (scenario.expectedFinalState) comparison = compareMetrics(scenario.expectedFinalState, metricsOf(sb, realNow), DEFAULT_TOLERANCES)
      }
      sb.integrity = integrityOf(sb)
      report = { replay, comparison, warnings: validation.issues.filter((i) => i.level === "warning"), integrityBefore: before }
      return persistNewSandbox(tx, db, uid, index, sb, envelope, def, realNow, report, false)
    } else {
      // regression.run
      const validation = validateRegressionProfile(envelope.args.profile, commit)
      if (!validation.ok || !validation.value) return fail(400, "INVALID", "Perfil de regressão inválido.", { issues: validation.issues })
      const profile = validation.value
      const scenario = profile.initialScenario
      const city = payloadToCity(scenario.initialState.city, id, new Date(realNow).toISOString())
      sb = newSandboxDoc({ uid, id, name: `Regressão ${profile.testId}`.slice(0, 40), origin: "regression", state: freshState(city, realNow, profile.configs, scenario.initialState.virtualNow), realNow })
      tx.set(snapshotRef(db, uid, id, "initial"), jsonSafe({ meta: sb.snapshots[0], state: structuredClone(sandboxStateOf(sb)) }))
      const lastCommand = profile.commands.length ? profile.commands[profile.commands.length - 1].simulatedAt : scenario.initialState.virtualNow
      const end = Math.max(lastCommand, scenario.simulatedTime.endVirtualMs)
      const replay = await replayCommands(sb, profile.commands, end, { realNow, commit })
      const tolerances = { ...DEFAULT_TOLERANCES, ...profile.tolerances }
      const results = compareMetrics(profile.expectedResults, metricsOf(sb, realNow), tolerances)
      const subject = { money: sb.city.money, buildings: sb.city.buildings, citizens: sb.city.citizens }
      const invariants = profile.invariants.map((invId: InvariantId) => {
        const issues = checkInvariant(invId, subject)
        return { id: invId, pass: issues.length === 0, issues: issues.slice(0, 5), total: issues.length }
      })
      sb.integrity = integrityOf(sb)
      const passed = replay.errors.length === 0 && results.every((r) => r.pass) && invariants.every((i) => i.pass)
      report = { testId: profile.testId, passed, replay, results, invariants, warnings: validation.issues.filter((i) => i.level === "warning") }
      return persistNewSandbox(tx, db, uid, index, sb, envelope, def, realNow, report, false)
    }
    return persistNewSandbox(tx, db, uid, index, sb, envelope, def, realNow, report, true)
  })
}

function persistNewSandbox(
  tx: Transaction,
  db: Firestore,
  uid: string,
  index: UserIndexDoc,
  sb: SandboxDoc,
  envelope: DebugCommandEnvelope,
  def: CommandDef,
  realNow: number,
  report: Record<string, unknown>,
  writeInitial: boolean,
): DebugHttpResult {
  const message = def.id === "sandbox.create" ? `Cenário "${sb.name}" criado (${sb.origin}).` : def.id === "scenario.import" ? `Cenário "${sb.name}" importado.` : `Perfil executado em "${sb.name}".`
  sb.history = [historyEntry(sb, envelope, def, realNow, virtualNowOf(sb, realNow), "OK", { message }, [])]
  if (sandboxSizeBytes(sb) > MAX_SANDBOX_BYTES) throw new DebugCommandError("LIMIT", "Cenário excede o limite de tamanho do documento (≈900 KB).")
  if (writeInitial) tx.set(snapshotRef(db, uid, sb.id, "initial"), jsonSafe({ meta: sb.snapshots[0], state: structuredClone(sandboxStateOf(sb)) }))
  tx.set(sandboxRef(db, uid, sb.id), jsonSafe(sb))
  tx.set(userRef(db, uid), {
    uid,
    sandboxIds: [...index.sandboxIds, sb.id],
    recentCommandIds: pushCapped(index.recentCommandIds, envelope.commandId, MAX_RECENT_COMMAND_IDS),
    updatedAt: new Date(realNow).toISOString(),
  })
  return { status: 201, body: { ok: true, message, report: jsonSafe(report), sandbox: jsonSafe(buildSandboxView(sb, realNow)) } }
}

function restoreState(next: SandboxDoc, state: SandboxState, realNow: number) {
  const restored = structuredClone(state)
  next.city = restored.city
  next.godMode = restored.godMode
  next.flowFreeze = restored.flowFreeze
  next.happinessOverride = restored.happinessOverride
  next.balanceOverrides = restored.balanceOverrides
  next.commandLog = restored.commandLog
  next.commandLogDropped = restored.commandLogDropped ?? 0
  // Restaurar = voltar à versão salva com o relógio PAUSADO naquele instante.
  next.sim = { ...restored.sim, paused: true, anchorRealMs: realNow, anchorVirtualMs: restored.sim.anchorVirtualMs }
}

async function executeOnSandbox(uid: string, envelope: DebugCommandEnvelope, def: CommandDef): Promise<DebugHttpResult> {
  const db = adminDb()
  const commit = currentCommit()
  const sandboxId = envelope.sandboxId as string
  return db.runTransaction(async (tx) => {
    const ref = sandboxRef(db, uid, sandboxId)
    const sb = (await tx.get(ref)).data() as SandboxDoc | undefined
    if (!sb || sb.ownerUid !== uid) throw new DebugCommandError("NOT_FOUND", "Cenário não encontrado.")
    const realNow = Date.now()
    if (sb.recentCommandIds.includes(envelope.commandId)) {
      return { status: 200, body: { ok: true, duplicate: true, message: "Comando já executado (commandId repetido); nada foi alterado.", sandbox: jsonSafe(buildSandboxView(sb, realNow)) } }
    }
    if (envelope.expectedRevision !== undefined && envelope.expectedRevision !== sb.revision) {
      throw new DebugCommandError("CONFLICT", `O cenário mudou (revisão ${sb.revision}, esperada ${envelope.expectedRevision}). Recarregue antes de repetir.`)
    }

    // Prompt 17: a pausa controla TODOS os sistemas dependentes do tempo —
    // chegadas automáticas do tráfego não são registradas com o relógio
    // pausado (nada é gravado; o jogo reenvia depois da retomada).
    if (def.id === "traffic.completeTrips" && sb.sim.paused) {
      throw new DebugCommandError("REJECTED", "Cenário pausado: chegadas automáticas só são registradas com o relógio em execução.")
    }

    // ---- leituras adicionais (antes de qualquer escrita) ----
    let snapshotToRead: string | null = null
    if (def.id === "snapshot.restore") snapshotToRead = String(envelope.args.snapshotId)
    if (def.id === "history.undo") snapshotToRead = sb.undoStack[sb.undoStack.length - 1] ?? null
    if (def.id === "history.redo") snapshotToRead = sb.redoStack[sb.redoStack.length - 1] ?? null
    let snapshot: SnapshotDoc | undefined
    if (snapshotToRead) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(snapshotToRead)) throw new DebugCommandError("INVALID", "snapshotId inválido.")
      snapshot = (await tx.get(snapshotRef(db, uid, sandboxId, snapshotToRead))).data() as SnapshotDoc | undefined
    }
    let index: UserIndexDoc | undefined
    if (def.id === "sandbox.delete") index = (await tx.get(userRef(db, uid))).data() as UserIndexDoc | undefined

    const simulatedAt = virtualNowOf(sb, realNow)
    const next = structuredClone(sb)
    // Contagem REAL recalculada do estado (nunca a lista armazenada, que é
    // limitada a INTEGRITY_STORED_LIMIT itens) — prompt 14.
    const integrityBefore = integrityCountOf(sb)
    const writes: { ref: DocumentReference; data: unknown }[] = []
    const deletes: DocumentReference[] = []
    let outcome: CommandOutcome

    try {
      if (def.undoable) {
        const slot = `u${next.snapshotSeq % MAX_UNDO}`
        next.snapshotSeq += 1
        const pre = structuredClone(sandboxStateOf(sb))
        pre.sim = { ...pre.sim, paused: true, anchorRealMs: realNow, anchorVirtualMs: simulatedAt }
        writes.push({ ref: snapshotRef(db, uid, sandboxId, slot), data: { meta: { id: slot, label: `Antes de ${def.id}`, kind: "UNDO", createdAt: new Date(realNow).toISOString(), revision: sb.revision, simulatedAt }, state: pre } })
        next.undoStack = pushCapped(next.undoStack.filter((s) => s !== slot), slot, MAX_UNDO)
        next.redoStack = []
      }

      switch (def.id) {
        case "sandbox.delete": {
          deletes.push(ref)
          const ids = new Set(["initial", ...sb.snapshots.map((s) => s.id), ...sb.undoStack, ...sb.redoStack])
          for (const id of ids) deletes.push(snapshotRef(db, uid, sandboxId, id))
          const idx = index ?? { uid, sandboxIds: [], recentCommandIds: [], updatedAt: "" }
          tx.set(userRef(db, uid), { ...idx, sandboxIds: idx.sandboxIds.filter((s) => s !== sandboxId), updatedAt: new Date(realNow).toISOString() })
          for (const d of deletes) tx.delete(d)
          return { status: 200, body: { ok: true, deleted: sandboxId, message: `Cenário "${sb.name}" excluído (cidades reais intactas).` } }
        }
        case "snapshot.create": {
          const manual = next.snapshots.filter((s) => s.kind === "MANUAL")
          if (manual.length >= MAX_MANUAL_SNAPSHOTS) throw new DebugCommandError("LIMIT", `Limite de ${MAX_MANUAL_SNAPSHOTS} snapshots manuais.`)
          syncClock(next, realNow)
          const id = `m${next.snapshotSeq}`
          next.snapshotSeq += 1
          const meta: SnapshotMeta = { id, label: String(envelope.args.label), kind: "MANUAL", createdAt: new Date(realNow).toISOString(), revision: next.revision + 1, simulatedAt: virtualNowOf(next, realNow) }
          writes.push({ ref: snapshotRef(db, uid, sandboxId, id), data: { meta, state: structuredClone(sandboxStateOf(next)) } })
          next.snapshots = [...next.snapshots, meta]
          outcome = { message: `Snapshot "${meta.label}" salvo (${simulatedLabel(next.city.clockStartedAt, meta.simulatedAt)}).`, entity: id }
          break
        }
        case "snapshot.delete": {
          const id = String(envelope.args.snapshotId)
          const meta = next.snapshots.find((s) => s.id === id)
          if (!meta) throw new DebugCommandError("NOT_FOUND", "Snapshot não encontrado.")
          if (meta.kind === "INITIAL") throw new DebugCommandError("REJECTED", "O estado inicial não pode ser excluído (é a base da exportação).")
          next.snapshots = next.snapshots.filter((s) => s.id !== id)
          deletes.push(snapshotRef(db, uid, sandboxId, id))
          outcome = { message: `Snapshot "${meta.label}" excluído.`, entity: id }
          break
        }
        case "snapshot.restore": {
          const meta = sb.snapshots.find((s) => s.id === envelope.args.snapshotId)
          if (!meta || !snapshot) throw new DebugCommandError("NOT_FOUND", "Snapshot não encontrado.")
          restoreState(next, snapshot.state, realNow)
          outcome = { message: `Restaurado "${meta.label}" (${simulatedLabel(next.city.clockStartedAt, next.sim.anchorVirtualMs)}); relógio pausado.`, entity: meta.id, parameter: "virtualNow", oldValue: simulatedAt, newValue: next.sim.anchorVirtualMs }
          break
        }
        case "history.undo":
        case "history.redo": {
          if (!snapshot || !snapshotToRead) throw new DebugCommandError("REJECTED", def.id === "history.undo" ? "Nada para desfazer." : "Nada para refazer.")
          const slot = def.id === "history.undo" ? `r${next.snapshotSeq % MAX_UNDO}` : `u${next.snapshotSeq % MAX_UNDO}`
          next.snapshotSeq += 1
          const current = structuredClone(sandboxStateOf(sb))
          current.sim = { ...current.sim, paused: true, anchorRealMs: realNow, anchorVirtualMs: simulatedAt }
          writes.push({ ref: snapshotRef(db, uid, sandboxId, slot), data: { meta: { id: slot, label: `Estado antes de ${def.id}`, kind: def.id === "history.undo" ? "REDO" : "UNDO", createdAt: new Date(realNow).toISOString(), revision: sb.revision, simulatedAt }, state: current } })
          if (def.id === "history.undo") {
            next.undoStack = next.undoStack.slice(0, -1)
            next.redoStack = pushCapped(next.redoStack.filter((s) => s !== slot), slot, MAX_UNDO)
          } else {
            next.redoStack = next.redoStack.slice(0, -1)
            next.undoStack = pushCapped(next.undoStack.filter((s) => s !== slot), slot, MAX_UNDO)
          }
          restoreState(next, snapshot.state, realNow)
          outcome = { message: `${def.id === "history.undo" ? "Desfeito" : "Refeito"}: ${snapshot.meta.label}; relógio pausado.`, parameter: "virtualNow", oldValue: simulatedAt, newValue: next.sim.anchorVirtualMs }
          break
        }
        default:
          outcome = await applySandboxCommand(next, def.id, envelope.args, { realNow, commit })
      }

      const integrity = integrityOf(next)
      const integrityAfter = integrityCountOf(next)
      if (integrityAfter > integrityBefore) {
        throw new DebugCommandError("REJECTED", `Comando recusado: violaria a integridade (${integrityBefore} → ${integrityAfter} inconsistência(s); ${integrity.issues[0]?.message ?? "invariante"}).`)
      }
      next.integrity = integrity
      if (def.mutates && !NON_REPLAYABLE_COMMANDS.has(def.id) && def.scope === "SANDBOX") {
        const truncation = appendCommandLog(next, { command: def.id, args: envelope.args, simulatedAt })
        if (truncation) outcome = { ...outcome, message: `${outcome.message} ${truncation}` }
      }
      next.revision = sb.revision + 1
      next.updatedAt = new Date(realNow).toISOString()
      next.recentCommandIds = pushCapped(next.recentCommandIds, envelope.commandId, MAX_RECENT_COMMAND_IDS)
      next.history = pushHistory(next.history, historyEntry(next, envelope, def, realNow, simulatedAt, "OK", outcome, []))
      if (sandboxSizeBytes(next) > MAX_SANDBOX_BYTES) throw new DebugCommandError("LIMIT", "O cenário excederia o limite do documento (≈900 KB). Reduza a população ou o histórico.")
      tx.set(ref, jsonSafe(next))
      for (const w of writes) tx.set(w.ref, jsonSafe(w.data as Record<string, unknown>))
      for (const d of deletes) tx.delete(d)
      return { status: 200, body: { ok: true, message: outcome.message, sandbox: jsonSafe(buildSandboxView(next, realNow)) } }
    } catch (err) {
      if (!(err instanceof DebugCommandError) || (err.code !== "REJECTED" && err.code !== "LIMIT")) throw err
      // Recusa de regra: o estado NÃO muda; o histórico e o commandId ficam
      // registrados (repetir o mesmo commandId devolve "duplicado").
      const logged = structuredClone(sb)
      logged.recentCommandIds = pushCapped(logged.recentCommandIds, envelope.commandId, MAX_RECENT_COMMAND_IDS)
      logged.history = pushHistory(logged.history, historyEntry(logged, envelope, def, realNow, simulatedAt, "REJECTED", null, [err.message]))
      tx.set(ref, jsonSafe(logged))
      return { status: 200, body: { ok: false, error: { code: err.code, message: err.message }, sandbox: jsonSafe(buildSandboxView(logged, realNow)) } }
    }
  })
}

export type { SandboxView }
