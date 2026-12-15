import { COMMANDS, COMMAND_BY_ID, ENTITY_INSPECTORS, EVENTS, MODULES, MODULE_BY_ID, PARAMETERS } from "@/lib/debug/registry"
import { getBuilding } from "@/lib/game/buildings"
import type { Building, Citizen } from "@/types/city"

// ---------------------------------------------------------------------------
// Organização funcional do painel F4 (auditoria de redundâncias, Sprint 02.1).
//
// Fonte ÚNICA de "onde cada funcionalidade aparece" na interface. O painel,
// a busca, os favoritos, os testes de não redundância e a matriz de
// documentação leem daqui. Regra (PROMPT_MESTRE, "Funcionalidade com local
// único no DebugTools"):
//  - cada comando, parâmetro, evento e seletor de entidade tem UM local;
//  - atalhos (rodapé, busca, favoritos) só NAVEGAM até o controle original;
//  - comandos equivalentes (mesmo efeito com outro nome) não ganham controle
//    próprio: a busca e os favoritos levam ao equivalente.
//
// Nada aqui muda o registro, o servidor ou os contratos: os comandos
// ocultos continuam aceitos pelo servidor (presets, importação e replay).
// ---------------------------------------------------------------------------

/** Onde um comando aparece na interface. */
export type CommandPlacement =
  /** Formulário gerado pelo registro, no módulo dono. */
  | { kind: "form"; moduleId: string }
  /** Controle próprio de um painel do módulo dono (lista, importação…). */
  | { kind: "panel"; moduleId: string; control: string }
  /** Ação global do rodapé (único local; não se repete no módulo). */
  | { kind: "footer"; moduleId: string; control: string }
  /** Mesmo efeito de outro comando: sem controle; busca/favoritos levam ao equivalente. */
  | { kind: "equivalent"; moduleId: string; target: string; note: string }
  /** Usado só pelo próprio jogo no cenário ativo; nunca aparece como controle. */
  | { kind: "internal"; moduleId: string; note: string }

const PANEL_CONTROLS: Readonly<Record<string, string>> = {
  "sandbox.create": "Cenários experimentais › Criar cenário",
  "snapshot.create": "Snapshots › Criar snapshot",
  "snapshot.restore": "Snapshots › Restaurar (lista)",
  "snapshot.delete": "Snapshots › Excluir (lista)",
  "scenario.import": "Arquivo de cenário (JSON B) › Importar cenário (B)",
  "scenario.applyPreset": "Presets › Aplicar (lista de presets)",
  "regression.run": "Perfil de regressão (JSON C) › Executar perfil (C)",
  "balance.applyPatch": "Parâmetros de balanceamento › Importar patch (A)",
}

const FOOTER_CONTROLS: Readonly<Record<string, string>> = {
  "history.undo": "Rodapé › Desfazer",
  "history.redo": "Rodapé › Refazer",
}

/** Comandos com o MESMO efeito de outro (verificado no motor de cenários). */
export const EQUIVALENT_COMMANDS: Readonly<Record<string, { target: string; note: string }>> = {
  "time.step": { target: "time.advance", note: "N ticks = Avançar tempo com 30·N minutos em um único salto (mesmo handler do motor)." },
}

const INTERNAL_COMMANDS: Readonly<Record<string, string>> = {
  "game.action": "Ações normais do jogo (menu de construção, Gabinete…) no cenário ativo.",
  "traffic.completeTrips": "Chegadas dos veículos, em lote, enviadas pelo tráfego do jogo.",
}

export function commandPlacement(id: string): CommandPlacement {
  const def = COMMAND_BY_ID.get(id)
  if (!def) throw new Error(`Comando desconhecido: ${id}`)
  const moduleId = def.moduleId
  if (INTERNAL_COMMANDS[id]) return { kind: "internal", moduleId, note: INTERNAL_COMMANDS[id] }
  if (EQUIVALENT_COMMANDS[id]) return { kind: "equivalent", moduleId, ...EQUIVALENT_COMMANDS[id] }
  if (FOOTER_CONTROLS[id]) return { kind: "footer", moduleId, control: FOOTER_CONTROLS[id] }
  if (PANEL_CONTROLS[id]) return { kind: "panel", moduleId, control: PANEL_CONTROLS[id] }
  return { kind: "form", moduleId }
}

/** Comandos que viram formulário genérico no módulo (somente no módulo dono). */
export function formCommandsOf(moduleId: string) {
  const mod = MODULE_BY_ID.get(moduleId)
  if (!mod || mod.status === "LOCKED") return []
  return mod.commands
    .map((id) => COMMAND_BY_ID.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c) && c!.moduleId === moduleId && commandPlacement(c!.id).kind === "form")
}

// ----------------------------- Eventos -----------------------------

/**
 * Eventos experimentais com o MESMO efeito de um comando de domínio
 * (verificado em lib/debug/server/engine.ts). O controle fica só no domínio;
 * o servidor continua aceitando o evento (presets, importação e replay).
 */
export const EVENT_EQUIVALENTS: Readonly<Record<string, { command: string; note: string }>> = {
  budgetShock: { command: "economy.adjustBalance", note: "Soma ±$ ao caixa = Ajustar saldo (adicionar/remover)." },
  migrationWave: { command: "population.fill", note: "Famílias para residências vazias pela regra do OCCUPY = População sintética." },
  exodus: { command: "population.evictHouseholds", note: "Remove famílias inteiras pela ação VACATE = Remover famílias (mesma rotina)." },
}

/** Opções de evento disparáveis pelo formulário de Eventos (sem os equivalentes). */
export function triggerableEventIds(): string[] {
  return EVENTS.filter((e) => e.status !== "LOCKED" && !EVENT_EQUIVALENTS[e.id]).map((e) => e.id)
}

// ----------------------------- Entidades -----------------------------

export type EntityKind = "citizen" | "building" | "road" | "region" | "chunk"

/** Seletor de entidades de cada módulo (registro: `ModuleDef.entities`). */
export function entityKindOf(moduleId: string): EntityKind | null {
  const mod = MODULE_BY_ID.get(moduleId)
  if (!mod || mod.status === "LOCKED") return null
  const kind = mod.entities[0] as EntityKind | undefined
  if (!kind) return null
  const inspector = ENTITY_INSPECTORS.find((e) => e.id === kind)
  return inspector && inspector.status !== "LOCKED" ? kind : null
}

export const ENTITY_NOUN: Readonly<Record<EntityKind, string>> = {
  citizen: "um cidadão",
  building: "uma construção",
  road: "uma via",
  region: "um bairro",
  chunk: "um chunk",
}

export function isRoadType(type: string) {
  return type === "ROAD" || type === "BRIDGE"
}

/** Resultado de ligar um comando à entidade selecionada. */
export type EntityBinding =
  /** Argumentos preenchidos automaticamente (ocultos no formulário). */
  | { ok: true; args: Record<string, unknown>; preset?: Record<string, unknown>; label: string }
  | { ok: false; reason: string }

type CityLike = { buildings: readonly Building[]; citizens: readonly Citizen[] }

/**
 * Comandos que usam a entidade selecionada no inspetor do PRÓPRIO módulo.
 * A chave é o comando; `ENTITY_INSPECTORS[].commands` lista os mesmos.
 */
export const ENTITY_BINDINGS: Readonly<Record<string, { kind: EntityKind; argNames: readonly string[]; bind: (city: CityLike, id: string) => EntityBinding }>> = {
  "buildings.demolish": {
    kind: "building",
    argNames: ["x", "z"],
    bind: (city, id) => {
      const b = city.buildings.find((x) => x.id === id)
      return b ? { ok: true, args: { x: b.x, z: b.z }, label: `${getBuilding(b.type).name} (${b.x},${b.z})` } : { ok: false, reason: "A construção selecionada não existe mais." }
    },
  },
  "buildings.setClosed": {
    kind: "building",
    argNames: ["x", "z"],
    bind: (city, id) => {
      const b = city.buildings.find((x) => x.id === id)
      return b ? { ok: true, args: { x: b.x, z: b.z }, preset: { closed: !b.closed }, label: `${getBuilding(b.type).name} (${b.x},${b.z})` } : { ok: false, reason: "A construção selecionada não existe mais." }
    },
  },
  "roads.setWear": {
    kind: "road",
    argNames: ["buildingId"],
    bind: (city, id) => {
      const b = city.buildings.find((x) => x.id === id && isRoadType(x.type))
      return b ? { ok: true, args: { buildingId: b.id }, preset: { wear: b.maintenance?.wear ?? 0 }, label: `${getBuilding(b.type).name} (${b.x},${b.z})` } : { ok: false, reason: "A via selecionada não existe mais." }
    },
  },
  "population.evictBuilding": {
    kind: "citizen",
    argNames: ["buildingId"],
    bind: (city, id) => {
      const c = city.citizens.find((x) => x.id === id)
      if (!c) return { ok: false, reason: "O cidadão selecionado não existe mais." }
      const home = city.buildings.find((b) => b.id === c.homeBuildingId)
      // Prompt 18/19: HOME não prova moradia válida — a casa é conferida.
      if (!home || getBuilding(home.type).category !== "RESIDENTIAL") return { ok: false, reason: `A moradia de ${c.name} (${c.homeBuildingId}) não existe como residência — inconsistência de integridade.` }
      return { ok: true, args: { buildingId: home.id }, label: `residência de ${c.name} (${home.x},${home.z})` }
    },
  },
}

// ----------------------------- Atalhos -----------------------------

/** Destino de navegação: módulo + (opcional) comando a destacar. */
export interface NavTarget {
  moduleId: string
  commandId?: string
}

/** Destino de um comando para busca e favoritos: sempre o controle original. */
export function commandTarget(id: string): NavTarget | null {
  const placement = commandPlacement(id)
  if (placement.kind === "internal") return null
  if (placement.kind === "equivalent") return commandTarget(placement.target)
  if (placement.kind === "form") return { moduleId: placement.moduleId, commandId: id }
  return { moduleId: placement.moduleId }
}

export function eventTarget(eventId: string): NavTarget | null {
  const eq = EVENT_EQUIVALENTS[eventId]
  if (eq) return commandTarget(eq.command)
  const ev = EVENTS.find((e) => e.id === eventId)
  if (!ev) return null
  return ev.status === "LOCKED" ? { moduleId: ev.moduleId } : { moduleId: "debug.events", commandId: "event.trigger" }
}

export function parameterTarget(parameterId: string): NavTarget | null {
  const p = PARAMETERS.find((x) => x.id === parameterId)
  return p ? { moduleId: p.moduleId } : null
}

// ----------------------------- Matriz -----------------------------

export interface PlacementRow {
  kind: "comando" | "parâmetro" | "evento" | "entidade"
  id: string
  label: string
  /** Módulo onde a funcionalidade aparece (único). */
  moduleId: string
  /** Como aparece: formulário, painel, rodapé, equivalente, interno, tabela, seletor… */
  where: string
}

/** Matriz completa "funcionalidade → local único" (docs/DEBUGTOOLS_MODULOS.md). */
export function placementMatrix(): PlacementRow[] {
  const rows: PlacementRow[] = []
  for (const c of COMMANDS) {
    const p = commandPlacement(c.id)
    const where =
      p.kind === "form"
        ? ENTITY_BINDINGS[c.id]
          ? `formulário; alvo = seleção no inspetor do módulo (${ENTITY_NOUN[ENTITY_BINDINGS[c.id].kind].split(" ")[1]})`
          : "formulário"
        : p.kind === "panel" || p.kind === "footer"
          ? p.control
          : p.kind === "equivalent"
            ? `sem controle próprio → ${COMMAND_BY_ID.get(p.target)?.label} (${p.note})`
            : `interno do jogo (${p.note})`
    rows.push({ kind: "comando", id: c.id, label: c.label, moduleId: p.moduleId, where })
  }
  for (const p of PARAMETERS) rows.push({ kind: "parâmetro", id: p.id, label: p.name, moduleId: p.moduleId, where: p.moduleId === "economy.balancing" ? "tabela de balanceamento (editável por Substituir parâmetro)" : "tabela de parâmetros do módulo (somente leitura)" })
  for (const e of EVENTS) {
    const eq = EVENT_EQUIVALENTS[e.id]
    rows.push({
      kind: "evento",
      id: e.id,
      label: e.name,
      moduleId: eq ? COMMAND_BY_ID.get(eq.command)!.moduleId : e.status === "LOCKED" ? "debug.events" : "debug.events",
      where: eq ? `equivalente → ${COMMAND_BY_ID.get(eq.command)?.label}` : e.status === "LOCKED" ? `lista de eventos bloqueados (Sprint ${e.plannedSprint})` : "Disparar evento fictício",
    })
  }
  for (const e of ENTITY_INSPECTORS) {
    const owner = MODULES.find((m) => entityKindOf(m.id) === e.id)
    rows.push({ kind: "entidade", id: e.id, label: e.name, moduleId: owner?.id ?? (e.status === "LOCKED" ? "territory.chunks" : "—"), where: owner ? "seletor do inspetor do módulo" : `bloqueado (Sprint ${e.plannedSprint}); nenhum seletor ativo` })
  }
  return rows
}
