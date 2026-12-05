"use client"

import {
  useEffect,
  useState,
  useSyncExternalStore,
} from "react"

import {
  Activity,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Gauge,
  Image as ImageIcon,
  EyeOff,
  Snowflake,
  RotateCcw,
  X,
} from "lucide-react"

import {
  formatBytes,
  formatCount,
  formatMs,
  getPerformanceSnapshot,
  getServerPerformanceSnapshot,
  PUBLISH_INTERVAL_MS,
  resetPerformanceStats,
  subscribePerformance,
} from "@/lib/game/performance/performance"
import {
  FREEZE_THRESHOLD_MS,
  HITCH_THRESHOLD_MS,
  TRACKER_REVISION,
  type FreezeEvent,
  type SampleStatus,
} from "@/lib/game/performance/tracker"

function Metric({
  label,
  value,
  danger = false,
}: {
  label: string
  value: string
  danger?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <span className="text-[11px] text-muted-foreground">
        {label}
      </span>

      <span
        className={
          danger
            ? "font-mono text-[11px] font-semibold text-destructive"
            : "font-mono text-[11px] font-semibold text-foreground"
        }
      >
        {value}
      </span>
    </div>
  )
}

function Section({
  title,
  icon,
  children,
}: {
  title: string
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="border-t border-border/60 pt-2">
      <div className="mb-1.5 flex items-center gap-1.5">
        <span className="text-primary">
          {icon}
        </span>

        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          {title}
        </span>
      </div>

      {children}
    </section>
  )
}

function PerformanceValue({
  fps,
}: {
  fps: number | null
}) {
  const rounded =
    fps !== null && Number.isFinite(fps)
      ? Math.round(fps)
      : null

  const danger = rounded !== null && rounded < 30
  const warning =
    rounded !== null &&
    rounded >= 30 &&
    rounded < 50

  return (
    <div className="flex items-end gap-1.5">
      <span
        data-testid="devtools-fps"
        className={
          danger
            ? "font-mono text-2xl font-bold text-destructive"
            : warning
              ? "font-mono text-2xl font-bold text-accent"
              : "font-mono text-2xl font-bold text-primary"
        }
      >
        {rounded ?? "—"}
      </span>

      <span className="mb-0.5 text-[10px] text-muted-foreground">
        FPS
      </span>
    </div>
  )
}

const STATUS_TEXT: Record<SampleStatus, string> = {
  OK: "Amostrando quadros",
  WAITING: "Aguardando o primeiro quadro",
  NO_SAMPLES: "Sem quadros desde a última leitura",
  HIDDEN: "Aba em segundo plano (quadros suspensos)",
}

function ago(ms: number) {
  if (ms < 1000) return `${Math.round(ms)} ms atrás`
  if (ms < 60_000) return `${Math.round(ms / 1000)} s atrás`
  return `${Math.round(ms / 60_000)} min atrás`
}

function freezeCause(event: FreezeEvent) {
  const parts: string[] = []
  if (event.programsDelta > 0) parts.push(`+${event.programsDelta} shader${event.programsDelta > 1 ? "s" : ""}`)
  parts.push(event.longTask ? `long task ${event.longTaskMs} ms` : "sem long task")
  if (event.stateUpdateLabel) parts.push(`estado: ${event.stateUpdateLabel}`)
  return parts.join(" · ")
}
export function DevTools() {
  const [open, setOpen] =
    useState(false)

  useEffect(() => {
    function handleKeyDown(
      event: KeyboardEvent,
    ) {
      if (
        event.key === "F3"
      ) {
        event.preventDefault()

        setOpen(
          (current) =>
            !current,
        )
      }
    }

    window.addEventListener(
      "keydown",
      handleKeyDown,
    )

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown,
      )
    }
  }, [])

  if (!open) {
    return (
      <button
        type="button"
        onClick={() =>
          setOpen(true)
        }
        className="pointer-events-auto fixed bottom-4 right-4 z-[100] flex items-center gap-2 rounded-xl border border-border/70 bg-card/95 px-3 py-2 text-xs font-semibold text-foreground shadow-2xl backdrop-blur-md transition hover:bg-secondary"
        title="Abrir DevTools (F3)"
      >
        <Activity className="size-3.5 text-primary" />

        DevTools

        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
          F3
        </span>
      </button>
    )
  }

  // Só o painel aberto assina o monitor: fechado, nenhum snapshot é
  // calculado (custo zero além do registro O(1) por quadro).
  return <DevToolsPanel onClose={() => setOpen(false)} />
}

export function DevToolsPanel({ onClose }: { onClose: () => void }) {
  const snapshot =
    useSyncExternalStore(
      subscribePerformance,
      getPerformanceSnapshot,
      getServerPerformanceSnapshot,
    )

  const [expanded, setExpanded] =
    useState(true)

  const t = snapshot.tracker
  const renderer = t?.renderer ?? null
  const status: SampleStatus = t?.status ?? "WAITING"
  const recentFreezes = t ? [...t.freezes].reverse().slice(0, 5) : []
  const recentSuspensions = t ? [...t.suspensions].reverse().slice(0, 3) : []
  const recentLongTasks = t ? [...t.longTasks].reverse().slice(0, 5) : []

  return (
    <div className="pointer-events-none fixed inset-0 z-[100]">
      <div className="pointer-events-auto absolute bottom-4 right-4 w-[330px] overflow-hidden rounded-2xl border border-border/70 bg-card/95 shadow-2xl backdrop-blur-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/60 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-primary/15">
              <Gauge className="size-4 text-primary" />
            </div>

            <div>
              <div className="text-xs font-bold tracking-wide text-foreground">
                POLYCITY DEVTOOLS
              </div>

              <div className="text-[9px] text-muted-foreground">
                Performance Monitor
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                resetPerformanceStats()
              }
              className="rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              title="Resetar métricas"
            >
              <RotateCcw className="size-3.5" />
            </button>

            <button
              type="button"
              onClick={() =>
                setExpanded(
                  (current) =>
                    !current,
                )
              }
              className="rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              title={
                expanded
                  ? "Recolher"
                  : "Expandir"
              }
            >
              {expanded ? (
                <ChevronDown className="size-3.5" />
              ) : (
                <ChevronUp className="size-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              title="Fechar DevTools (F3)"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {expanded && (
          <div className="max-h-[calc(100svh-120px)] space-y-3 overflow-y-auto p-3">
            {/* FPS */}
            <div className="flex items-center justify-between rounded-xl bg-background/50 px-3 py-2">
              <div>
                <div className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  Render
                </div>

                <div
                  data-testid="devtools-status"
                  className={
                    status === "OK"
                      ? "mt-0.5 text-[10px] text-muted-foreground"
                      : "mt-0.5 text-[10px] font-semibold text-accent"
                  }
                >
                  {STATUS_TEXT[status]}
                  {t?.ongoingFreezeMs != null && ` · parado há ${formatMs(t.ongoingFreezeMs)}`}
                </div>
              </div>

              <PerformanceValue fps={t?.fps ?? null} />
            </div>

            <Section
              title="FPS (últimos 60 s)"
              icon={
                <Activity className="size-3" />
              }
            >
              <Metric label="Mínimo" value={formatCount(t?.fpsMin ?? null)} danger={(t?.fpsMin ?? 60) < 30} />
              <Metric label="Médio" value={formatCount(t?.fpsAvg ?? null, 1)} />
              <Metric label="Máximo" value={formatCount(t?.fpsMax ?? null)} />
            </Section>

            <Section
              title="Frame"
              icon={
                <Activity className="size-3" />
              }
            >
              <Metric label="Frame time (atual)" value={formatMs(t?.frameTime ?? null)} danger={(t?.frameTime ?? 0) > 33.3} />
              <Metric label="p95 (60 s)" value={formatMs(t?.frameP95 ?? null)} danger={(t?.frameP95 ?? 0) > 33.3} />
              <Metric label="p99 (60 s)" value={formatMs(t?.frameP99 ?? null)} danger={(t?.frameP99 ?? 0) > HITCH_THRESHOLD_MS} />
              <Metric label="Frame máximo (60 s)" value={formatMs(t?.frameMax60s ?? null)} danger={(t?.frameMax60s ?? 0) > HITCH_THRESHOLD_MS} />
              <Metric label={`Engasgos ≥ ${HITCH_THRESHOLD_MS} ms (60 s)`} value={`${t?.hitches60s ?? 0} de ${t?.frames60s ?? 0}`} danger={(t?.hitches60s ?? 0) > 0} />
            </Section>

            <Section
              title={`Congelamentos ≥ ${FREEZE_THRESHOLD_MS} ms (desde o reset)`}
              icon={
                <Snowflake className="size-3" />
              }
            >
              <Metric label="Quantidade" value={String(t?.freezeCount ?? 0)} danger={(t?.freezeCount ?? 0) > 0} />
              <Metric label="Duração total" value={formatMs(t?.freezeTotalMs ?? 0)} />
              <Metric label="Pior" value={formatMs(t?.freezeWorstMs ?? 0)} danger={(t?.freezeWorstMs ?? 0) > 0} />
              {recentFreezes.length > 0 && (
                <ul data-testid="devtools-freezes" className="mt-1 space-y-1">
                  {recentFreezes.map((event) => (
                    <li key={event.startedAt} className="rounded-md bg-background/50 px-2 py-1 text-[10px] leading-tight">
                      <span className="font-mono font-semibold text-destructive">{formatMs(event.duration)}</span>
                      <span className="text-muted-foreground"> · {ago(snapshot.timestamp - event.startedAt)}</span>
                      <div className="text-muted-foreground">{freezeCause(event)}</div>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section
              title="Renderização suspensa (aba oculta)"
              icon={
                <EyeOff className="size-3" />
              }
            >
              <Metric label="Suspensões" value={String(t?.suspensionCount ?? 0)} />
              <Metric label="Tempo suspenso" value={formatMs(t?.suspensionTotalMs ?? 0)} />
              {recentSuspensions.length > 0 && (
                <ul data-testid="devtools-suspensions" className="mt-1 space-y-0.5">
                  {recentSuspensions.map((event) => (
                    <li key={event.startedAt} className="flex justify-between text-[10px] text-muted-foreground">
                      <span>{ago(snapshot.timestamp - event.startedAt)} · fora das estatísticas</span>
                      <span className="font-mono">{formatMs(event.duration)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            {/* Three.js */}
            <Section
              title="Three.js (total por quadro)"
              icon={
                <Gauge className="size-3" />
              }
            >
              <Metric
                label="Draw calls"
                value={renderer ? String(renderer.calls) : "—"}
                danger={(renderer?.calls ?? 0) > 500}
              />

              <Metric
                label="Triangles"
                value={formatCount(renderer?.triangles ?? null)}
              />

              <Metric
                label="Geometries"
                value={formatCount(renderer?.geometries ?? null)}
              />

              <Metric
                label="Textures"
                value={formatCount(renderer?.textures ?? null)}
              />

              <Metric
                label="Programs"
                value={formatCount(renderer?.programs ?? null)}
              />

              <Metric
                label="Shaders compilados (desde o reset)"
                value={String(t?.programCompilations ?? 0)}
              />
            </Section>

            {/* Memory */}
            <Section
              title="Memória"
              icon={
                <Database className="size-3" />
              }
            >
              <Metric
                label="JS Heap usado"
                value={formatBytes(
                  snapshot.jsHeapUsed,
                )}
              />

              <Metric
                label="JS Heap pico"
                value={formatBytes(
                  snapshot.jsHeapPeak,
                )}
              />

              <Metric
                label="JS Heap total"
                value={formatBytes(
                  snapshot.jsHeapTotal,
                )}
              />

              <Metric
                label="JS Heap limite"
                value={formatBytes(
                  snapshot.jsHeapLimit,
                )}
              />
            </Section>

            {/* Loading */}
            <Section
              title="Loading"
              icon={
                <ImageIcon className="size-3" />
              }
            >
              <Metric
                label="Recursos"
                value={String(
                  snapshot.resources
                    .total,
                )}
              />

              <Metric
                label="Scripts"
                value={`${snapshot.resources.scripts} · ${formatMs(
                  snapshot.resources
                    .scriptTime,
                )}`}
              />

              <Metric
                label="Imagens / texturas"
                value={`${snapshot.resources.images} · ${formatMs(
                  snapshot.resources
                    .imageTime,
                )}`}
              />

              <Metric
                label="API / Fetch"
                value={`${snapshot.resources.fetches} · ${formatMs(
                  snapshot.resources
                    .fetchTime,
                )}`}
              />

              <Metric
                label="Página"
                value={formatMs(
                  snapshot.navigationTime,
                )}
              />
            </Section>

            {/* Main Thread */}
            <Section
              title="Main Thread"
              icon={
                <Cpu className="size-3" />
              }
            >
              <Metric
                label="Long Tasks"
                value={String(t?.longTaskCount ?? 0)}
                danger={(t?.longTaskCount ?? 0) > 0}
              />

              <Metric
                label="Maior Long Task"
                value={formatMs(t?.longTaskMaxMs ?? 0)}
                danger={(t?.longTaskMaxMs ?? 0) > 50}
              />
              {recentLongTasks.length > 0 && (
                <ul className="mt-1 space-y-0.5">
                  {recentLongTasks.map((task) => (
                    <li key={task.startTime} className="flex justify-between text-[10px] text-muted-foreground">
                      <span>{ago(snapshot.timestamp - task.startTime)}</span>
                      <span className="font-mono">{formatMs(task.duration)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {t && t.stateUpdates.length > 0 && (
                <Metric
                  label="Última atualização de estado"
                  value={`${ago(snapshot.timestamp - t.stateUpdates[t.stateUpdates.length - 1].at)}`}
                />
              )}
            </Section>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-border/50 pt-2">
              <span className="text-[9px] text-muted-foreground">
                Atualização: {PUBLISH_INTERVAL_MS} ms · histórico 60 s · monitor{" "}
                <span data-testid="devtools-revision">{TRACKER_REVISION}</span>
              </span>

              <span className="font-mono text-[9px] text-primary">
                F3
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
