"use client"

import { useEffect, useMemo, useState, useSyncExternalStore } from "react"
import { Lock, Maximize2, Minimize2, Search, ShieldAlert, Star, Wrench, X } from "lucide-react"

import { COMMAND_BY_ID, EVENTS, MODULE_BY_ID, SCENARIO_PRESETS, commandsOf, modulesByCategory, searchRegistry, type SearchHit } from "@/lib/debug/registry"
import type { CommandDef, ModuleDef } from "@/lib/debug/types"
import { getVisualClockOverride, resetVisualClock, subscribeVisualClock, visualClockLabel } from "@/lib/debug/visualClock"
import { CommandForm } from "./CommandForm"
import {
  BalancingPanel,
  EntityInspector,
  HistoryConsole,
  ModuleHeader,
  RegressionPanel,
  RenderingMetrics,
  SandboxManager,
  ScenarioPanel,
  SearchResults,
  SnapshotsPanel,
  StateSummary,
  StatusBadge,
} from "./panels"
import { useDebugTools, type DebugToolsApi } from "./useDebugTools"

// ---------------------------------------------------------------------------
// DebugTools (F4) — Sprint 02.1. God Mode / Simulation Control Center /
// Runtime Editor. O F3 (DevTools, monitoramento) continua independente; os
// dois podem ficar abertos ao mesmo tempo.
//
// O painel NÃO decide permissões: tudo vem do servidor (GET /api/debug). Com
// DebugTools desativado no servidor, o painel só informa isso. Os comandos
// atingem exclusivamente cenários experimentais (debugSandboxes/).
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
    <div className="pointer-events-auto fixed left-1/2 top-2 z-[101] flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-500/50 bg-card/95 px-3 py-1 text-[10px] font-semibold text-amber-300 shadow-xl" data-testid="dbg-visual-clock-indicator">
      Relógio visual ({visualClockLabel()}) — só aparência; servidor e caixa inalterados
      <button type="button" onClick={resetVisualClock} className="rounded bg-secondary px-1.5 py-0.5 text-[9px] text-foreground">
        Voltar ao real
      </button>
    </div>
  )
}

const SPECIAL_COMMANDS = new Set(["snapshot.create", "snapshot.restore", "snapshot.delete", "history.undo", "history.redo", "scenario.import", "regression.run", "balance.applyPatch", "sandbox.create"])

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
          <div className="rounded-lg border border-border/50 bg-background/30 p-2 text-[10px]">
            <div className="mb-1 font-bold uppercase tracking-wide text-muted-foreground">Presets (comandos reais)</div>
            {SCENARIO_PRESETS.map((p) => (
              <div key={p.id} className="py-0.5">
                <span className="font-semibold">{p.name}</span> — {p.description}{" "}
                <span className="font-mono text-muted-foreground">[{p.steps.map((s) => s.command).join(" → ")}]</span>
              </div>
            ))}
          </div>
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
          className="w-full rounded-md border border-border/60 px-2 py-1 text-[10px] font-semibold hover:bg-secondary"
          onClick={() => void api.execute("visual.setClock", { mode: "fixed", hour: api.sandbox?.state.clock.hour ?? 18, minute: api.sandbox?.state.clock.minute ?? 0 })}
        >
          Aplicar ao céu o horário do cenário ({api.sandbox.sim.label})
        </button>
      ) : null
    case "debug.events":
      return (
        <div className="rounded-lg border border-border/50 bg-background/30 p-2 text-[10px]">
          <div className="mb-1 font-bold uppercase tracking-wide text-muted-foreground">Eventos</div>
          {EVENTS.map((e) => (
            <div key={e.id} className={`py-0.5 ${e.status === "LOCKED" ? "text-muted-foreground" : ""}`}>
              {e.status === "LOCKED" ? <Lock className="mr-1 inline size-2.5" /> : null}
              <span className="font-semibold">{e.name}</span> — {e.status === "LOCKED" ? `bloqueado (Sprint ${e.plannedSprint})` : e.effect}
            </div>
          ))}
        </div>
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

function ModuleView({ mod, api, pick, onPick }: { mod: ModuleDef; api: DebugToolsApi; pick: { command: string; args: Record<string, unknown> } | null; onPick: (p: { command: string; args: Record<string, unknown> }) => void }) {
  const commands = commandsOf(mod.id).filter((c) => !SPECIAL_COMMANDS.has(c.id))
  return (
    <div className="space-y-2" data-testid={`dbg-module-${mod.id}`}>
      <ModuleHeader mod={mod} />
      {mod.status === "LOCKED" ? (
        <div className="flex items-start gap-2 rounded-lg border border-dashed border-border/60 p-2 text-[10px] text-muted-foreground" data-testid="dbg-locked-module">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          Funcionalidade ainda não implementada no jogo. Nenhum controle é exibido até a sprint responsável ser aprovada — o servidor recusa qualquer comando deste módulo.
        </div>
      ) : (
        <>
          <ModuleSpecial mod={mod} api={api} onPick={onPick} />
          {pick && COMMAND_BY_ID.get(pick.command) ? (
            <CommandForm
              key={`${pick.command}-${JSON.stringify(pick.args)}`}
              def={COMMAND_BY_ID.get(pick.command)!}
              preset={pick.args}
              favorite={api.favorites.includes(pick.command)}
              onToggleFavorite={() => api.toggleFavorite(pick.command)}
              disabled={api.busy || Boolean(disabledReasonFor(COMMAND_BY_ID.get(pick.command)!, api))}
              disabledReason={disabledReasonFor(COMMAND_BY_ID.get(pick.command)!, api)}
              onRun={(args) => api.execute(pick.command, args)}
            />
          ) : null}
          {commands.map((def) => (
            <CommandForm
              key={def.id}
              def={def}
              favorite={api.favorites.includes(def.id)}
              onToggleFavorite={() => api.toggleFavorite(def.id)}
              disabled={api.busy || Boolean(disabledReasonFor(def, api))}
              disabledReason={disabledReasonFor(def, api)}
              onRun={(args) => api.execute(def.id, args)}
            />
          ))}
        </>
      )}
    </div>
  )
}

export function DebugToolsPanel({ onClose }: { onClose: () => void }) {
  const api = useDebugTools(true)
  const [minimized, setMinimized] = useState(false)
  const [wide, setWide] = useState(false)
  const [query, setQuery] = useState("")
  const [moduleId, setModuleId] = useState<string>("debug.sandboxes")
  const [view, setView] = useState<"module" | "favorites">("module")
  const [pick, setPick] = useState<{ command: string; args: Record<string, unknown> } | null>(null)
  const groups = useMemo(() => modulesByCategory(), [])
  const hits = useMemo(() => searchRegistry(query), [query])
  const mod = MODULE_BY_ID.get(moduleId) ?? groups[0].modules[0]

  const openHit = (hit: SearchHit) => {
    setModuleId(hit.moduleId)
    setView("module")
    setQuery("")
    setPick(hit.kind === "command" ? { command: hit.id, args: {} } : null)
  }

  const status = api.status

  if (minimized) {
    return (
      <div className="pointer-events-auto fixed bottom-16 right-4 z-[100] flex items-center gap-2 rounded-xl border border-amber-500/50 bg-card/95 px-3 py-2 text-xs shadow-2xl" data-testid="dbg-minimized">
        <Wrench className="size-3.5 text-amber-400" />
        DebugTools {api.sandbox ? `· ${api.sandbox.name} · ${api.sandbox.sim.label}` : ""}
        <button type="button" title="Restaurar painel" onClick={() => setMinimized(false)} className="rounded p-1 hover:bg-secondary">
          <Maximize2 className="size-3.5" />
        </button>
        <button type="button" title="Fechar DebugTools (F4)" onClick={onClose} className="rounded p-1 hover:bg-secondary">
          <X className="size-3.5" />
        </button>
      </div>
    )
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[99]">
      <section
        aria-label="DebugTools"
        data-testid="debugtools-panel"
        className={`pointer-events-auto absolute left-4 top-4 flex max-h-[calc(100vh-2rem)] min-h-[320px] min-w-[560px] max-w-[calc(100vw-2rem)] resize flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-card/95 shadow-2xl backdrop-blur-xl ${wide ? "h-[calc(100vh-2rem)] w-[min(1100px,calc(100vw-2rem))]" : "h-[620px] w-[760px]"}`}
      >
        <header className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-amber-500/15">
              <Wrench className="size-4 text-amber-400" />
            </div>
            <div>
              <div className="text-xs font-bold tracking-wide">POLYCITY DEBUGTOOLS</div>
              <div className="text-[9px] text-muted-foreground">
                God Mode · Simulation Control Center · Runtime Editor · registro {status?.registryVersion ?? "…"} · commit {(status?.commit ?? "…").slice(0, 7)}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${status?.authorized ? "bg-emerald-500/15 text-emerald-300" : "bg-destructive/15 text-destructive"}`} data-testid="dbg-access">
              {status ? (status.authorized ? `autorizado · ${status.permissions.length} permissões` : status.enabled ? "não autorizado" : "desativado no servidor") : "verificando…"}
            </span>
            <button type="button" title={wide ? "Tamanho normal" : "Expandir"} onClick={() => setWide((v) => !v)} className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary">
              <Maximize2 className="size-3.5" />
            </button>
            <button type="button" title="Minimizar" onClick={() => setMinimized(true)} className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary">
              <Minimize2 className="size-3.5" />
            </button>
            <button type="button" title="Fechar DebugTools (F4)" onClick={onClose} className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary">
              <X className="size-3.5" />
            </button>
          </div>
        </header>

        {status && !status.authorized ? (
          <div className="m-2 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-[10px]" data-testid="dbg-access-denied">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div>
              {status.enabled
                ? "O DebugTools está ativo neste servidor, mas sua conta não está na lista de autorizados (DEBUGTOOLS_ALLOWED_UIDS). Você pode navegar pelo registro (somente leitura); nenhum comando será aceito."
                : "O DebugTools está desativado neste servidor (DEBUGTOOLS_ENABLED). Você pode navegar pelo registro; nenhum comando será aceito."}
              <div className="mt-0.5 font-mono text-muted-foreground">uid: {status.uid}</div>
            </div>
          </div>
        ) : null}
        {api.statusError ? <div className="m-2 rounded bg-destructive/10 p-1.5 text-[10px] text-destructive">{api.statusError}</div> : null}

        <div className="flex min-h-0 flex-1">
          <nav aria-label="Categorias do DebugTools" className="flex w-52 shrink-0 flex-col border-r border-border/60">
            <div className="relative p-2">
              <Search className="absolute left-3.5 top-3.5 size-3 text-muted-foreground" />
              <input aria-label="Busca global do DebugTools" placeholder="Buscar módulos, comandos, parâmetros…" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full rounded-md border border-border/60 bg-background/60 py-1 pl-6 pr-1.5 text-[10px]" />
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-1 pb-2">
              {query.trim() ? (
                <SearchResults hits={hits} onOpen={openHit} />
              ) : (
                <>
                  <button type="button" onClick={() => setView("favorites")} className={`flex w-full items-center gap-1 rounded px-1.5 py-1 text-[10px] font-semibold ${view === "favorites" ? "bg-primary/15" : "hover:bg-secondary"}`}>
                    <Star className="size-3 text-amber-400" /> Favoritos ({api.favorites.length})
                  </button>
                  {groups.map((g) => (
                    <div key={g.category} className="mt-1.5">
                      <div className="px-1.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">{g.category}</div>
                      {g.modules.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          data-testid={`dbg-nav-${m.id}`}
                          onClick={() => {
                            setModuleId(m.id)
                            setView("module")
                            setPick(null)
                          }}
                          className={`flex w-full items-center justify-between gap-1 rounded px-1.5 py-0.5 text-left text-[10px] ${view === "module" && moduleId === m.id ? "bg-primary/15 text-foreground" : m.status === "LOCKED" ? "text-muted-foreground hover:bg-secondary" : "hover:bg-secondary"}`}
                        >
                          <span className="truncate">
                            {m.status === "LOCKED" ? <Lock className="mr-1 inline size-2.5" /> : null}
                            {m.name}
                          </span>
                          {m.status === "LOCKED" ? <span className="shrink-0 text-[9px]">S{m.responsibleSprint}</span> : m.status === "PARTIAL" ? <span className="shrink-0 text-[9px] text-sky-300">◐</span> : null}
                        </button>
                      ))}
                    </div>
                  ))}
                </>
              )}
            </div>
          </nav>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-2 overflow-auto p-2">
              <StateSummary api={api} />
              {view === "favorites" ? (
                <div className="space-y-2" data-testid="dbg-favorites">
                  {api.favorites.length === 0 ? <div className="text-[10px] text-muted-foreground">Marque comandos com ★ para acessá-los aqui.</div> : null}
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
              ) : (
                <ModuleView mod={mod} api={api} pick={pick} onPick={setPick} />
              )}
            </div>
            <div className="border-t border-border/60 p-2">
              <HistoryConsole api={api} />
            </div>
          </div>
        </div>
        <footer className="flex items-center justify-between border-t border-border/60 px-3 py-1 text-[9px] text-muted-foreground">
          <span>
            <StatusBadge status="IMPLEMENTED" /> <StatusBadge status="PARTIAL" /> <StatusBadge status="LOCKED" /> · F3 = monitoramento · F4 = DebugTools
          </span>
          <span>Arraste o canto inferior direito para redimensionar</span>
        </footer>
      </section>
    </div>
  )
}
