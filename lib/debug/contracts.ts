import { BUILDINGS } from "@/lib/game/buildings"
import { GRID_SIZE } from "@/lib/game/constants"
import { COMMAND_BY_ID } from "./registry/commands"
import { MODULE_BY_ID } from "./registry/modules"
import { PARAMETER_BY_ID, SANDBOX_MAX_CITIZENS, validateParameterValue } from "./registry/parameters"
import { INVARIANT_IDS, type InvariantId } from "./invariants"
import { validateArgs } from "./validation"
import { currentRegistryProfile, registryProfile, registryVersionIndex, type RegistryProfile } from "./compatibility"
import { DEBUGTOOLS_REGISTRY_VERSION, DEBUGTOOLS_SCHEMA_VERSION, GAME_VERSION } from "./version"
import type { CommandLogEntry } from "./types"

// ---------------------------------------------------------------------------
// Contratos JSON do DebugTools (Sprint 02.1) — docs/DEBUGTOOLS_CONTRATOS.md.
//
//  A. Patch de configuração   (format "polycity.debugtools.configPatch")
//  B. Cenário de simulação     (format "polycity.debugtools.scenario")
//  C. Perfil de regressão      (format "polycity.debugtools.regressionProfile")
//
// A importação valida esquema, versão, commit, registro, ids, tipos, unidades,
// faixas, dependências, permissões, valores anteriores e entidades, e devolve
// uma PRÉVIA (erros bloqueiam; avisos exigem confirmação). Nada é executado a
// partir do JSON: comandos só passam pela mesma allowlist da rota.
// ---------------------------------------------------------------------------

export const FORMAT_CONFIG_PATCH = "polycity.debugtools.configPatch"
export const FORMAT_SCENARIO = "polycity.debugtools.scenario"
export const FORMAT_REGRESSION = "polycity.debugtools.regressionProfile"

export interface ContractIssue {
  level: "error" | "warning"
  path: string
  message: string
}

export interface ContractHeader {
  format: string
  schemaVersion: number
  gameVersion: string
  baseCommit: string
  registryVersion: string
  exportedAt: string
}

// ----------------------------- A. Patch -----------------------------
export interface ConfigPatchChange {
  parameterId: string
  sourceFile: string
  sourceSymbol: string
  previousValue: number
  newValue: number
  unit: string
  reason: string
  authority: string
  requiresRestart: boolean
}

export interface ConfigPatchFile extends ContractHeader {
  format: typeof FORMAT_CONFIG_PATCH
  profileName: string
  description: string
  changes: ConfigPatchChange[]
}

// ---------------------------- B. Cenário ----------------------------
/** Estado de cidade exportável: sem dono, sem uid, sem e-mail, sem credenciais. */
export interface ScenarioCityPayload {
  name: string
  seed: number
  money: number
  lastTickAt: number
  clockStartedAt: number
  timeStage: number
  policy: Record<string, unknown>
  regions: unknown[]
  buildings: unknown[]
  citizens: unknown[]
  terrainOverrides: Record<string, string>
}

export interface ScenarioConfigs {
  balanceOverrides: Record<string, number>
  godMode: { freeConstruction: boolean; unlimitedMoney: boolean; freezeWear: boolean; freezeCitizens: boolean }
  flowFreeze: { freezeRevenue: boolean; freezeExpenses: boolean }
  happinessOverride: number | null
}

export const METRIC_IDS = ["money", "population", "citizens", "buildings", "happiness", "energy", "water", "day", "totalMinutes", "budgetNet", "employed"] as const
export type MetricId = (typeof METRIC_IDS)[number]
export type MetricMap = Partial<Record<MetricId, number>>

export interface ScenarioFile extends ContractHeader {
  format: typeof FORMAT_SCENARIO
  name: string
  description: string
  seed: number
  initialState: { city: ScenarioCityPayload; virtualNow: number }
  snapshotRef: string | null
  configs: ScenarioConfigs
  entities: { buildings: number; citizens: number; regions: number }
  commands: CommandLogEntry[]
  events: CommandLogEntry[]
  simulatedTime: { startVirtualMs: number; endVirtualMs: number; startLabel: string; endLabel: string }
  expectedFinalState: MetricMap | null
}

// --------------------------- C. Regressão ---------------------------
export interface Tolerance {
  mode: "absolute" | "relative"
  value: number
}

export interface RegressionProfileFile extends ContractHeader {
  format: typeof FORMAT_REGRESSION
  testId: string
  commit: string
  description: string
  initialScenario: ScenarioFile
  configs: ScenarioConfigs
  commands: CommandLogEntry[]
  events: CommandLogEntry[]
  expectedResults: MetricMap
  invariants: InvariantId[]
  metrics: { server: MetricMap; render: Record<string, number | null> | null }
  tolerances: Partial<Record<MetricId, Tolerance>>
  environment: { runtime: string; viewport: string | null; gameVersion: string; registryVersion: string }
}

// ---------------------------------------------------------------------------
// Comandos que podem ser reexecutados (replay). Snapshots, desfazer/refazer e
// exclusão referem ids que não existem no cenário importado; pausa/velocidade
// estão representados pelo `simulatedAt` de cada entrada.
// ---------------------------------------------------------------------------
export const NON_REPLAYABLE_COMMANDS: ReadonlySet<string> = new Set([
  "sandbox.create", "sandbox.delete", "sandbox.recalculate", "time.pause", "time.resume", "time.setSpeed",
  "snapshot.create", "snapshot.restore", "snapshot.delete", "history.undo", "history.redo",
  "scenario.import", "regression.run",
])

export const MAX_SCENARIO_COMMANDS = 500

// Chaves que JAMAIS podem aparecer num arquivo exportado/importado.
const FORBIDDEN_KEYS = /^(ownerid|owneruid|uid|email|token|idtoken|authorization|password|privatekey|private_key|apikey|api_key|secret|credential|credentials|refreshtoken|serviceaccount)$/i

/** Procura chaves proibidas (credenciais/identidade) em qualquer profundidade. */
export function findForbiddenKeys(value: unknown, path = "$", out: string[] = []): string[] {
  if (out.length >= 20) return out
  if (Array.isArray(value)) {
    value.forEach((item, i) => findForbiddenKeys(item, `${path}[${i}]`, out))
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.test(key)) out.push(`${path}.${key}`)
      findForbiddenKeys(child, `${path}.${key}`, out)
    }
  }
  return out
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
}

/**
 * Cabeçalho comum. Devolve o PERFIL da versão do registro do arquivo (tabela
 * de compatibilidade em lib/debug/compatibility.ts) ou null se a versão é
 * desconhecida/sem suporte (erro bloqueante: o arquivo é recusado).
 */
function checkHeader(raw: Record<string, unknown>, format: string, issues: ContractIssue[], currentCommit: string): RegistryProfile | null {
  if (raw.format !== format) issues.push({ level: "error", path: "format", message: `Formato esperado: ${format}.` })
  if (raw.schemaVersion !== DEBUGTOOLS_SCHEMA_VERSION) issues.push({ level: "error", path: "schemaVersion", message: `Versão de esquema não suportada (esperado ${DEBUGTOOLS_SCHEMA_VERSION}).` })
  const lookup = registryProfile(raw.registryVersion)
  const profile = lookup.ok ? lookup.profile : null
  if (!lookup.ok) issues.push({ level: "error", path: "registryVersion", message: lookup.message })
  else if (lookup.profile.version !== DEBUGTOOLS_REGISTRY_VERSION) {
    issues.push({ level: "warning", path: "registryVersion", message: `Arquivo do registro ${lookup.profile.version} (compatível; atual ${DEBUGTOOLS_REGISTRY_VERSION}): comandos, parâmetros e argumentos validados pelas regras de ${lookup.profile.version}.` })
  }
  if (typeof raw.gameVersion !== "string") issues.push({ level: "error", path: "gameVersion", message: "gameVersion ausente." })
  else if (raw.gameVersion !== GAME_VERSION) issues.push({ level: "warning", path: "gameVersion", message: `Exportado na versão ${raw.gameVersion}; atual ${GAME_VERSION}.` })
  if (typeof raw.baseCommit !== "string" || !raw.baseCommit) issues.push({ level: "error", path: "baseCommit", message: "baseCommit ausente." })
  else if (raw.baseCommit !== currentCommit) issues.push({ level: "warning", path: "baseCommit", message: `Exportado no commit ${raw.baseCommit.slice(0, 12)}; servidor em ${currentCommit.slice(0, 12)}.` })
  if (typeof raw.exportedAt !== "string" || Number.isNaN(Date.parse(raw.exportedAt))) issues.push({ level: "error", path: "exportedAt", message: "exportedAt inválido." })
  for (const p of findForbiddenKeys(raw)) issues.push({ level: "error", path: p, message: "Campo de identidade/credencial não é permitido." })
  return profile
}

export interface Validation<T> {
  ok: boolean
  value: T | null
  issues: ContractIssue[]
}

function finish<T>(value: T, issues: ContractIssue[]): Validation<T> {
  const ok = !issues.some((i) => i.level === "error")
  return { ok, value: ok ? value : null, issues }
}

// ----------------------------- A -----------------------------
export function validateConfigPatch(raw: unknown, currentCommit: string): Validation<ConfigPatchFile> {
  const issues: ContractIssue[] = []
  if (!isObj(raw)) return { ok: false, value: null, issues: [{ level: "error", path: "$", message: "Objeto JSON esperado." }] }
  // Versão recusada → o arquivo já é inválido; o restante é avaliado pelas
  // regras atuais só para a prévia completa de erros.
  const profile = checkHeader(raw, FORMAT_CONFIG_PATCH, issues, currentCommit) ?? currentRegistryProfile()
  if (typeof raw.profileName !== "string" || !raw.profileName.trim() || raw.profileName.length > 80) issues.push({ level: "error", path: "profileName", message: "profileName obrigatório (até 80)." })
  if (typeof raw.description !== "string" || raw.description.length > 2000) issues.push({ level: "error", path: "description", message: "description obrigatório (até 2000)." })
  if (!Array.isArray(raw.changes) || raw.changes.length === 0 || raw.changes.length > 100) {
    issues.push({ level: "error", path: "changes", message: "changes deve ter de 1 a 100 itens." })
    return finish(raw as unknown as ConfigPatchFile, issues)
  }
  const seen = new Set<string>()
  raw.changes.forEach((change, i) => {
    const path = `changes[${i}]`
    if (!isObj(change)) { issues.push({ level: "error", path, message: "Objeto esperado." }); return }
    const id = change.parameterId
    const def = typeof id === "string" ? PARAMETER_BY_ID.get(id) : undefined
    if (!def) { issues.push({ level: "error", path: `${path}.parameterId`, message: `Parâmetro desconhecido: ${String(id)}.` }); return }
    if (!profile.parameters.has(def.id)) { issues.push({ level: "error", path: `${path}.parameterId`, message: `Parâmetro ${def.id} não existe no registro ${profile.version}.` }); return }
    if (seen.has(def.id)) issues.push({ level: "error", path, message: `Parâmetro repetido: ${def.id}.` })
    seen.add(def.id)
    if (def.kind === "ENGINE_LIMIT") issues.push({ level: "error", path, message: `${def.name} é limite do motor (somente leitura).` })
    if (change.sourceFile !== def.sourceFile || change.sourceSymbol !== def.sourceSymbol) issues.push({ level: "error", path, message: `Origem diverge do registro (${def.sourceFile} · ${def.sourceSymbol}).` })
    if (change.unit !== def.unit) issues.push({ level: "error", path: `${path}.unit`, message: `Unidade esperada: ${def.unit}.` })
    if (change.requiresRestart !== def.requiresRestart) issues.push({ level: "error", path: `${path}.requiresRestart`, message: `requiresRestart deve ser ${def.requiresRestart}.` })
    const nv = validateParameterValue(def.id, change.newValue)
    if (!nv.ok) issues.push({ level: "error", path: `${path}.newValue`, message: nv.message })
    if (typeof change.previousValue !== "number" || !Number.isFinite(change.previousValue)) issues.push({ level: "error", path: `${path}.previousValue`, message: "previousValue numérico obrigatório." })
    else {
      if (change.previousValue !== def.defaultValue) issues.push({ level: "warning", path: `${path}.previousValue`, message: `Valor anterior ${change.previousValue} ≠ original atual ${String(def.defaultValue)} (base diferente).` })
      if (change.previousValue === change.newValue) issues.push({ level: "error", path, message: "Diff não efetivo (newValue = previousValue)." })
    }
    if (typeof change.reason !== "string" || change.reason.length > 500) issues.push({ level: "error", path: `${path}.reason`, message: "reason obrigatório (até 500)." })
    if (typeof change.authority !== "string" || change.authority.length > 120) issues.push({ level: "error", path: `${path}.authority`, message: "authority obrigatório (até 120)." })
    if (def.requiresRestart) issues.push({ level: "warning", path, message: `${def.name}: exige alteração de código e reinício; não é aplicado em cenário.` })
  })
  return finish(raw as unknown as ConfigPatchFile, issues)
}

// ----------------------------- B -----------------------------
function validateCommandLog(list: unknown, path: string, issues: ContractIssue[], profile: RegistryProfile): CommandLogEntry[] {
  if (!Array.isArray(list)) { issues.push({ level: "error", path, message: "Lista esperada." }); return [] }
  if (list.length > MAX_SCENARIO_COMMANDS) issues.push({ level: "error", path, message: `Máximo de ${MAX_SCENARIO_COMMANDS} comandos.` })
  const out: CommandLogEntry[] = []
  let last = -Infinity
  list.slice(0, MAX_SCENARIO_COMMANDS).forEach((entry, i) => {
    const p = `${path}[${i}]`
    if (!isObj(entry)) { issues.push({ level: "error", path: p, message: "Objeto esperado." }); return }
    const def = typeof entry.command === "string" ? COMMAND_BY_ID.get(entry.command) : undefined
    if (!def) { issues.push({ level: "error", path: `${p}.command`, message: `Comando fora da allowlist: ${String(entry.command)}.` }); return }
    if (!profile.commands.has(def.id)) { issues.push({ level: "error", path: `${p}.command`, message: `Comando ${def.id} não existe no registro ${profile.version} (o arquivo não pode tê-lo gerado).` }); return }
    if (def.executor !== "server" || def.scope !== "SANDBOX" || NON_REPLAYABLE_COMMANDS.has(def.id)) { issues.push({ level: "error", path: `${p}.command`, message: `Comando não reexecutável: ${def.id}.` }); return }
    const mod = MODULE_BY_ID.get(def.moduleId)
    if (!mod || mod.status === "LOCKED") { issues.push({ level: "error", path: p, message: `Módulo bloqueado: ${def.moduleId}.` }); return }
    const args = validateArgs(def, entry.args)
    if (!args.ok) { issues.push({ level: "error", path: `${p}.args`, message: args.message }); return }
    if (typeof entry.simulatedAt !== "number" || !Number.isFinite(entry.simulatedAt)) { issues.push({ level: "error", path: `${p}.simulatedAt`, message: "simulatedAt numérico obrigatório." }); return }
    if (entry.simulatedAt < last) issues.push({ level: "error", path: `${p}.simulatedAt`, message: "simulatedAt não pode retroceder." })
    last = entry.simulatedAt
    out.push({ command: def.id, args: args.args, simulatedAt: entry.simulatedAt })
  })
  return out
}

function validateCityPayload(raw: unknown, path: string, issues: ContractIssue[]) {
  if (!isObj(raw)) { issues.push({ level: "error", path, message: "Estado da cidade ausente." }); return }
  const num = (k: string) => {
    const v = raw[k]
    if (typeof v !== "number" || !Number.isFinite(v)) issues.push({ level: "error", path: `${path}.${k}`, message: `${k} numérico obrigatório.` })
  }
  ;["seed", "money", "lastTickAt", "clockStartedAt", "timeStage"].forEach(num)
  if (typeof raw.name !== "string" || !raw.name.trim() || raw.name.length > 40) issues.push({ level: "error", path: `${path}.name`, message: "name obrigatório (até 40)." })
  if (!isObj(raw.policy)) issues.push({ level: "error", path: `${path}.policy`, message: "policy obrigatório." })
  if (!isObj(raw.terrainOverrides)) issues.push({ level: "error", path: `${path}.terrainOverrides`, message: "terrainOverrides obrigatório." })
  else for (const [k, v] of Object.entries(raw.terrainOverrides)) {
    if (!/^\d{1,3}:\d{1,3}$/.test(k) || !["GRASS", "WATER", "ROCK", "FOREST", "SAND"].includes(String(v))) { issues.push({ level: "error", path: `${path}.terrainOverrides`, message: `Entrada inválida: ${k}.` }); break }
  }
  if (!Array.isArray(raw.regions) || raw.regions.length > 200) issues.push({ level: "error", path: `${path}.regions`, message: "regions: lista de até 200." })
  if (!Array.isArray(raw.buildings) || raw.buildings.length > GRID_SIZE * GRID_SIZE * 2) issues.push({ level: "error", path: `${path}.buildings`, message: "buildings: lista inválida." })
  else raw.buildings.some((b, i) => {
    const bad = !isObj(b) || typeof b.id !== "string" || !BUILDINGS[b.type as keyof typeof BUILDINGS] || !Number.isInteger(b.x) || !Number.isInteger(b.z) || (b.x as number) < 0 || (b.z as number) < 0 || (b.x as number) >= GRID_SIZE || (b.z as number) >= GRID_SIZE
    if (bad) issues.push({ level: "error", path: `${path}.buildings[${i}]`, message: "Construção inválida (id, tipo ou coordenadas)." })
    return bad
  })
  if (!Array.isArray(raw.citizens) || raw.citizens.length > SANDBOX_MAX_CITIZENS) issues.push({ level: "error", path: `${path}.citizens`, message: `citizens: lista de até ${SANDBOX_MAX_CITIZENS}.` })
  else raw.citizens.some((c, i) => {
    const bad = !isObj(c) || typeof c.id !== "string" || typeof c.homeBuildingId !== "string" || typeof c.age !== "number" || !["LOW", "MIDDLE", "HIGH"].includes(String(c.citizenClass))
    if (bad) issues.push({ level: "error", path: `${path}.citizens[${i}]`, message: "Cidadão inválido." })
    return bad
  })
}

function validateConfigs(raw: unknown, path: string, issues: ContractIssue[], profile: RegistryProfile) {
  if (!isObj(raw)) { issues.push({ level: "error", path, message: "configs obrigatório." }); return }
  if (!isObj(raw.balanceOverrides)) issues.push({ level: "error", path: `${path}.balanceOverrides`, message: "Objeto esperado." })
  else for (const [id, value] of Object.entries(raw.balanceOverrides)) {
    const def = PARAMETER_BY_ID.get(id)
    if (!def || !def.sandboxOverridable) issues.push({ level: "error", path: `${path}.balanceOverrides.${id}`, message: "Parâmetro não substituível em cenário." })
    else if (!profile.parameters.has(id)) issues.push({ level: "error", path: `${path}.balanceOverrides.${id}`, message: `Parâmetro ${id} não existe no registro ${profile.version}.` })
    else { const v = validateParameterValue(id, value); if (!v.ok) issues.push({ level: "error", path: `${path}.balanceOverrides.${id}`, message: v.message }) }
  }
  const bools = (obj: unknown, keys: string[], p: string) => {
    if (!isObj(obj)) { issues.push({ level: "error", path: p, message: "Objeto esperado." }); return }
    for (const k of keys) if (typeof obj[k] !== "boolean") issues.push({ level: "error", path: `${p}.${k}`, message: "Booleano esperado." })
  }
  bools(raw.godMode, ["freeConstruction", "unlimitedMoney", "freezeWear", "freezeCitizens"], `${path}.godMode`)
  bools(raw.flowFreeze, ["freezeRevenue", "freezeExpenses"], `${path}.flowFreeze`)
  const h = raw.happinessOverride
  if (h !== null && (typeof h !== "number" || !Number.isInteger(h) || h < 0 || h > 100)) issues.push({ level: "error", path: `${path}.happinessOverride`, message: "0–100 ou null." })
}

function validateMetricMap(raw: unknown, path: string, issues: ContractIssue[], allowNull: boolean) {
  if (raw === null && allowNull) return
  if (!isObj(raw)) { issues.push({ level: "error", path, message: "Objeto de métricas esperado." }); return }
  for (const [k, v] of Object.entries(raw)) {
    if (!(METRIC_IDS as readonly string[]).includes(k)) issues.push({ level: "error", path: `${path}.${k}`, message: "Métrica desconhecida." })
    else if (typeof v !== "number" || !Number.isFinite(v)) issues.push({ level: "error", path: `${path}.${k}`, message: "Número finito esperado." })
  }
}

export function validateScenario(raw: unknown, currentCommit: string): Validation<ScenarioFile> {
  const issues: ContractIssue[] = []
  if (!isObj(raw)) return { ok: false, value: null, issues: [{ level: "error", path: "$", message: "Objeto JSON esperado." }] }
  // Versão recusada → o arquivo já é inválido; o restante é avaliado pelas
  // regras atuais só para a prévia completa de erros.
  const profile = checkHeader(raw, FORMAT_SCENARIO, issues, currentCommit) ?? currentRegistryProfile()
  if (typeof raw.name !== "string" || !raw.name.trim() || raw.name.length > 40) issues.push({ level: "error", path: "name", message: "name obrigatório (até 40)." })
  if (typeof raw.description !== "string" || raw.description.length > 2000) issues.push({ level: "error", path: "description", message: "description (até 2000)." })
  if (typeof raw.seed !== "number" || !Number.isInteger(raw.seed)) issues.push({ level: "error", path: "seed", message: "seed inteiro obrigatório." })
  if (!isObj(raw.initialState)) issues.push({ level: "error", path: "initialState", message: "initialState obrigatório." })
  else {
    validateCityPayload(raw.initialState.city, "initialState.city", issues)
    if (typeof raw.initialState.virtualNow !== "number" || !Number.isFinite(raw.initialState.virtualNow)) issues.push({ level: "error", path: "initialState.virtualNow", message: "virtualNow numérico obrigatório." })
    if (isObj(raw.initialState.city) && raw.initialState.city.seed !== raw.seed) issues.push({ level: "error", path: "seed", message: "seed diverge do estado inicial." })
  }
  if (raw.snapshotRef !== null && typeof raw.snapshotRef !== "string") issues.push({ level: "error", path: "snapshotRef", message: "Texto ou null." })
  validateConfigs(raw.configs, "configs", issues, profile)
  if (!isObj(raw.entities)) issues.push({ level: "error", path: "entities", message: "entities obrigatório." })
  else if (isObj(raw.initialState) && isObj(raw.initialState.city)) {
    const city = raw.initialState.city
    const count = (v: unknown) => (Array.isArray(v) ? v.length : -1)
    if (raw.entities.buildings !== count(city.buildings) || raw.entities.citizens !== count(city.citizens) || raw.entities.regions !== count(city.regions)) {
      issues.push({ level: "error", path: "entities", message: "Contagem de entidades diverge do estado inicial." })
    }
  }
  const commands = validateCommandLog(raw.commands, "commands", issues, profile)
  validateCommandLog(raw.events, "events", issues, profile)
  if (isObj(raw.initialState) && typeof raw.initialState.virtualNow === "number" && commands.length && commands[0].simulatedAt < raw.initialState.virtualNow) {
    issues.push({ level: "error", path: "commands[0].simulatedAt", message: "Comando anterior ao estado inicial." })
  }
  if (!isObj(raw.simulatedTime)) issues.push({ level: "error", path: "simulatedTime", message: "simulatedTime obrigatório." })
  validateMetricMap(raw.expectedFinalState, "expectedFinalState", issues, true)
  return finish(raw as unknown as ScenarioFile, issues)
}

// ----------------------------- C -----------------------------
export function validateRegressionProfile(raw: unknown, currentCommit: string): Validation<RegressionProfileFile> {
  const issues: ContractIssue[] = []
  if (!isObj(raw)) return { ok: false, value: null, issues: [{ level: "error", path: "$", message: "Objeto JSON esperado." }] }
  // Versão recusada → o arquivo já é inválido; o restante é avaliado pelas
  // regras atuais só para a prévia completa de erros.
  const profile = checkHeader(raw, FORMAT_REGRESSION, issues, currentCommit) ?? currentRegistryProfile()
  if (typeof raw.testId !== "string" || !/^[A-Za-z0-9._-]{3,64}$/.test(raw.testId)) issues.push({ level: "error", path: "testId", message: "testId inválido ([A-Za-z0-9._-]{3,64})." })
  if (typeof raw.commit !== "string" || !raw.commit) issues.push({ level: "error", path: "commit", message: "commit obrigatório." })
  if (typeof raw.description !== "string" || raw.description.length > 2000) issues.push({ level: "error", path: "description", message: "description (até 2000)." })
  const scenario = validateScenario(raw.initialScenario, currentCommit)
  for (const i of scenario.issues) issues.push({ ...i, path: `initialScenario.${i.path}` })
  if (isObj(raw.initialScenario) && registryVersionIndex(raw.initialScenario.registryVersion) > registryVersionIndex(profile.version)) {
    issues.push({ level: "error", path: "initialScenario.registryVersion", message: `Cenário do registro ${String(raw.initialScenario.registryVersion)} é mais novo que o perfil (${profile.version}).` })
  }
  validateConfigs(raw.configs, "configs", issues, profile)
  validateCommandLog(raw.commands, "commands", issues, profile)
  validateCommandLog(raw.events, "events", issues, profile)
  validateMetricMap(raw.expectedResults, "expectedResults", issues, false)
  if (!Array.isArray(raw.invariants) || raw.invariants.some((i) => !(INVARIANT_IDS as readonly string[]).includes(String(i)))) issues.push({ level: "error", path: "invariants", message: "Lista de invariantes conhecidos." })
  if (!isObj(raw.metrics)) issues.push({ level: "error", path: "metrics", message: "metrics obrigatório." })
  else validateMetricMap(raw.metrics.server, "metrics.server", issues, false)
  if (!isObj(raw.tolerances)) issues.push({ level: "error", path: "tolerances", message: "tolerances obrigatório." })
  else for (const [k, t] of Object.entries(raw.tolerances)) {
    if (!(METRIC_IDS as readonly string[]).includes(k) || !isObj(t) || (t.mode !== "absolute" && t.mode !== "relative") || typeof t.value !== "number" || !Number.isFinite(t.value) || t.value < 0) {
      issues.push({ level: "error", path: `tolerances.${k}`, message: "Tolerância inválida ({ mode: absolute|relative, value ≥ 0 })." })
    }
  }
  if (!isObj(raw.environment)) issues.push({ level: "error", path: "environment", message: "environment obrigatório." })
  return finish(raw as unknown as RegressionProfileFile, issues)
}

/** Compara uma métrica com tolerância. */
export function withinTolerance(expected: number, actual: number, tolerance: Tolerance | undefined): boolean {
  if (!tolerance) return expected === actual
  const diff = Math.abs(expected - actual)
  return tolerance.mode === "absolute" ? diff <= tolerance.value : diff <= Math.abs(expected) * tolerance.value
}

/** Tolerâncias padrão: idades das famílias são sorteadas pelo motor (Math.random). */
export const DEFAULT_TOLERANCES: Partial<Record<MetricId, Tolerance>> = {
  money: { mode: "relative", value: 0.05 },
  budgetNet: { mode: "relative", value: 0.1 },
  happiness: { mode: "absolute", value: 2 },
  employed: { mode: "relative", value: 0.2 },
}
