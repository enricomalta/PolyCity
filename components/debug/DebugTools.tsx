"use client"

import { useEffect, useMemo, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import {
  Camera,
  ChevronRight,
  ChevronsDownUp,
  Download,
  History,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Redo2,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Star,
  Terminal,
  Undo2,
  Upload,
  Wrench,
  X,
} from "lucide-react"

import { COMMAND_BY_ID, EVENTS, MODULE_BY_ID, SCENARIO_PRESETS, commandsOf, searchRegistry, type SearchHit } from "@/lib/debug/registry"
import type { CommandDef, ModuleDef } from "@/lib/debug/types"
import { getVisualClockOverride, resetVisualClock, subscribeVisualClock, visualClockLabel } from "@/lib/debug/visualClock"
import { CommandForm } from "./CommandForm"
import { FUTURE_GROUP, MAIN_GROUPS, UI_GROUPS, buildNavTree, displayName, navGroupIdOf, type NavGroup } from "./navigation"
import {
  BalancingPanel,
  EntityInspector,
  HistoryConsole,
  ModuleHeader,
  ModuleTechDetails,
  RegressionPanel,
  RenderingMetrics,
  SandboxManager,
  ScenarioPanel,
  SearchResults,
  Section,
  SnapshotsPanel,
  StateSummary,
  stamp,
  type HistoryTab,
} from "./panels"
import { downloadJson, useDebugTools, type DebugToolsApi } from "./useDebugTools"

// ---------------------------------------------------------------------------
// DebugTools (F4) — Sprint 02.1. God Mode / Simulation Control Center /
// Runtime Editor. O F3 (DevTools, monitoramento) continua independente; os
// dois podem ficar abertos ao mesmo tempo.
//
// O painel NÃO decide permissões: tudo vem do servidor (GET /api/debug). Com
// DebugTools desativado no servidor, o painel só informa isso. Os comandos
// atingem exclusivamente cenários experimentais (debugSandboxes/).
//
// Layout (reformulação visual, 2026-12): janela flutuante compacta (~420 px),
// arrastável, redimensionável, minimizável e maximizável, com navegação por
// categorias recolhíveis. Somente apresentação — comandos, permissões,
// contratos e o fluxo de execução (useDebugTools) não mudaram.
// ---------------------------------------------------------------------------

export function DebugTools() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "F4") {
        event.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <>
      <VisualClockIndicator />
      {open ? (
        <DebugToolsPanel onClose={() => setOpen(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="pointer-events-auto fixed bottom-16 right-4 z-[100] flex items-center gap-2 rounded-xl border border-border/70 bg-card/95 px-3 py-2 text-xs font-semibold text-foreground shadow-2xl backdrop-blur-md transition hover:bg-secondary"
          title="Abrir DebugTools (F4)"
        >
          <Wrench className="size-3.5 text-amber-400" />
          DebugTools
          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">F4</span>
        </button>
      )}
    </>
  )
}

/** Indicador fixo: o céu está num relógio visual (mesmo com o painel fechado). */
function VisualClockIndicator() {
  const override = useSyncExternalStore(subscribeVisualClock, getVisualClockOverride, getVisualClockOverride)
  if (override.mode === "real") return null
  return (
    <div
      className="pointer-events-auto fixed left-1/2 top-2 z-[101] flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-500/40 bg-card/95 py-0.5 pl-3 pr-1 text-[10px] font-medium text-amber-300 shadow-xl backdrop-blur"
      data-testid="dbg-visual-clock-indicator"
      title="Só aparência; servidor e caixa inalterados"
    >
      Relógio visual ({visualClockLabel()}) — só aparência; servidor e caixa inalterados
      <button type="button" onClick={resetVisualClock} className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] text-foreground hover:bg-white/20">
        Voltar ao real
      </button>
    </div>
  )
}

const SPECIAL_COMMANDS = new Set(["game.action", "traffic.completeTrips", "snapshot.create", "snapshot.restore", "snapshot.delete", "history.undo", "history.redo", "scenario.import", "regression.run", "balance.applyPatch", "sandbox.create"])

function ModuleSpecial({ mod, api, onPick }: { mod: ModuleDef; api: DebugToolsApi; onPick: (p: { command: string; args: Record<string, unknown> }) => void }) {
  switch (mod.id) {
    case "debug.sandboxes":
      return <SandboxManager api={api} />
    case "debug.snapshots":
      return <SnapshotsPanel api={api} />
    case "debug.scenarios":
      return (
        <>
          <ScenarioPanel api={api} />
          <Section title="Presets" info="Cada preset executa comandos reais do registro, em sequência, no cenário selecionado. Passe o mouse sobre um preset para ver os passos.">
            <div className="space-y-px">
              {SCENARIO_PRESETS.map((p) => (
                <div key={p.id} className="truncate px-1 text-[10.5px]" title={`${p.description}\n${p.steps.map((s) => s.command).join(" → ")}`}>
                  <span className="font-medium">{p.name}</span> <span className="text-[10px] text-muted-foreground">— {p.description}</span>
                </div>
              ))}
            </div>
          </Section>
        </>
      )
    case "debug.regression":
      return <RegressionPanel api={api} />
    case "economy.balancing":
      return <BalancingPanel api={api} />
    case "buildings.core":
    case "population.core":
    case "roads.maintenance":
    case "regions.neighborhoods":
      return <EntityInspector api={api} onPick={onPick} />
    case "visual.rendering":
      return <RenderingMetrics />
    case "visual.daynight":
      return api.sandbox ? (
        <button
          type="button"
          className="flex h-6 w-full items-center justify-center rounded border border-white/10 px-2 text-[10px] font-medium hover:bg-white/10"
          onClick={() => void api.execute("visual.setClock", { mode: "fixed", hour: api.sandbox?.state.clock.hour ?? 18, minute: api.sandbox?.state.clock.minute ?? 0 })}
        >
          Aplicar ao céu o horário do cenário ({api.sandbox.sim.label})
        </button>
      ) : null
    case "debug.events":
      return (
        <Section title={`Eventos (${EVENTS.filter((e) => e.status !== "LOCKED").length}/${EVENTS.length})`} info="Eventos bloqueados dependem da sprint indicada; o servidor recusa qualquer disparo deles.">
          <div className="space-y-px">
            {EVENTS.map((e) => (
              <div key={e.id} className={`flex items-center gap-1 px-1 text-[10.5px] ${e.status === "LOCKED" ? "text-muted-foreground" : ""}`} title={e.status === "LOCKED" ? `Bloqueado (Sprint ${e.plannedSprint})` : e.effect}>
                {e.status === "LOCKED" ? <Lock className="size-2.5 shrink-0" /> : <span className="size-1.5 shrink-0 rounded-full bg-emerald-400/80" />}
                <span className="truncate">{e.name}</span>
                {e.status === "LOCKED" ? <span className="ml-auto shrink-0 text-[9px] text-muted-foreground/70">S{e.plannedSprint}</span> : null}
              </div>
            ))}
          </div>
        </Section>
      )
    default:
      return null
  }
}

function disabledReasonFor(def: CommandDef, api: DebugToolsApi): string | undefined {
  const status = api.status
  if (!status?.authorized) return "Sem autorização no servidor."
  if (!status.permissions.includes(def.permission)) return `Seu acesso não inclui ${def.permission}.`
  if (def.scope === "SANDBOX" && !api.sandbox) return "Selecione ou crie um cenário experimental."
  return undefined
}

/** Valor atual mostrado ao lado do comando (somente leitura do cenário carregado). */
function commandHint(id: string, api: DebugToolsApi, visualLabel: string): string | null {
  if (id === "visual.setClock") return visualLabel
  const sb = api.sandbox
  if (!sb) return null
  switch (id) {
    case "economy.adjustBalance":
      return `$${sb.state.money.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`
    case "economy.runBudgetCycles":
      return `$${sb.state.budget.net.toFixed(2)}/dia`
    case "economy.setFlowFreeze":
      return sb.flowFreeze.freezeRevenue || sb.flowFreeze.freezeExpenses ? `congelado: ${[sb.flowFreeze.freezeRevenue && "receitas", sb.flowFreeze.freezeExpenses && "despesas"].filter(Boolean).join(" + ")}` : "normal"
    case "time.setSpeed":
      return sb.sim.paused ? "pausado" : `${sb.sim.speed}×`
    case "time.advance":
    case "time.step":
    case "time.setTimeOfDay":
    case "time.advanceToDay":
      return sb.sim.label
    case "happiness.setOverride":
      return sb.happinessOverride !== null ? `${sb.state.happiness}% (fixo)` : `${sb.state.happiness}%`
    case "population.fill":
    case "population.evictHouseholds":
      return `${sb.state.population} hab.`
    case "godMode.set": {
      const n = Object.values(sb.godMode).filter((v) => v === true).length
      return n ? `${n} ativa(s)` : "desligado"
    }
    case "balance.setParameter":
    case "balance.resetParameter": {
      const n = Object.keys(sb.balanceOverrides).length
      return n ? `${n} alterado(s)` : "padrão"
    }
    case "sandbox.rename":
      return sb.name
    default:
      return null
  }
}

type Pick = { command: string; args: Record<string, unknown> }

function ModuleView({ mod, api, pick, onPick }: { mod: ModuleDef; api: DebugToolsApi; pick: Pick | null; onPick: (p: Pick) => void }) {
  const clock = useSyncExternalStore(subscribeVisualClock, getVisualClockOverride, getVisualClockOverride)
  const visualLabel = clock.mode === "real" ? "real" : (visualClockLabel() ?? clock.mode)
  const commands = commandsOf(mod.id).filter((c) => !SPECIAL_COMMANDS.has(c.id))
  const quick = commands.filter((c) => c.args.every((a) => a.type === "json"))
  const withArgs = commands.filter((c) => !quick.includes(c))
  const reasons = [...new Set(commands.map((c) => disabledReasonFor(c, api)).filter((r): r is string => Boolean(r)))]
  const pickDef = pick ? COMMAND_BY_ID.get(pick.command) : undefined
  const formProps = (def: CommandDef) => ({
    favorite: api.favorites.includes(def.id),
    onToggleFavorite: () => api.toggleFavorite(def.id),
    disabled: api.busy || Boolean(disabledReasonFor(def, api)),
    disabledReason: disabledReasonFor(def, api),
    onRun: (args: Record<string, unknown>) => api.execute(def.id, args),
  })
  return (
    <div className="space-y-1.5 py-1 pl-2 pr-1" data-testid={`dbg-module-${mod.id}`}>
      {mod.status === "LOCKED" ? (
        <div className="flex items-start gap-1.5 rounded border border-dashed border-white/10 px-1.5 py-1 text-[10px] text-muted-foreground" data-testid="dbg-locked-module">
          <Lock className="mt-px size-3 shrink-0" />
          <span>
            Disponível na <span className="font-semibold text-foreground/80">Sprint {mod.responsibleSprint}</span>. Ainda não implementado no jogo — nenhum controle é exibido e o servidor recusa comandos deste módulo.
          </span>
        </div>
      ) : (
        <>
          <ModuleHeader mod={mod} />
          {reasons.length ? (
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground" title={reasons.join("\n")}>
              <ShieldAlert className="size-3 shrink-0 text-amber-400/80" />
              <span className="truncate">{reasons[0]}</span>
            </div>
          ) : null}
          <ModuleSpecial mod={mod} api={api} onPick={onPick} />
          {pick && pickDef ? (
            <div className="rounded-md ring-1 ring-amber-500/30">
              <CommandForm key={`${pick.command}-${JSON.stringify(pick.args)}`} def={pickDef} preset={pick.args} defaultOpen hint={commandHint(pickDef.id, api, visualLabel)} {...formProps(pickDef)} />
            </div>
          ) : null}
          {withArgs.length ? (
            <div className="space-y-px">
              {withArgs.map((def) => (
                <CommandForm key={def.id} def={def} hint={commandHint(def.id, api, visualLabel)} defaultOpen={withArgs.length === 1} {...formProps(def)} />
              ))}
            </div>
          ) : null}
          {quick.length ? (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {quick.map((def) => (
                <CommandForm key={def.id} def={def} compact {...formProps(def)} />
              ))}
            </div>
          ) : null}
        </>
      )}
      <ModuleTechDetails mod={mod} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Geometria da janela (somente estado de interface, não persistido).
// ---------------------------------------------------------------------------

interface Geom {
  x: number
  y: number
  w: number
  h: number
}

const MIN_W = 320
const MIN_H = 220
const MARGIN = 8

function viewport() {
  return { vw: typeof window === "undefined" ? 1280 : window.innerWidth, vh: typeof window === "undefined" ? 800 : window.innerHeight }
}

/** ~420 px, no máximo metade da largura (com piso de 320) e 85 % da altura. Ancora à direita, abaixo do HUD. */
function defaultGeom(): Geom {
  const { vw, vh } = viewport()
  // 420 px, nunca mais que metade da largura; piso de 320 px (telas estreitas) e nunca além da viewport.
  const w = Math.min(Math.max(Math.min(420, Math.floor(vw / 2)), MIN_W), vw - 2 * MARGIN)
  const y = vh >= 600 ? 84 : MARGIN
  const h = Math.max(Math.min(MIN_H, vh - 2 * MARGIN), Math.min(Math.floor(vh * 0.85), vh - y - 72, 660))
  return { x: Math.max(MARGIN, vw - w - 16), y, w, h }
}

function clampGeom(g: Geom): Geom {
  const { vw, vh } = viewport()
  const w = Math.min(Math.max(g.w, Math.min(MIN_W, vw - 2 * MARGIN)), vw - 2 * MARGIN)
  const h = Math.min(Math.max(g.h, Math.min(MIN_H, vh - 2 * MARGIN)), vh - 2 * MARGIN)
  // Mantém ao menos parte do cabeçalho visível para poder arrastar de volta.
  const x = Math.min(Math.max(g.x, -w + 96), vw - 96)
  const y = Math.min(Math.max(g.y, 0), vh - 36)
  return { x, y, w, h }
}

type DragMode = "move" | "resize-se" | "resize-sw"

function IconButton({ title, onClick, children, disabled, active, testId }: { title: string; onClick: () => void; children: ReactNode; disabled?: boolean; active?: boolean; testId?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      className={`flex size-6 items-center justify-center rounded transition disabled:cursor-not-allowed disabled:opacity-30 ${active ? "bg-amber-500/15 text-amber-300" : "text-muted-foreground hover:bg-white/10 hover:text-foreground"}`}
    >
      {children}
    </button>
  )
}

function NavGroupBlock({
  group,
  count,
  expanded,
  onToggle,
  children,
  muted,
  badge,
}: {
  group: { id: string; label: string; icon: typeof Lock }
  count: number
  expanded: boolean
  onToggle: () => void
  children: ReactNode
  muted?: boolean
  badge?: ReactNode
}) {
  const Icon = group.icon
  return (
    <div>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        data-testid={`dbg-group-${group.id}`}
        className={`sticky top-0 z-[1] flex h-6 w-full items-center gap-1.5 rounded px-1.5 text-left text-[11px] font-semibold ${expanded ? "bg-[#162033] text-foreground" : `bg-[#111926] ${muted ? "text-muted-foreground" : "text-foreground/85"} hover:bg-white/[0.05]`}`}
      >
        <ChevronRight className={`size-3 shrink-0 text-muted-foreground transition-transform ${expanded ? "rotate-90" : ""}`} />
        <Icon className={`size-3.5 shrink-0 ${muted ? "text-muted-foreground/70" : "text-amber-400/80"}`} />
        <span className="truncate">{group.label}</span>
        {badge}
        <span className="ml-auto shrink-0 rounded bg-white/[0.06] px-1 font-mono text-[9px] font-normal text-muted-foreground">{count}</span>
      </button>
      <div hidden={!expanded} className="mb-1 ml-[11px] border-l border-white/[0.07] pl-1">
        {children}
      </div>
    </div>
  )
}

export function DebugToolsPanel({ onClose }: { onClose: () => void }) {
  const api = useDebugTools(true)
  const [minimized, setMinimized] = useState(false)
  const [maximized, setMaximized] = useState(false)
  const [geom, setGeom] = useState<Geom>(defaultGeom)
  const [query, setQuery] = useState("")
  const [moduleId, setModuleId] = useState<string | null>("debug.sandboxes")
  const [view, setView] = useState<"module" | "favorites">("module")
  const [pick, setPick] = useState<Pick | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(["scenarios"]))
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyTab, setHistoryTab] = useState<HistoryTab>("history")
  const tree = useMemo(() => buildNavTree(), [])
  const hits = useMemo(() => searchRegistry(query), [query])
  const [drag, setDrag] = useState<{ mode: DragMode; startX: number; startY: number; start: Geom } | null>(null)

  useEffect(() => {
    const onResize = () => setGeom((g) => clampGeom(g))
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])

  const { vw, vh } = viewport()
  const rect: Geom = maximized ? { x: MARGIN, y: MARGIN, w: vw - 2 * MARGIN, h: vh - 2 * MARGIN } : geom

  const beginDrag = (mode: DragMode) => (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    if (mode === "move" && (e.target as HTMLElement).closest("button, input, select, a")) return
    if (maximized && mode !== "move") return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    if (maximized) {
      // Arrastar a janela maximizada a restaura sob o cursor.
      const restored = { ...geom, x: e.clientX - Math.min(geom.w / 2, e.clientX - rect.x), y: MARGIN }
      setDrag({ mode, startX: e.clientX, startY: e.clientY, start: restored })
      setGeom(restored)
      setMaximized(false)
    } else setDrag({ mode, startX: e.clientX, startY: e.clientY, start: rect })
  }
  const onDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag
    if (!d) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (d.mode === "move") setGeom(clampGeom({ ...d.start, x: d.start.x + dx, y: d.start.y + dy }))
    else if (d.mode === "resize-se") setGeom(clampGeom({ ...d.start, w: d.start.w + dx, h: d.start.h + dy }))
    else {
      const w = Math.max(MIN_W, d.start.w - dx)
      setGeom(clampGeom({ ...d.start, x: d.start.x + d.start.w - w, w, h: d.start.h + dy }))
    }
  }
  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (!drag) return
    setDrag(null)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }
  const dragHandlers = (mode: DragMode) => ({ onPointerDown: beginDrag(mode), onPointerMove: onDrag, onPointerUp: endDrag, onPointerCancel: endDrag })

  const toggleGroup = (id: string) =>
    setExpanded((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const openModule = (id: string, nextPick: Pick | null = null) => {
    const m = MODULE_BY_ID.get(id)
    if (!m) return
    setModuleId(id)
    setView("module")
    setPick(nextPick)
    setExpanded((cur) => new Set(cur).add(navGroupIdOf(m)))
  }

  const openHit = (hit: SearchHit) => {
    openModule(hit.moduleId, hit.kind === "command" ? { command: hit.id, args: {} } : null)
    setQuery("")
  }

  const onNavClick = (m: ModuleDef) => {
    if (view === "module" && moduleId === m.id && !pick) {
      setModuleId(null) // recolhe o módulo aberto
      return
    }
    openModule(m.id)
  }

  const toggleHistory = (tab: HistoryTab) => {
    if (historyOpen && historyTab === tab) setHistoryOpen(false)
    else {
      setHistoryTab(tab)
      setHistoryOpen(true)
    }
  }

  const status = api.status
  const sb = api.sandbox
  const accessText = status ? (status.authorized ? `autorizado · ${status.permissions.length} permissões` : status.enabled ? "não autorizado" : "desativado no servidor") : "verificando…"
  const accessTitle = status
    ? `${accessText}${status.permissions.length ? `\n${status.permissions.join(", ")}` : ""}\nregistro ${status.registryVersion} · schema ${status.schemaVersion} · jogo ${status.gameVersion} · commit ${status.commit.slice(0, 7)}`
    : accessText

  const renderModuleRow = (m: ModuleDef) => {
    const active = view === "module" && moduleId === m.id
    const locked = m.status === "LOCKED"
    return (
      <div key={m.id}>
        <button
          type="button"
          data-testid={`dbg-nav-${m.id}`}
          aria-expanded={active}
          onClick={() => onNavClick(m)}
          title={`${m.name}${locked ? ` — bloqueado até a Sprint ${m.responsibleSprint}` : m.status === "PARTIAL" ? " — parcial" : ""}`}
          className={`group flex w-full items-center gap-1.5 rounded px-1.5 py-[3px] text-left text-[10.5px] ${active ? "bg-amber-500/10 text-foreground" : locked ? "text-muted-foreground/80 hover:bg-white/[0.04]" : "text-foreground/90 hover:bg-white/[0.05]"}`}
        >
          {locked ? <Lock className="size-2.5 shrink-0 text-muted-foreground/70" /> : <span className={`size-1.5 shrink-0 rounded-full ${active ? "bg-amber-400" : m.status === "PARTIAL" ? "bg-sky-400/70" : "bg-emerald-400/70"}`} />}
          <span className="truncate">{displayName(m)}</span>
          {locked ? <span className="ml-auto shrink-0 font-mono text-[9px] text-muted-foreground/60">S{m.responsibleSprint}</span> : m.status === "PARTIAL" ? <span className="ml-auto shrink-0 text-[9px] text-sky-300/70">parcial</span> : null}
        </button>
        {active ? <ModuleView mod={m} api={api} pick={pick} onPick={setPick} /> : null}
      </div>
    )
  }

  const renderGroup = (g: NavGroup) => (
    <NavGroupBlock key={g.group.id} group={g.group} count={g.modules.length} expanded={expanded.has(g.group.id)} onToggle={() => toggleGroup(g.group.id)}>
      {g.modules.map(renderModuleRow)}
    </NavGroupBlock>
  )

  if (minimized) {
    return (
      <div
        className="pointer-events-auto fixed z-[100] flex h-8 cursor-grab touch-none select-none items-center gap-1.5 rounded-lg border border-white/10 bg-[#101826]/95 pl-2 pr-1 text-[11px] shadow-2xl backdrop-blur-xl active:cursor-grabbing"
        style={{ left: Math.max(MARGIN, geom.x + geom.w - Math.min(geom.w, 320)), top: geom.y, width: Math.min(geom.w, 320) }}
        data-testid="dbg-minimized"
        {...dragHandlers("move")}
      >
        <Wrench className="size-3.5 shrink-0 text-amber-400" />
        <span className="font-semibold">DebugTools</span>
        <span className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">{sb ? `${sb.name} · ${sb.sim.label}` : ""}</span>
        <IconButton title="Restaurar painel" onClick={() => setMinimized(false)}>
          <Maximize2 className="size-3" />
        </IconButton>
        <IconButton title="Fechar DebugTools (F4)" onClick={onClose}>
          <X className="size-3.5" />
        </IconButton>
      </div>
    )
  }

  const showTree = !query.trim() && view === "module"

  return (
    <div className="pointer-events-none fixed inset-0 z-[99]">
      <section
        aria-label="DebugTools"
        data-testid="debugtools-panel"
        style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
        // Rolagem dentro do painel não chega ao jogo (zoom/órbita da câmera).
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute flex flex-col overflow-hidden overscroll-contain rounded-xl border border-white/10 bg-[#0f1724]/95 text-foreground shadow-[0_18px_50px_-12px_rgba(0,0,0,0.7)] ring-1 ring-black/40 backdrop-blur-xl"
      >
        {/* Cabeçalho fixo: arrastar move a janela; duplo clique maximiza/restaura. */}
        <header
          className="flex h-9 shrink-0 cursor-grab touch-none select-none items-center gap-1.5 border-b border-white/[0.07] bg-white/[0.02] pl-2.5 pr-1 active:cursor-grabbing"
          onDoubleClick={(e) => {
            if (!(e.target as HTMLElement).closest("button")) setMaximized((v) => !v)
          }}
          {...dragHandlers("move")}
        >
          <Wrench className="size-3.5 shrink-0 text-amber-400" />
          <span className="text-[11.5px] font-semibold tracking-wide">DebugTools</span>
          <span data-testid="dbg-access" title={accessTitle} className={`flex items-center ${status?.authorized ? "text-emerald-400" : status ? "text-red-400" : "text-muted-foreground"}`}>
            {status?.authorized ? <ShieldCheck className="size-3.5" /> : status ? <ShieldOff className="size-3.5" /> : <span className="size-1.5 animate-pulse rounded-full bg-current" />}
            <span className="sr-only">{accessText}</span>
          </span>
          <span className="flex-1" />
          <IconButton title="Minimizar" onClick={() => setMinimized(true)}>
            <Minus className="size-3.5" />
          </IconButton>
          <IconButton title={maximized ? "Restaurar tamanho" : "Maximizar"} onClick={() => setMaximized((v) => !v)}>
            {maximized ? <Minimize2 className="size-3" /> : <Maximize2 className="size-3" />}
          </IconButton>
          <IconButton title="Fechar DebugTools (F4)" onClick={onClose}>
            <X className="size-3.5" />
          </IconButton>
        </header>

        {/* Barra fixa: busca, favoritos, recolher tudo, resumo do cenário.
            Limitada a 55% da janela (normal, maximizada ou redimensionada): o
            detalhe do resumo rola por dentro em vez de empurrar o conteúdo
            para fora da área visível (prompt 13 — lista longa de integridade). */}
        <div className="relative z-[2] flex max-h-[55%] min-h-0 shrink-0 flex-col space-y-1 border-b border-white/[0.07] bg-[#0f1724] px-2 py-1.5" data-testid="dbg-topbar">
          <div className="flex shrink-0 items-center gap-1">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-1.5 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
              <input
                aria-label="Busca global do DebugTools"
                placeholder="Buscar módulo, comando, parâmetro…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-6 w-full rounded border border-white/10 bg-black/30 pl-5 pr-5 text-[10.5px] outline-none placeholder:text-muted-foreground/60 focus:border-amber-400/60"
              />
              {query ? (
                <button type="button" aria-label="Limpar busca" title="Limpar busca" onClick={() => setQuery("")} className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="size-3" />
                </button>
              ) : null}
            </div>
            <button
              type="button"
              title={view === "favorites" ? "Voltar às categorias" : "Favoritos"}
              aria-pressed={view === "favorites"}
              onClick={() => setView((v) => (v === "favorites" ? "module" : "favorites"))}
              className={`flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] ${view === "favorites" ? "border-amber-500/50 bg-amber-500/10 text-amber-300" : "border-white/10 text-muted-foreground hover:text-foreground"}`}
            >
              <Star className={`size-3 ${view === "favorites" ? "fill-amber-400 text-amber-400" : ""}`} />
              {api.favorites.length}
            </button>
            <IconButton title="Recolher todas as categorias" onClick={() => setExpanded(new Set())}>
              <ChevronsDownUp className="size-3.5" />
            </IconButton>
          </div>
          <StateSummary api={api} />
        </div>

        {status && !status.authorized ? (
          <div
            className="mx-2 mt-1.5 flex shrink-0 items-center gap-1.5 rounded border border-red-500/30 bg-red-500/10 px-1.5 py-1 text-[10px] text-red-200"
            data-testid="dbg-access-denied"
            title={`${status.enabled ? "O DebugTools está ativo neste servidor, mas sua conta não está na lista de autorizados (DEBUGTOOLS_ALLOWED_UIDS)." : "O DebugTools está desativado neste servidor (DEBUGTOOLS_ENABLED)."}\nVocê pode navegar pelo registro (somente leitura); nenhum comando será aceito.\nuid: ${status.uid}`}
          >
            <ShieldAlert className="size-3.5 shrink-0 text-red-400" />
            <span className="truncate">{status.enabled ? "Conta não autorizada neste servidor" : "DebugTools desativado neste servidor"} — somente leitura</span>
          </div>
        ) : null}
        {api.statusError ? <div className="mx-2 mt-1.5 shrink-0 rounded bg-red-500/10 px-1.5 py-1 text-[10px] text-red-300">{api.statusError}</div> : null}

        {/* Conteúdo rolável. A árvore fica sempre montada (oculta durante busca/favoritos). */}
        <nav aria-label="Categorias do DebugTools" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-1 [scrollbar-color:rgba(255,255,255,0.15)_transparent] [scrollbar-width:thin]">
          {query.trim() ? (
            <div className="pt-1">
              <SearchResults hits={hits} onOpen={openHit} />
            </div>
          ) : null}
          {!query.trim() && view === "favorites" ? (
            <div className="space-y-px py-1" data-testid="dbg-favorites">
              {api.favorites.length === 0 ? <div className="px-1 text-[10px] text-muted-foreground">Marque comandos com ★ para acessá-los aqui.</div> : null}
              {api.favorites
                .map((id) => COMMAND_BY_ID.get(id))
                .filter((d): d is CommandDef => Boolean(d))
                .map((def) => (
                  <CommandForm
                    key={def.id}
                    def={def}
                    favorite
                    onToggleFavorite={() => api.toggleFavorite(def.id)}
                    disabled={api.busy || Boolean(disabledReasonFor(def, api))}
                    disabledReason={disabledReasonFor(def, api)}
                    onRun={(args) => api.execute(def.id, args)}
                  />
                ))}
            </div>
          ) : null}
          <div hidden={!showTree} className="space-y-px pt-1">
            {MAIN_GROUPS.map((group) => {
              const available = tree.available.find((g) => g.group.id === group.id)
              if (available) return renderGroup(available)
              const future = tree.future.find((g) => g.group.id === group.id)
              if (!future) return null
              // Grupo sem nada disponível ainda: aparece discreto e aponta para "Funcionalidades futuras".
              return (
                <NavGroupBlock key={group.id} group={group} count={future.modules.length} expanded={expanded.has(group.id)} onToggle={() => toggleGroup(group.id)} muted badge={<Lock className="size-2.5 shrink-0 text-muted-foreground/60" />}>
                  <button
                    type="button"
                    onClick={() => setExpanded((cur) => new Set(cur).add(FUTURE_GROUP.id))}
                    className="flex w-full items-center gap-1.5 rounded px-1.5 py-[3px] text-left text-[10px] text-muted-foreground hover:bg-white/[0.04]"
                  >
                    <Lock className="size-2.5 shrink-0" />
                    {future.modules.length} módulos previstos ({future.modules.map((m) => `S${m.responsibleSprint}`).join(", ")}) — ver Funcionalidades futuras
                  </button>
                </NavGroupBlock>
              )
            })}
            <div className="my-1 border-t border-white/[0.06]" />
            <NavGroupBlock group={FUTURE_GROUP} count={tree.futureCount} expanded={expanded.has(FUTURE_GROUP.id)} onToggle={() => toggleGroup(FUTURE_GROUP.id)} muted>
              {tree.future.map((g) => (
                <div key={g.group.id} className="mt-0.5">
                  <div className="px-1.5 pt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground/60">{UI_GROUPS.find((u) => u.id === g.group.id)?.label ?? g.group.label}</div>
                  {g.modules.map(renderModuleRow)}
                </div>
              ))}
            </NavGroupBlock>
          </div>
        </nav>

        {/* Área inferior recolhível: histórico + console. */}
        <div className="shrink-0 border-t border-white/[0.07] px-1.5 py-1">
          <HistoryConsole api={api} tab={historyTab} onTabChange={setHistoryTab} open={historyOpen} onOpenChange={setHistoryOpen} />
        </div>

        {/* Rodapé fixo: atalhos com tooltip. */}
        <footer className="relative flex h-8 shrink-0 items-center gap-0.5 border-t border-white/[0.07] bg-white/[0.02] px-1.5">
          <IconButton title="Snapshots" onClick={() => openModule("debug.snapshots")} active={view === "module" && moduleId === "debug.snapshots"}>
            <Camera className="size-3.5" />
          </IconButton>
          <IconButton title={`Desfazer${sb ? ` (${sb.undoDepth})` : ""}`} disabled={!sb?.undoDepth || api.busy} onClick={() => void api.execute("history.undo", {})}>
            <Undo2 className="size-3.5" />
          </IconButton>
          <IconButton title={`Refazer${sb ? ` (${sb.redoDepth})` : ""}`} disabled={!sb?.redoDepth || api.busy} onClick={() => void api.execute("history.redo", {})}>
            <Redo2 className="size-3.5" />
          </IconButton>
          <span className="mx-0.5 h-4 w-px bg-white/10" />
          <IconButton title="Importar (abre Presets, importar e exportar)" onClick={() => openModule("debug.scenarios")}>
            <Upload className="size-3.5" />
          </IconButton>
          <IconButton
            title="Exportar cenário (JSON B)"
            disabled={!sb}
            onClick={async () => {
              const scenario = await api.exportScenario()
              if (scenario) downloadJson(`polycity-scenario-${stamp()}.json`, scenario)
            }}
          >
            <Download className="size-3.5" />
          </IconButton>
          <span className="mx-0.5 h-4 w-px bg-white/10" />
          <IconButton title="Histórico do cenário" active={historyOpen && historyTab === "history"} onClick={() => toggleHistory("history")}>
            <History className="size-3.5" />
          </IconButton>
          <IconButton title="Console" active={historyOpen && historyTab === "console"} onClick={() => toggleHistory("console")}>
            <Terminal className="size-3.5" />
          </IconButton>
          <span className="ml-auto pr-3 font-mono text-[9px] text-muted-foreground/60" title="F3 = monitoramento · F4 = DebugTools · arraste o cabeçalho para mover e os cantos inferiores para redimensionar">
            F4
          </span>
          {!maximized ? (
            <>
              <span aria-hidden className="absolute bottom-0 left-0 size-3 cursor-nesw-resize touch-none" {...dragHandlers("resize-sw")} />
              <span aria-hidden title="Redimensionar" className="absolute bottom-0 right-0 size-3 cursor-nwse-resize touch-none bg-[linear-gradient(135deg,transparent_55%,rgba(255,255,255,0.25)_55%,rgba(255,255,255,0.25)_65%,transparent_65%,transparent_75%,rgba(255,255,255,0.25)_75%,rgba(255,255,255,0.25)_85%,transparent_85%)]" {...dragHandlers("resize-se")} />
            </>
          ) : null}
        </footer>
      </section>
    </div>
  )
}
