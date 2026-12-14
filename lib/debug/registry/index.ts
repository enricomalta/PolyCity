import type { CommandDef, ModuleDef, ParameterDef } from "../types"
import { COMMANDS, COMMAND_BY_ID } from "./commands"
import { ENTITY_INSPECTORS, EVENTS, MODULES, MODULE_BY_ID, SCENARIO_PRESETS } from "./modules"
import { PARAMETERS, PARAMETER_BY_ID } from "./parameters"

export { COMMANDS, COMMAND_BY_ID, GOD_MODE_RULES, UNLIMITED_MONEY_VALUE } from "./commands"
export { ENTITY_INSPECTORS, EVENTS, MODULES, MODULE_BY_ID, PRESET_BY_ID, SCENARIO_PRESETS } from "./modules"
export { PARAMETERS, PARAMETER_BY_ID, coefficientKeyFor, validateParameterValue } from "./parameters"

/** Categorias na ordem de exibição da barra lateral. */
export const CATEGORY_ORDER: readonly string[] = [
  "DebugTools", "Simulação", "Economia", "População", "Recursos", "Cidade", "Serviços", "Visual",
  "Sociedade", "Cidadão", "Território", "Política", "Ordem", "Plataforma",
]

export function modulesByCategory(): { category: string; modules: ModuleDef[] }[] {
  const groups = new Map<string, ModuleDef[]>()
  for (const m of MODULES) groups.set(m.category, [...(groups.get(m.category) ?? []), m])
  const ordered = [...CATEGORY_ORDER, ...[...groups.keys()].filter((c) => !CATEGORY_ORDER.includes(c))]
  return ordered.filter((c) => groups.has(c)).map((category) => ({ category, modules: groups.get(category)! }))
}

export function commandsOf(moduleId: string): CommandDef[] {
  const mod = MODULE_BY_ID.get(moduleId)
  if (!mod || mod.status === "LOCKED") return []
  return mod.commands.map((id) => COMMAND_BY_ID.get(id)).filter((c): c is CommandDef => Boolean(c))
}

export function parametersOf(moduleId: string): ParameterDef[] {
  const mod = MODULE_BY_ID.get(moduleId)
  if (!mod) return []
  return mod.parameters.map((id) => PARAMETER_BY_ID.get(id)).filter((p): p is ParameterDef => Boolean(p))
}

export interface SearchHit {
  kind: "module" | "command" | "parameter" | "event"
  id: string
  moduleId: string
  label: string
  locked: boolean
}

function norm(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
}

/** Busca global (módulos, comandos, parâmetros e eventos), sem diferenciar acentos. */
export function searchRegistry(query: string, limit = 30): SearchHit[] {
  const q = norm(query.trim())
  if (!q) return []
  const hits: SearchHit[] = []
  const match = (...texts: string[]) => texts.some((t) => norm(t).includes(q))
  for (const m of MODULES) if (match(m.name, m.description, m.id, m.category, m.responsibleSprint)) hits.push({ kind: "module", id: m.id, moduleId: m.id, label: m.name, locked: m.status === "LOCKED" })
  for (const c of COMMANDS) if (match(c.label, c.description, c.id)) hits.push({ kind: "command", id: c.id, moduleId: c.moduleId, label: c.label, locked: MODULE_BY_ID.get(c.moduleId)?.status === "LOCKED" })
  for (const p of PARAMETERS) if (match(p.name, p.description, p.id, p.sourceSymbol)) hits.push({ kind: "parameter", id: p.id, moduleId: p.moduleId, label: p.name, locked: false })
  for (const e of EVENTS) if (match(e.name, e.description, e.id)) hits.push({ kind: "event", id: e.id, moduleId: e.moduleId, label: e.name, locked: e.status === "LOCKED" })
  return hits.slice(0, limit)
}

/** Resumo para a matriz de documentação e os testes de consistência. */
export function registrySummary() {
  return {
    modules: MODULES.length,
    implemented: MODULES.filter((m) => m.status === "IMPLEMENTED").length,
    partial: MODULES.filter((m) => m.status === "PARTIAL").length,
    locked: MODULES.filter((m) => m.status === "LOCKED").length,
    commands: COMMANDS.length,
    parameters: PARAMETERS.length,
    events: EVENTS.length,
    entities: ENTITY_INSPECTORS.length,
    presets: SCENARIO_PRESETS.length,
  }
}
