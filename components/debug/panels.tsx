"use client"

import { useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Download, Lock, RotateCcw, Trash2, Undo2, Redo2, Upload } from "lucide-react"

import { buildConfigPatch, buildRegressionProfile } from "@/lib/debug/exporters"
import { validateConfigPatch, validateRegressionProfile, validateScenario, type ContractIssue, type ScenarioFile } from "@/lib/debug/contracts"
import { ENTITY_INSPECTORS, PARAMETERS, type SearchHit } from "@/lib/debug/registry"
import type { ModuleDef } from "@/lib/debug/types"
import { getPerformanceSnapshot, getServerPerformanceSnapshot, subscribePerformance, formatCount, formatMs, formatBytes } from "@/lib/game/performance/performance"
import { getBuilding } from "@/lib/game/buildings"
import type { DebugToolsApi } from "./useDebugTools"
import { downloadJson } from "./useDebugTools"

const card = "rounded-lg border border-border/50 bg-background/30 p-2"
const btn = "flex items-center gap-1 rounded-md border border-border/60 px-2 py-1 text-[10px] font-semibold hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
}

async function readJsonFile(file: File): Promise<unknown> {
  if (file.size > 900_000) throw new Error("Arquivo maior que 900 KB.")
  const text = await file.text()
  return JSON.parse(text) as unknown
}

export function StatusBadge({ status }: { status: ModuleDef["status"] }) {
  const map = {
    IMPLEMENTED: ["Implementado", "bg-emerald-500/15 text-emerald-300"],
    PARTIAL: ["Parcial", "bg-sky-500/15 text-sky-300"],
    LOCKED: ["Bloqueado", "bg-muted text-muted-foreground"],
  } as const
  const [label, cls] = map[status]
  return <span className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${cls}`}>{label}</span>
}

export function ModuleHeader({ mod }: { mod: ModuleDef }) {
  return (
    <div className={card}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-bold text-foreground">{mod.name}</div>
        <StatusBadge status={mod.status} />
      </div>
      <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">{mod.description}</p>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[10px]">
        <dt className="text-muted-foreground">Sprint</dt>
        <dd>
          {mod.responsibleSprint} <span className="text-muted-foreground">(origem {mod.originSprint})</span>
        </dd>
        <dt className="text-muted-foreground">Versão</dt>
        <dd>{mod.plannedVersion}</dd>
        <dt className="text-muted-foreground">Dependências</dt>
        <dd>{mod.dependencies.length ? mod.dependencies.join(", ") : "—"}</dd>
        <dt className="text-muted-foreground">Estado</dt>
        <dd>{mod.implementationState}</dd>
        <dt className="text-muted-foreground">Desbloqueio</dt>
        <dd>{mod.unlockCriteria}</dd>
        <dt className="text-muted-foreground">Segurança</dt>
        <dd>{mod.securityRequirements.join(" · ")}</dd>
      </dl>
      {mod.lockedControls?.length ? (
        <div className="mt-1.5 space-y-0.5">
          {mod.lockedControls.map((c) => (
            <div key={c.name} className="flex items-start gap-1 rounded bg-muted/40 px-1.5 py-1 text-[10px] text-muted-foreground" data-testid="dbg-locked-control">
              <Lock className="mt-0.5 size-3 shrink-0" />
              <span>
                <span className="font-semibold text-foreground/80">{c.name}</span> — {c.reason} (Sprint {c.sprint})
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function StateSummary({ api }: { api: DebugToolsApi }) {
  const sb = api.sandbox
  if (!sb) return <div className={`${card} text-[10px] text-muted-foreground`}>Nenhum cenário selecionado. Cidades reais nunca recebem comandos do DebugTools.</div>
  const s = sb.state
  const items: [string, string, boolean?][] = [
    ["Simulado", `${sb.sim.label} · ${sb.sim.paused ? "pausado" : `${sb.sim.speed}×`}`],
    ["Caixa", `$${s.money.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`, s.money < 0],
    ["Saldo/dia", `$${s.budget.net.toFixed(2)}`, s.budget.net < 0],
    ["População", String(s.population)],
    ["Cidadãos", String(s.citizens.length)],
    ["Construções", String(s.buildings.length)],
    ["Felicidade", sb.happinessOverride !== null ? `${s.happiness} (override; derivada ${sb.derivedHappiness})` : String(s.happiness)],
    ["Energia", String(s.energy), s.energy < 0],
    ["Água", String(s.water), s.water < 0],
    ["Revisão", `${sb.revision} · ${(sb.sizeBytes / 1024).toFixed(0)} KB`],
  ]
  return (
    <div className={card} data-testid="dbg-state-summary">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Cenário “{sb.name}” · EXPERIMENTAL</span>
        <span className={`text-[9px] ${sb.integrity.ok ? "text-emerald-300" : "text-destructive"}`}>{sb.integrity.ok ? "integridade OK" : `${sb.integrity.issues.length} problema(s)`}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
        {items.map(([k, v, danger]) => (
          <div key={k} className="flex justify-between gap-2 text-[10px]">
            <span className="text-muted-foreground">{k}</span>
            <span className={`font-mono ${danger ? "text-destructive" : ""}`}>{v}</span>
          </div>
        ))}
      </div>
      {Object.values(sb.godMode).some((v) => v === true) || sb.flowFreeze.freezeRevenue || sb.flowFreeze.freezeExpenses ? (
        <div className="mt-1 text-[10px] text-amber-300">
          Ativo:{" "}
          {[
            sb.godMode.freeConstruction && "construção gratuita",
            sb.godMode.unlimitedMoney && "dinheiro ilimitado",
            sb.godMode.freezeWear && "desgaste congelado",
            sb.godMode.freezeCitizens && "rotina congelada",
            sb.flowFreeze.freezeRevenue && "receitas congeladas",
            sb.flowFreeze.freezeExpenses && "despesas congeladas",
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      ) : null}
    </div>
  )
}

export function SandboxManager({ api }: { api: DebugToolsApi }) {
  const [name, setName] = useState("Cenário de teste")
  const [origin, setOrigin] = useState<"blank" | "cloneOwnCity">("blank")
  const canWrite = api.status?.permissions.includes("debug:sandbox") ?? false
  return (
    <div className={card}>
      <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Cenários experimentais</div>
      <div className="space-y-1">
        {(api.status?.sandboxes ?? []).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => void api.loadSandbox(s.id)}
            className={`flex w-full items-center justify-between rounded-md px-1.5 py-1 text-left text-[10px] hover:bg-secondary ${api.sandbox?.id === s.id ? "bg-primary/15" : ""}`}
          >
            <span className="truncate font-semibold">{s.name}</span>
            <span className="text-muted-foreground">
              {s.origin} · rev {s.revision}
            </span>
          </button>
        ))}
        {!api.status?.sandboxes.length ? <div className="text-[10px] text-muted-foreground">Nenhum cenário ainda.</div> : null}
      </div>
      <div className="mt-2 grid grid-cols-[1fr_auto] gap-1">
        <input aria-label="Nome do novo cenário" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="rounded-md border border-border/60 bg-background/60 px-1.5 py-1 text-[11px]" />
        <select aria-label="Origem do cenário" value={origin} onChange={(e) => setOrigin(e.target.value as "blank" | "cloneOwnCity")} className="rounded-md border border-border/60 bg-background/60 px-1 text-[10px]">
          <option value="blank">Em branco</option>
          <option value="cloneOwnCity">Cópia da minha cidade</option>
        </select>
      </div>
      <button type="button" disabled={!canWrite || api.busy || !name.trim()} onClick={() => void api.execute("sandbox.create", { name: name.trim(), origin })} className={`${btn} mt-1 w-full justify-center`}>
        Criar cenário
      </button>
      <p className="mt-1 text-[9px] leading-snug text-muted-foreground">A cópia lê sua cidade uma vez (somente leitura). Nada é gravado em cidades reais; cenários ficam em debugSandboxes/.</p>
    </div>
  )
}

export function SnapshotsPanel({ api }: { api: DebugToolsApi }) {
  const sb = api.sandbox
  const [label, setLabel] = useState("Ponto de controle")
  if (!sb) return null
  return (
    <div className={card} data-testid="dbg-snapshots">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Snapshots</span>
        <div className="flex gap-1">
          <button type="button" className={btn} disabled={!sb.undoDepth || api.busy} onClick={() => void api.execute("history.undo", {})} title="Desfazer (snapshot automático)">
            <Undo2 className="size-3" /> {sb.undoDepth}
          </button>
          <button type="button" className={btn} disabled={!sb.redoDepth || api.busy} onClick={() => void api.execute("history.redo", {})} title="Refazer">
            <Redo2 className="size-3" /> {sb.redoDepth}
          </button>
        </div>
      </div>
      <div className="space-y-0.5">
        {sb.snapshots.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-1 text-[10px]">
            <span className="truncate">
              <span className="font-semibold">{s.label}</span> <span className="text-muted-foreground">({s.kind === "INITIAL" ? "inicial" : `rev ${s.revision}`})</span>
            </span>
            <span className="flex gap-1">
              <button type="button" className={btn} disabled={api.busy} onClick={() => void api.execute("snapshot.restore", { snapshotId: s.id })} title="Restaurar (relógio fica pausado)">
                <RotateCcw className="size-3" />
              </button>
              {s.kind !== "INITIAL" ? (
                <button type="button" className={btn} disabled={api.busy} onClick={() => void api.execute("snapshot.delete", { snapshotId: s.id })} title="Excluir snapshot">
                  <Trash2 className="size-3" />
                </button>
              ) : null}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1">
        <input aria-label="Rótulo do snapshot" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} className="flex-1 rounded-md border border-border/60 bg-background/60 px-1.5 py-1 text-[11px]" />
        <button type="button" className={btn} disabled={api.busy || !label.trim()} onClick={() => void api.execute("snapshot.create", { label: label.trim() })}>
          Salvar
        </button>
      </div>
      <p className="mt-1 text-[9px] text-muted-foreground">Voltar no tempo só por snapshot versionado (nunca subtraindo timestamps). Rebobinar para instante arbitrário: Sprint 00.4.</p>
    </div>
  )
}

function IssueList({ issues }: { issues: ContractIssue[] }) {
  if (!issues.length) return <div className="text-[10px] text-emerald-300">Nenhum problema encontrado.</div>
  return (
    <ul className="max-h-32 space-y-0.5 overflow-auto text-[10px]" data-testid="dbg-import-issues">
      {issues.map((i, idx) => (
        <li key={`${i.path}-${idx}`} className={i.level === "error" ? "text-destructive" : "text-amber-300"}>
          {i.level === "error" ? "Erro" : "Aviso"} · <span className="font-mono">{i.path}</span>: {i.message}
        </li>
      ))}
    </ul>
  )
}

/** Importação genérica com prévia obrigatória (nunca aplica sem confirmação). */
function ImportBox<T>({
  title,
  validate,
  describe,
  onConfirm,
  disabled,
}: {
  title: string
  validate: (raw: unknown) => { ok: boolean; value: T | null; issues: ContractIssue[] }
  describe: (value: T) => string
  onConfirm: (value: T) => Promise<void>
  disabled?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<{ ok: boolean; value: T | null; issues: ContractIssue[]; fileName: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="space-y-1">
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        aria-label={title}
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (!file) return
          try {
            const raw = await readJsonFile(file)
            setPreview({ ...validate(raw), fileName: file.name })
            setError(null)
          } catch (err) {
            setPreview(null)
            setError(err instanceof Error ? err.message : "Arquivo inválido.")
          }
        }}
      />
      <button type="button" className={btn} disabled={disabled} onClick={() => inputRef.current?.click()}>
        <Upload className="size-3" /> {title}
      </button>
      {error ? <div className="text-[10px] text-destructive">{error}</div> : null}
      {preview ? (
        <div className="rounded-md border border-border/60 p-1.5">
          <div className="text-[10px] font-semibold">Prévia: {preview.fileName}</div>
          {preview.value ? <div className="text-[10px] text-muted-foreground">{describe(preview.value)}</div> : null}
          <IssueList issues={preview.issues} />
          <div className="mt-1 flex gap-1">
            <button
              type="button"
              className={btn}
              disabled={!preview.ok || !preview.value || disabled}
              onClick={async () => {
                if (preview.value) await onConfirm(preview.value)
                setPreview(null)
              }}
            >
              Confirmar
            </button>
            <button type="button" className={btn} onClick={() => setPreview(null)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function BalancingPanel({ api }: { api: DebugToolsApi }) {
  const sb = api.sandbox
  const commit = api.status?.commit ?? "local"
  const [reason, setReason] = useState("Ajuste de balanceamento")
  return (
    <div className={card} data-testid="dbg-parameters">
      <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Parâmetros (original / atual / efetivo)</div>
      <div className="max-h-56 overflow-auto">
        <table className="w-full text-[10px]">
          <thead className="text-muted-foreground">
            <tr>
              <th className="text-left font-medium">Parâmetro</th>
              <th className="text-right font-medium">Original</th>
              <th className="text-right font-medium">Atual</th>
              <th className="text-right font-medium">Efetivo</th>
            </tr>
          </thead>
          <tbody>
            {PARAMETERS.map((p) => {
              const override = sb?.balanceOverrides[p.id]
              const changed = override !== undefined && override !== p.defaultValue
              return (
                <tr key={p.id} className={changed ? "bg-amber-500/10" : ""} title={`${p.description} · ${p.sourceFile} → ${p.sourceSymbol}${p.requiresRestart ? " · exige reinício (só patch)" : ""}`}>
                  <td className="py-0.5 pr-1">
                    {changed ? <span className="mr-1 text-amber-400" aria-label="alterado">●</span> : null}
                    {p.name}
                    <span className="ml-1 text-muted-foreground">
                      [{p.kind === "BALANCING" ? "balanceamento" : p.kind === "SIMULATION_STATE" ? "estado" : "limite"}]
                    </span>
                  </td>
                  <td className="text-right font-mono">{String(p.defaultValue)}</td>
                  <td className="text-right font-mono">{override !== undefined ? String(override) : "—"}</td>
                  <td className="text-right font-mono">{String(override ?? p.defaultValue)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <input aria-label="Motivo do patch" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} className="min-w-0 flex-1 rounded-md border border-border/60 bg-background/60 px-1.5 py-1 text-[10px]" />
        <button
          type="button"
          className={btn}
          disabled={!sb || !Object.keys(sb.balanceOverrides).length}
          onClick={() => {
            if (!sb) return
            const patch = buildConfigPatch({ overrides: sb.balanceOverrides, baseCommit: commit, profileName: sb.name, description: `Patch exportado do cenário ${sb.name}`, reason, authority: api.status?.uid ? "owner" : "desconhecido" })
            downloadJson(`polycity-config-patch-${stamp()}.json`, patch)
            api.log({ level: "ok", command: "balance.exportPatch", message: `Patch A com ${patch.changes.length} alteração(ões) exportado.`, origin: "local" })
          }}
        >
          <Download className="size-3" /> Exportar patch (A)
        </button>
      </div>
      <div className="mt-1">
        <ImportBox
          title="Importar patch (A)"
          disabled={!sb}
          validate={(raw) => validateConfigPatch(raw, commit)}
          describe={(p) => `${p.changes.length} alteração(ões) · perfil “${p.profileName}” · commit ${p.baseCommit.slice(0, 12)}`}
          onConfirm={async (patch) => {
            await api.execute("balance.applyPatch", { patch }, { origin: "import" })
          }}
        />
      </div>
    </div>
  )
}

export function ScenarioPanel({ api }: { api: DebugToolsApi }) {
  const commit = api.status?.commit ?? "local"
  const [report, setReport] = useState<Record<string, unknown> | null>(null)
  return (
    <div className={card}>
      <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Cenário (B)</div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className={btn}
          disabled={!api.sandbox}
          onClick={async () => {
            const scenario = await api.exportScenario()
            if (scenario) downloadJson(`polycity-scenario-${stamp()}.json`, scenario)
          }}
        >
          <Download className="size-3" /> Exportar cenário (B)
        </button>
      </div>
      <div className="mt-1">
        <ImportBox<ScenarioFile>
          title="Importar cenário (B)"
          validate={(raw) => validateScenario(raw, commit)}
          describe={(s) => `“${s.name}” · ${s.entities.buildings} construções · ${s.entities.citizens} cidadãos · ${s.commands.length} comando(s) para replay`}
          onConfirm={async (scenario) => {
            const r = await api.execute("scenario.import", { scenario, replay: true }, { origin: "import" })
            setReport(r.report ?? null)
          }}
        />
      </div>
      {report ? <ReportView report={report} /> : null}
    </div>
  )
}

export function RegressionPanel({ api }: { api: DebugToolsApi }) {
  const commit = api.status?.commit ?? "local"
  const [testId, setTestId] = useState("regressao-01")
  const [report, setReport] = useState<Record<string, unknown> | null>(null)
  return (
    <div className={card}>
      <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Perfil de regressão (C)</div>
      <div className="flex gap-1">
        <input aria-label="Id do teste" value={testId} maxLength={60} onChange={(e) => setTestId(e.target.value)} className="flex-1 rounded-md border border-border/60 bg-background/60 px-1.5 py-1 text-[10px]" />
        <button
          type="button"
          className={btn}
          disabled={!api.sandbox || !/^[A-Za-z0-9_.-]{1,60}$/.test(testId)}
          onClick={async () => {
            const scenario = (await api.exportScenario()) as ScenarioFile | null
            if (!scenario) return
            const perf = getPerformanceSnapshot().tracker
            const render = perf ? { fpsAvg: perf.fpsAvg, frameP95: perf.frameP95, hitches60s: perf.hitches60s } : null
            const profile = buildRegressionProfile({ scenario, testId, description: `Perfil exportado de ${scenario.name}`, render, viewport: `${window.innerWidth}x${window.innerHeight}` })
            downloadJson(`polycity-regression-${testId}-${stamp()}.json`, profile)
          }}
        >
          <Download className="size-3" /> Exportar (C)
        </button>
      </div>
      <div className="mt-1">
        <ImportBox
          title="Executar perfil (C)"
          validate={(raw) => validateRegressionProfile(raw, commit)}
          describe={(p) => `Teste ${p.testId} · ${p.commands.length} comando(s) · ${Object.keys(p.expectedResults).length} resultado(s) esperado(s)`}
          onConfirm={async (profile) => {
            const r = await api.execute("regression.run", { profile }, { origin: "import" })
            setReport(r.report ?? null)
          }}
        />
      </div>
      {report ? <ReportView report={report} /> : null}
    </div>
  )
}

function ReportView({ report }: { report: Record<string, unknown> }) {
  const rows = (report.results ?? report.comparison ?? []) as { metric: string; expected: number; actual: number; pass: boolean }[]
  const replay = report.replay as { executed: number; errors: { index: number; command: string; message: string }[] } | undefined
  const invariants = (report.invariants ?? []) as { id: string; pass: boolean }[]
  return (
    <div className="mt-1 rounded-md border border-border/60 p-1.5 text-[10px]" data-testid="dbg-report">
      {"passed" in report ? <div className={report.passed ? "font-semibold text-emerald-300" : "font-semibold text-destructive"}>{report.passed ? "APROVADO" : "REPROVADO"}</div> : null}
      {replay ? (
        <div>
          Replay: {replay.executed} executado(s), {replay.errors.length} erro(s)
        </div>
      ) : null}
      {replay?.errors.map((e) => (
        <div key={e.index} className="text-destructive">
          #{e.index} {e.command}: {e.message}
        </div>
      ))}
      {rows.map((r) => (
        <div key={r.metric} className={r.pass ? "" : "text-destructive"}>
          {r.pass ? "✓" : "✗"} {r.metric}: esperado {r.expected}, obtido {r.actual}
        </div>
      ))}
      {invariants.map((i) => (
        <div key={i.id} className={i.pass ? "" : "text-destructive"}>
          {i.pass ? "✓" : "✗"} invariante {i.id}
        </div>
      ))}
    </div>
  )
}

export function EntityInspector({ api, onPick }: { api: DebugToolsApi; onPick: (prefill: { command: string; args: Record<string, unknown> }) => void }) {
  const [tab, setTab] = useState<"building" | "citizen" | "region" | "road" | "chunk">("building")
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<string | null>(null)
  const sb = api.sandbox
  const inspector = ENTITY_INSPECTORS.find((e) => e.id === tab)
  const list = useMemo(() => {
    if (!sb) return [] as { id: string; label: string; detail: Record<string, unknown> }[]
    const q = query.trim().toLowerCase()
    const match = (t: string) => !q || t.toLowerCase().includes(q)
    if (tab === "building" || tab === "road") {
      return sb.state.buildings
        .filter((b) => (tab === "road" ? b.type === "ROAD" || b.type === "BRIDGE" : b.type !== "ROAD"))
        .filter((b) => match(`${b.id} ${b.type} ${b.x},${b.z}`))
        .slice(0, 200)
        .map((b) => ({ id: b.id, label: `${getBuilding(b.type).name} (${b.x},${b.z})`, detail: { id: b.id, tipo: b.type, x: b.x, z: b.z, nível: b.level, ocupada: b.occupied ?? false, fechada: b.closed ?? false, manutenção: b.maintenance ? `${b.maintenance.status} · desgaste ${b.maintenance.wear}` : "—" } }))
    }
    if (tab === "citizen") {
      return sb.state.citizens
        .filter((c) => match(`${c.id} ${c.name} ${c.homeBuildingId}`))
        .slice(0, 200)
        .map((c) => ({ id: c.id, label: `${c.name} · ${c.age} anos`, detail: { id: c.id, idade: c.age, fase: c.lifeStage, classe: c.citizenClass, moradia: c.homeBuildingId, trabalho: c.workplaceBuildingId ?? "—", empregado: c.employed, estado: c.workState, opinião: c.opinion?.score ?? "—" } }))
    }
    if (tab === "region") {
      return (sb.state.regions ?? []).filter((r) => match(`${r.id} ${r.name}`)).map((r) => ({ id: r.id, label: r.name, detail: { id: r.id, nome: r.name, zona: r.zone, classe: r.citizenClass ?? "—", tiles: r.tiles.length } }))
    }
    return []
  }, [sb, tab, query])
  const current = list.find((e) => e.id === selected) ?? null
  const building = current && (tab === "building" || tab === "road") ? sb?.state.buildings.find((b) => b.id === current.id) : null

  return (
    <div className={card} data-testid="dbg-inspector">
      <div className="mb-1 flex flex-wrap gap-1">
        {ENTITY_INSPECTORS.map((e) => (
          <button key={e.id} type="button" onClick={() => { setTab(e.id); setSelected(null) }} className={`rounded px-1.5 py-0.5 text-[10px] ${tab === e.id ? "bg-primary/20 text-foreground" : "text-muted-foreground hover:bg-secondary"}`}>
            {e.status === "LOCKED" ? <Lock className="mr-0.5 inline size-2.5" /> : null}
            {e.name}
          </button>
        ))}
      </div>
      {inspector?.status === "LOCKED" ? (
        <div className="text-[10px] text-muted-foreground">{inspector.description} — bloqueado até a Sprint {inspector.plannedSprint}.</div>
      ) : !sb ? (
        <div className="text-[10px] text-muted-foreground">Selecione um cenário para inspecionar entidades.</div>
      ) : (
        <>
          <input aria-label="Filtrar entidades" placeholder="Filtrar por id, nome, tipo…" value={query} onChange={(e) => setQuery(e.target.value)} className="mb-1 w-full rounded-md border border-border/60 bg-background/60 px-1.5 py-1 text-[10px]" />
          <div className="grid grid-cols-2 gap-1">
            <div className="max-h-40 overflow-auto">
              {list.map((e) => (
                <button key={e.id} type="button" onClick={() => setSelected(e.id)} className={`block w-full truncate rounded px-1 py-0.5 text-left text-[10px] hover:bg-secondary ${selected === e.id ? "bg-primary/15" : ""}`}>
                  {e.label}
                </button>
              ))}
              {!list.length ? <div className="text-[10px] text-muted-foreground">Nada encontrado.</div> : null}
            </div>
            <div className="text-[10px]">
              {current ? (
                <>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-1">
                    {Object.entries(current.detail).map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-muted-foreground">{k}</dt>
                        <dd className="truncate font-mono">{String(v)}</dd>
                      </div>
                    ))}
                  </dl>
                  {building ? (
                    <div className="mt-1 flex flex-wrap gap-1">
                      <button type="button" className={btn} onClick={() => onPick({ command: "buildings.demolish", args: { x: building.x, z: building.z } })}>Demolir…</button>
                      <button type="button" className={btn} onClick={() => onPick({ command: "buildings.setClosed", args: { x: building.x, z: building.z, closed: !building.closed } })}>{building.closed ? "Abrir…" : "Fechar…"}</button>
                      {building.occupied ? <button type="button" className={btn} onClick={() => onPick({ command: "population.evictBuilding", args: { buildingId: building.id } })}>Despejar…</button> : null}
                      {building.type === "ROAD" || building.type === "BRIDGE" ? <button type="button" className={btn} onClick={() => onPick({ command: "roads.setWear", args: { buildingId: building.id, wear: building.maintenance?.wear ?? 0 } })}>Desgaste…</button> : null}
                      <button type="button" className={btn} onClick={() => onPick({ command: "camera.focus", args: { x: building.x, z: building.z } })}>Focar câmera…</button>
                    </div>
                  ) : null}
                  <p className="mt-1 text-[9px] text-muted-foreground">Somente comandos de domínio; nenhum campo bruto é editável.</p>
                </>
              ) : (
                <span className="text-muted-foreground">Selecione uma entidade.</span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function RenderingMetrics() {
  const snapshot = useSyncExternalStore(subscribePerformance, getPerformanceSnapshot, getServerPerformanceSnapshot)
  const t = snapshot.tracker
  return (
    <div className={card} data-testid="dbg-rendering">
      <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Métricas reais (mesma fonte do F3)</div>
      {t ? (
        <div className="grid grid-cols-2 gap-x-3 text-[10px]">
          <span className="text-muted-foreground">FPS</span>
          <span className="text-right font-mono">{formatCount(t.fps)}</span>
          <span className="text-muted-foreground">FPS médio</span>
          <span className="text-right font-mono">{formatCount(t.fpsAvg, 1)}</span>
          <span className="text-muted-foreground">Frame p95</span>
          <span className="text-right font-mono">{formatMs(t.frameP95)}</span>
          <span className="text-muted-foreground">Engasgos (60 s)</span>
          <span className="text-right font-mono">{t.hitches60s}</span>
          <span className="text-muted-foreground">Draw calls</span>
          <span className="text-right font-mono">{formatCount(t.renderer?.calls ?? null)}</span>
          <span className="text-muted-foreground">Heap JS</span>
          <span className="text-right font-mono">{formatBytes(snapshot.jsHeapUsed)}</span>
        </div>
      ) : (
        <div className="text-[10px] text-muted-foreground">Aguardando quadros (abra o F3 para o painel completo).</div>
      )}
      <p className="mt-1 text-[9px] text-muted-foreground">Nenhum controle aqui reduz qualidade gráfica. Orçamento: 00.5; LOD: 17.3.</p>
    </div>
  )
}

export function HistoryConsole({ api }: { api: DebugToolsApi }) {
  const [tab, setTab] = useState<"history" | "console">("history")
  const history = api.sandbox?.history ?? []
  return (
    <div className={card} data-testid="dbg-history">
      <div className="mb-1 flex items-center justify-between">
        <div className="flex gap-1">
          <button type="button" onClick={() => setTab("history")} className={`rounded px-1.5 py-0.5 text-[10px] ${tab === "history" ? "bg-primary/20" : "text-muted-foreground"}`}>
            Histórico do cenário ({history.length})
          </button>
          <button type="button" onClick={() => setTab("console")} className={`rounded px-1.5 py-0.5 text-[10px] ${tab === "console" ? "bg-primary/20" : "text-muted-foreground"}`}>
            Console ({api.consoleEntries.length})
          </button>
        </div>
        {tab === "console" ? (
          <button type="button" className="text-[10px] text-muted-foreground hover:text-foreground" onClick={api.clearConsole}>
            Limpar
          </button>
        ) : null}
      </div>
      <div className="max-h-48 overflow-auto font-mono text-[9.5px] leading-snug">
        {tab === "history"
          ? history.map((h) => (
              <div key={h.id} className={`border-b border-border/30 py-0.5 ${h.result === "OK" ? "" : "text-destructive"}`} title={h.errors.join("; ")}>
                <span className="text-muted-foreground">{new Date(h.at).toLocaleTimeString("pt-BR")}</span> · <span className="text-sky-300">{h.simulatedLabel}</span> · {h.category} · <span className="font-semibold">{h.command}</span>
                {h.entity ? ` · ${h.entity}` : ""}
                {h.parameter ? ` · ${h.parameter}: ${String(h.oldValue)} → ${String(h.newValue)}` : ""} · {h.result} · {h.origin} · {h.scope}
                <div className="text-muted-foreground">{h.message}</div>
              </div>
            ))
          : api.consoleEntries.map((e) => (
              <div key={e.id} className={`border-b border-border/30 py-0.5 ${e.level === "ok" ? "" : e.level === "info" ? "text-muted-foreground" : "text-destructive"}`}>
                <span className="text-muted-foreground">{new Date(e.at).toLocaleTimeString("pt-BR")}</span> · [{e.origin}] <span className="font-semibold">{e.command}</span> — {e.message}
              </div>
            ))}
        {(tab === "history" ? history.length : api.consoleEntries.length) === 0 ? <div className="text-muted-foreground">Vazio.</div> : null}
      </div>
    </div>
  )
}

export function SearchResults({ hits, onOpen }: { hits: SearchHit[]; onOpen: (hit: SearchHit) => void }) {
  return (
    <div className="space-y-0.5" data-testid="dbg-search-results">
      {hits.map((h) => (
        <button key={`${h.kind}-${h.id}`} type="button" onClick={() => onOpen(h)} className="flex w-full items-center justify-between gap-1 rounded px-1.5 py-1 text-left text-[10px] hover:bg-secondary">
          <span className="truncate">
            {h.locked ? <Lock className="mr-1 inline size-2.5" /> : null}
            {h.label}
          </span>
          <span className="shrink-0 text-[9px] text-muted-foreground">{h.kind === "module" ? "módulo" : h.kind === "command" ? "comando" : h.kind === "parameter" ? "parâmetro" : "evento"}</span>
        </button>
      ))}
      {!hits.length ? <div className="px-1.5 text-[10px] text-muted-foreground">Nada encontrado.</div> : null}
    </div>
  )
}
