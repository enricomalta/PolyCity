import type { LucideIcon } from "lucide-react"
import {
  Building2,
  Camera,
  Car,
  Clock,
  Coins,
  FlaskConical,
  Hammer,
  HeartPulse,
  ListChecks,
  Lock,
  Sparkles,
  SunMoon,
  Users,
  Zap,
} from "lucide-react"

import { MODULES } from "@/lib/debug/registry"
import type { ModuleDef } from "@/lib/debug/types"

// ---------------------------------------------------------------------------
// Agrupamento VISUAL do painel F4. Afeta só a navegação: o registro
// (lib/debug/registry) continua sendo a fonte de módulos, estados, sprints e
// categorias. Nenhum módulo é criado, removido ou desbloqueado aqui.
//
// Módulos disponíveis (implementados ou parciais) aparecem no grupo natural.
// Os bloqueados ficam todos em "Funcionalidades futuras", subagrupados pelo
// mesmo grupo natural, para não atrapalhar a navegação pelo que já funciona.
// ---------------------------------------------------------------------------

export interface UiGroupDef {
  id: string
  label: string
  icon: LucideIcon
}

/** Grupos na ordem pedida pelo proprietário (layout, 2026-12). */
export const UI_GROUPS: readonly UiGroupDef[] = [
  { id: "city", label: "Cidade", icon: Building2 },
  { id: "economy", label: "Economia", icon: Coins },
  { id: "population", label: "População", icon: Users },
  { id: "resources", label: "Recursos", icon: Zap },
  { id: "time", label: "Tempo", icon: Clock },
  { id: "buildings", label: "Construções", icon: Hammer },
  { id: "traffic", label: "Trânsito", icon: Car },
  { id: "services", label: "Serviços públicos", icon: HeartPulse },
  { id: "visual", label: "Visual e renderização", icon: SunMoon },
  { id: "godmode", label: "God Mode", icon: Sparkles },
  { id: "scenarios", label: "Cenários", icon: FlaskConical },
  { id: "snapshots", label: "Snapshots", icon: Camera },
  { id: "regression", label: "Perfis de regressão", icon: ListChecks },
  // Só existem como subgrupos de "Funcionalidades futuras" (nenhum módulo disponível).
  { id: "politics", label: "Política", icon: Lock },
  { id: "order", label: "Ordem e justiça", icon: Lock },
  { id: "platform", label: "Plataforma", icon: Lock },
]

/** Os 13 grupos principais (os demais só existem dentro de "Funcionalidades futuras"). */
export const MAIN_GROUPS: readonly UiGroupDef[] = UI_GROUPS.filter((g) => !["politics", "order", "platform"].includes(g.id))

export const FUTURE_GROUP: UiGroupDef = { id: "future", label: "Funcionalidades futuras", icon: Lock }

/** Grupo natural de cada módulo do registro (todos os 50). */
export const MODULE_UI_GROUP: Readonly<Record<string, string>> = {
  "regions.neighborhoods": "city",
  bridges: "city",
  "territory.relief": "city",
  "territory.chunks": "city",
  "economy.treasury": "economy",
  "economy.balancing": "economy",
  "economy.industry": "economy",
  "economy.banks": "economy",
  "economy.private": "economy",
  "population.core": "population",
  "population.happiness": "population",
  "population.migration": "population",
  "social.identity": "population",
  "citizen.needs": "population",
  "citizen.families": "population",
  "citizen.mode": "population",
  "citizen.interiors": "population",
  "utilities.resources": "resources",
  "simulation.time": "time",
  "simulation.engine": "time",
  "buildings.core": "buildings",
  "roads.maintenance": "traffic",
  "traffic.core": "traffic",
  "services.operations": "services",
  "services.waste": "services",
  "services.health": "services",
  "services.education": "services",
  "visual.daynight": "visual",
  "visual.rendering": "visual",
  "visual.camera": "visual",
  "rendering.lod": "visual",
  "assets.pipeline": "visual",
  "debug.godmode": "godmode",
  "debug.events": "godmode",
  "debug.sandboxes": "scenarios",
  "debug.scenarios": "scenarios",
  "debug.snapshots": "snapshots",
  "debug.regression": "regression",
  "politics.elections": "politics",
  "politics.institutions": "politics",
  "politics.parties": "politics",
  "politics.regimes": "politics",
  "politics.military": "politics",
  "politics.protests": "politics",
  "order.crime": "order",
  "order.police": "order",
  "order.justice": "order",
  "order.corruption": "order",
  "platform.persistence": "platform",
  "platform.observability": "platform",
}

/** Nomes curtos só para a navegação (o nome do registro continua no tooltip). */
const DISPLAY_NAMES: Readonly<Record<string, string>> = {
  "debug.scenarios": "Presets, importar e exportar",
  "debug.regression": "Perfis de regressão",
  "debug.snapshots": "Snapshots e histórico de estados",
}

export function displayName(mod: ModuleDef): string {
  return DISPLAY_NAMES[mod.id] ?? mod.name
}

export interface NavGroup {
  group: UiGroupDef
  modules: ModuleDef[]
}

export interface NavTree {
  available: NavGroup[]
  future: NavGroup[]
  futureCount: number
}

export function buildNavTree(modules: readonly ModuleDef[] = MODULES): NavTree {
  const bucket = (pick: (m: ModuleDef) => boolean): NavGroup[] =>
    UI_GROUPS.map((group) => ({ group, modules: modules.filter((m) => pick(m) && (MODULE_UI_GROUP[m.id] ?? "platform") === group.id) })).filter((g) => g.modules.length > 0)
  const available = bucket((m) => m.status !== "LOCKED")
  const future = bucket((m) => m.status === "LOCKED")
  return { available, future, futureCount: future.reduce((n, g) => n + g.modules.length, 0) }
}

/** Id do grupo visual (expansível) que contém o módulo. */
export function navGroupIdOf(mod: ModuleDef): string {
  return mod.status === "LOCKED" ? FUTURE_GROUP.id : (MODULE_UI_GROUP[mod.id] ?? "platform")
}
