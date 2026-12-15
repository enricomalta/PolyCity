"use client"

import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { ChevronRight, Copy, Download, Info, Lock, Pause, Play, RotateCcw, Trash2, Upload } from "lucide-react"

import { buildConfigPatch, buildRegressionProfile } from "@/lib/debug/exporters"
import { validateConfigPatch, validateRegressionProfile, validateScenario, type ContractIssue, type ScenarioFile } from "@/lib/debug/contracts"
import { COMMAND_BY_ID, ENTITY_INSPECTORS, SCENARIO_PRESETS, parametersOf, type SearchHit } from "@/lib/debug/registry"
import { isRoadType, type EntityKind } from "./organization"
import type { IntegrityIssue, ModuleDef, ParameterDef } from "@/lib/debug/types"
import { buildIntegrityReportJson, diagnoseIntegrityOrigin, integrityTotal, type IntegrityReportJson } from "@/lib/debug/invariants"
import { getOfficialIntegritySubject, getServerOfficialIntegritySubject, subscribeOfficialIntegritySubject } from "@/lib/debug/activeScenario"
import { getPerformanceSnapshot, getServerPerformanceSnapshot, subscribePerformance, formatCount, formatMs, formatBytes } from "@/lib/game/performance/performance"
import { getBuilding } from "@/lib/game/buildings"
import type { DebugToolsApi, IntegrityPageResult } from "./useDebugTools"
import { downloadJson } from "./useDebugTools"

// Estilo compacto do F4 (reformulação visual). Só apresentação: os handlers,
// validações e chamadas a api.execute/exportScenario abaixo não mudaram.
const card = "rounded-md border border-white/[0.06] bg-white/[0.025] p-1.5"
const btn = "flex h-6 items-center gap-1 rounded border border-white/10 px-1.5 text-[10px] font-medium text-foreground/90 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
const iconBtn = "flex size-6 items-center justify-center rounded text-muted-foreground transition hover:bg-white/10 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
const input = "h-6 min-w-0 rounded border border-white/10 bg-black/30 px-1.5 text-[11px] outline-none focus:border-amber-400/60"
const sectionTitle = "text-[9px] font-semibold uppercase tracking-wider text-muted-foreground"

/** Ícone "i" com o texto técnico/explicativo no tooltip (nada é removido, só sai da vista). */
export function InfoTip({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span title={text} aria-label={text} role="img" className={`inline-flex cursor-help text-muted-foreground/60 hover:text-muted-foreground ${className}`}>
      <Info className="size-3" />
    </span>
  )
}

/** Seção compacta com título, tooltip opcional e ações à direita. */
export function Section({ title, info, actions, children, testId }: { title: string; info?: string; actions?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <div className={card} data-testid={testId}>
      <div className="mb-1 flex min-h-5 items-center justify-between gap-1">
        <span className={`flex items-center gap-1 ${sectionTitle}`}>
          {title}
          {info ? <InfoTip text={info} /> : null}
        </span>
        {actions ? <div className="flex items-center gap-1">{actions}</div> : null}
      </div>
      {children}
    </div>
  )
}

/** Bloco recolhível "Detalhes técnicos" (fechado por padrão). */
export function TechDetails({ children, label = "Detalhes técnicos" }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="text-[10px]">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex items-center gap-1 text-muted-foreground/80 hover:text-foreground">
        <ChevronRight className={`size-3 transition-transform ${open ? "rotate-90" : ""}`} />
        {label}
      </button>
      <div hidden={!open} className="mt-1 rounded border border-white/[0.06] bg-black/20 p-1.5">
        {children}
      </div>
    </div>
  )
}

export function stamp() {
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
  return <span className={`rounded px-1 py-px text-[9px] font-medium ${cls}`}>{label}</span>
}

export function ModuleTechDetails({ mod }: { mod: ModuleDef }) {
  return (
    <TechDetails>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[10px] leading-snug">
        {/* A descrição fica só no cabeçalho do módulo (ModuleHeader). */}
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
        <dt className="text-muted-foreground">Permissões</dt>
        <dd className="font-mono">{mod.permissions.length ? mod.permissions.join(", ") : "—"}</dd>
        <dt className="text-muted-foreground">Comandos</dt>
        <dd className="font-mono">
          {mod.commands.length
            ? mod.commands.map((id) => {
                const def = COMMAND_BY_ID.get(id)
                return def ? `${id} (${def.executor === "client" ? "local" : "servidor"})` : id
              }).join(", ")
            : "—"}
        </dd>
        <dt className="text-muted-foreground">Módulo</dt>
        <dd className="font-mono">{mod.id} · {mod.category}</dd>
      </dl>
    </TechDetails>
  )
}

/** Cabeçalho compacto do módulo: estado + controles ainda bloqueados. Os dados técnicos ficam em ModuleTechDetails. */
export function ModuleHeader({ mod }: { mod: ModuleDef }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <StatusBadge status={mod.status} />
        <span className="truncate" title={mod.description}>{mod.description}</span>
      </div>
      {mod.lockedControls?.length ? (
        <div className="flex flex-wrap gap-1">
          {mod.lockedControls.map((c) => (
            <span key={c.name} title={`${c.reason} (Sprint ${c.sprint})`} className="inline-flex items-center gap-1 rounded border border-dashed border-white/10 px-1.5 py-px text-[9.5px] text-muted-foreground" data-testid="dbg-locked-control">
              <Lock className="size-2.5 shrink-0" />
              {c.name}
              <span className="text-muted-foreground/60">S{c.sprint}</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function StateSummary({ api }: { api: DebugToolsApi }) {
  const [open, setOpen] = useState(false)
  const sb = api.sandbox
  if (!sb)
    return (
      <div className="flex items-center gap-1.5 px-1 text-[10px] text-muted-foreground">
        <span className="size-1.5 rounded-full bg-white/20" />
        Nenhum cenário selecionado
        <InfoTip text="Cidades reais nunca recebem comandos do DebugTools. Crie ou selecione um cenário experimental em Cenários." />
      </div>
    )
  const s = sb.state
  // Horário simulado, velocidade e caixa ficam só na linha do resumo (acima).
  const items: [string, string, boolean?][] = [
    ["Saldo/dia", `$${s.budget.net.toFixed(2)}`, s.budget.net < 0],
    ["População", String(s.population)],
    ["Cidadãos", String(s.citizens.length)],
    ["Construções", String(s.buildings.length)],
    ["Felicidade", sb.happinessOverride !== null ? `${s.happiness} (override; derivada ${sb.derivedHappiness})` : String(s.happiness)],
    ["Energia", String(s.energy), s.energy < 0],
    ["Água", String(s.water), s.water < 0],
    ["Revisão", `${sb.revision} · ${(sb.sizeBytes / 1024).toFixed(0)} KB`],
  ]
  const active = [
    sb.godMode.freeConstruction && "construção gratuita",
    sb.godMode.unlimitedMoney && "dinheiro ilimitado",
    sb.godMode.freezeWear && "desgaste congelado",
    sb.godMode.freezeCitizens && "rotina congelada",
    sb.flowFreeze.freezeRevenue && "receitas congeladas",
    sb.flowFreeze.freezeExpenses && "despesas congeladas",
  ].filter(Boolean)
  return (
    // Coluna flexível: o botão do resumo fica sempre visível e o detalhe
    // (incluindo a lista de integridade, sem limite de itens) rola por dentro,
    // contido na altura que a barra fixa do painel lhe dá (prompt 13).
    <div data-testid="dbg-state-summary" className="flex min-h-0 flex-col">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full shrink-0 items-center gap-1.5 rounded px-1 py-0.5 text-left text-[10px] hover:bg-white/[0.04]" title="Resumo do cenário experimental (clique para detalhes)">
        <ChevronRight className={`size-3 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />
        <span className={`size-1.5 shrink-0 rounded-full ${sb.integrity.ok ? "bg-emerald-400" : "bg-red-400"}`} title={sb.integrity.ok ? "integridade OK" : `${integrityTotal(sb.integrity)} problema(s)`} />
        <span className="min-w-0 truncate font-semibold text-foreground">{sb.name}</span>
        <span className="shrink-0 rounded bg-amber-500/15 px-1 text-[8.5px] font-semibold uppercase tracking-wide text-amber-300">exp.</span>
        <span className="ml-auto shrink-0 font-mono text-sky-300/90">{sb.sim.label}</span>
        <span className="flex shrink-0 items-center font-mono text-muted-foreground" title={sb.sim.paused ? "pausado" : `velocidade ${sb.sim.speed}×`}>{sb.sim.paused ? <Pause className="size-3" aria-label="pausado" /> : `${sb.sim.speed}×`}</span>
        <span className={`shrink-0 font-mono ${s.money < 0 ? "text-red-300" : "text-foreground"}`}>${s.money.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</span>
      </button>
      {active.length ? <div className="shrink-0 truncate px-1 pl-5 text-[10px] text-amber-300/90" title={active.join(" · ")}>Ativo: {active.join(" · ")}</div> : null}
      <div
        hidden={!open}
        data-testid="dbg-state-details"
        className="mt-0.5 grid min-h-0 grid-cols-2 content-start gap-x-3 gap-y-px overflow-y-auto overscroll-contain px-1 pb-1 pl-5 [scrollbar-color:rgba(255,255,255,0.15)_transparent] [scrollbar-width:thin]"
      >
        {items.map(([k, v, danger]) => (
          <div key={k} className="flex justify-between gap-2 text-[10px]">
            <span className="text-muted-foreground">{k}</span>
            <span className={`truncate font-mono ${danger ? "text-red-300" : ""}`} title={v}>{v}</span>
          </div>
        ))}
        {sb.integrity.ok ? (
          <div className="col-span-2 text-[10px] text-muted-foreground">Integridade OK</div>
        ) : (
          <IntegrityDetails
            issues={sb.integrity.issues}
            total={integrityTotal(sb.integrity)}
            loadAll={() => api.fetchAllIntegrityIssues(sb.id)}
            sandboxOrigin={sb.origin}
            scenario={{ id: sb.id, name: sb.name, origin: sb.origin, revision: sb.revision, citizens: s.citizens.length, buildings: s.buildings.length }}
          />
        )}
      </div>
    </div>
  )
}

const ORIGIN_LABEL = { OFFICIAL_CITY: "já na cidade oficial", SCENARIO: "surgiu no cenário", UNKNOWN: "origem indeterminada" } as const

/**
 * Lista CADA problema de integridade com o invariante violado e a origem
 * (comparação com a cidade oficial carregada nesta aba). Só diagnóstico:
 * nada é corrigido nem escondido.
 */
function IntegrityDetails({
  issues: storedIssues,
  total,
  loadAll,
  sandboxOrigin,
  scenario,
}: {
  issues: IntegrityIssue[]
  /** Quantidade REAL (servidor), mesmo quando a lista guardada é limitada. */
  total: number
  /** Busca TODAS as inconsistências (sob demanda, paginadas). */
  loadAll: () => Promise<IntegrityPageResult | null>
  sandboxOrigin: string
  scenario: IntegrityReportJson["scenario"]
}) {
  // Recolhido por padrão: o resumo mostra só a contagem; um clique lista as
  // inconsistências REAIS de `sandbox.integrity.issues` (nada filtrado).
  const [open, setOpen] = useState(false)
  const official = useSyncExternalStore(subscribeOfficialIntegritySubject, getOfficialIntegritySubject, getServerOfficialIntegritySubject)
  // Lista completa carregada sob demanda; vale só para a revisão em que foi
  // buscada (o cenário mudou → volta à lista guardada até carregar de novo).
  const [full, setFull] = useState<IntegrityPageResult | null>(null)
  const [loading, setLoading] = useState(false)
  const fullCurrent = full && full.revision === scenario.revision ? full : null
  const issues = fullCurrent ? fullCurrent.issues : storedIssues
  const realTotal = fullCurrent ? fullCurrent.total : total
  const partial = issues.length < realTotal
  const fetchAll = async () => {
    setLoading(true)
    try {
      const result = await loadAll()
      if (result) setFull(result)
      return result
    } finally {
      setLoading(false)
    }
  }
  const rows = useMemo(() => diagnoseIntegrityOrigin(issues, { sandboxOrigin, official }), [issues, sandboxOrigin, official])
  const [copied, setCopied] = useState<string | null>(null)
  // Relatório COMPLETO (todas as linhas, origem e contagem da oficial) para
  // o dono colar numa conversa/issue. O instante é lido no clique.
  const copyReport = async () => {
    // Lista guardada incompleta → busca TODAS antes de copiar.
    const complete = partial ? await fetchAll() : null
    const listed = complete ? complete.issues : issues
    const report = buildIntegrityReportJson({ scenario, issues: listed, total: complete ? complete.total : realTotal, official, generatedAt: new Date().toISOString() })
    const text = JSON.stringify(report, null, 2)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(report.complete ? `Relatório copiado (${report.total} problema(s)).` : `Relatório copiado INCOMPLETO (${report.listed} de ${report.total}); falha ao buscar o restante.`)
    } catch {
      downloadJson(`polycity-integridade-${scenario.id}.json`, report)
      setCopied("Área de transferência indisponível: relatório baixado como arquivo.")
    }
  }
  return (
    <div className="col-span-2">
      <div className="flex items-center gap-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="dbg-integrity-details"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 rounded text-[10px] text-red-300 hover:bg-white/[0.04]"
        data-testid="dbg-integrity-toggle"
      >
        <ChevronRight className={`size-3 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
        {realTotal} problema(s) de integridade
      </button>
      {open ? (
        <button
          type="button"
          onClick={() => void copyReport()}
          className="ml-auto flex items-center gap-1 rounded px-1 text-[9.5px] text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
          title="Copiar o relatório completo de integridade (JSON): todas as inconsistências, origem e contagem atual da cidade oficial"
          data-testid="dbg-integrity-copy"
        >
          <Copy className="size-3" /> Copiar JSON
        </button>
      ) : null}
      </div>
      {copied && open ? <div aria-live="polite" className="pl-4 text-[9.5px] text-emerald-300">{copied}</div> : null}
      {open && partial ? (
        <div className="flex items-center gap-1 pl-4 text-[9.5px] text-amber-300/90" data-testid="dbg-integrity-partial">
          Mostrando {issues.length} de {realTotal} (lista guardada limitada).
          <button type="button" disabled={loading} onClick={() => void fetchAll()} className="rounded px-1 underline hover:bg-white/[0.06] disabled:opacity-50" data-testid="dbg-integrity-load-all">
            {loading ? "Carregando…" : `Carregar todas (${realTotal})`}
          </button>
        </div>
      ) : null}
      <ul id="dbg-integrity-details" hidden={!open} className="mt-px space-y-0.5 pl-4" data-testid="dbg-integrity-details">
        {rows.map((row, i) => (
          <li key={`${row.issue.code}-${row.issue.entity ?? i}-${i}`} className="text-[9.5px] leading-snug" title={`${row.invariant}\n${row.explanation}`} data-origin={row.origin} data-code={row.issue.code} data-entity={row.issue.entity ?? ""}>
            <div className="flex flex-wrap items-center gap-1">
              <span className={`rounded px-1 font-semibold ${row.origin === "OFFICIAL_CITY" ? "bg-sky-500/15 text-sky-300" : row.origin === "SCENARIO" ? "bg-red-500/15 text-red-300" : "bg-white/10 text-muted-foreground"}`}>{ORIGIN_LABEL[row.origin]}</span>
              <span className="font-mono text-foreground/80">{row.issue.code}</span>
              {row.issue.entity ? <span className="font-mono text-amber-300/90">{row.issue.entity}</span> : null}
            </div>
            <div className="text-muted-foreground">{row.issue.message}</div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SandboxManager({ api }: { api: DebugToolsApi }) {
  const [name, setName] = useState("Cenário de teste")
  const [origin, setOrigin] = useState<"blank" | "cloneOwnCity">("blank")
  const canWrite = api.status?.permissions.includes("debug:sandbox") ?? false
  return (
    <Section title="Cenários experimentais" info="A cópia lê sua cidade uma vez (somente leitura). Nada é gravado em cidades reais; cenários ficam em debugSandboxes/.">
      <div className="space-y-px">
        {(api.status?.sandboxes ?? []).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => void api.loadSandbox(s.id)}
            title={`${s.id} · ${s.origin} · rev ${s.revision}`}
            className={`flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[10.5px] hover:bg-white/[0.06] ${api.sandbox?.id === s.id ? "bg-amber-500/10 text-foreground" : ""}`}
          >
            <span className={`size-1.5 shrink-0 rounded-full ${api.sandbox?.id === s.id ? "bg-amber-400" : "bg-white/20"}`} />
            <span className="truncate font-medium">{s.name}</span>
            <span className="ml-auto shrink-0 text-[9.5px] text-muted-foreground">
              {s.origin === "cloneOwnCity" ? "cópia" : s.origin === "blank" ? "vazio" : s.origin} · r{s.revision}
            </span>
          </button>
        ))}
        {!api.status?.sandboxes.length ? <div className="px-1.5 text-[10px] text-muted-foreground">Nenhum cenário ainda.</div> : null}
      </div>
      <div className="mt-1 flex gap-1">
        <input aria-label="Nome do novo cenário" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className={`${input} flex-1`} />
        <select aria-label="Origem do cenário" value={origin} onChange={(e) => setOrigin(e.target.value as "blank" | "cloneOwnCity")} className={`${input} w-[7.5rem] text-[10px]`}>
          <option value="blank">Em branco</option>
          <option value="cloneOwnCity">Cópia da minha cidade</option>
        </select>
        <button type="button" disabled={!canWrite || api.busy || !name.trim()} onClick={() => void api.execute("sandbox.create", { name: name.trim(), origin })} className={btn}>
          Criar cenário
        </button>
      </div>
    </Section>
  )
}

export function SnapshotsPanel({ api }: { api: DebugToolsApi }) {
  const sb = api.sandbox
  const [label, setLabel] = useState("Ponto de controle")
  if (!sb) return null
  return (
    <Section
      testId="dbg-snapshots"
      title={`Snapshots (${sb.snapshots.length})`}
      info="Voltar no tempo só por snapshot versionado (nunca subtraindo timestamps). Desfazer e refazer ficam no rodapé do painel. Rebobinar para instante arbitrário: Sprint 00.4."
    >
      <div className="space-y-px">
        {sb.snapshots.map((s) => (
          <div key={s.id} className="group flex items-center justify-between gap-1 rounded px-1 text-[10.5px] hover:bg-white/[0.04]">
            <span className="truncate">
              <span className="font-medium">{s.label}</span> <span className="text-[9.5px] text-muted-foreground">{s.kind === "INITIAL" ? "inicial" : `rev ${s.revision}`}</span>
            </span>
            <span className="flex">
              <button type="button" className={iconBtn} disabled={api.busy} onClick={() => void api.execute("snapshot.restore", { snapshotId: s.id })} title="Restaurar (relógio fica pausado)" aria-label={`Restaurar ${s.label}`}>
                <RotateCcw className="size-3" />
              </button>
              {s.kind !== "INITIAL" ? (
                <button type="button" className={`${iconBtn} hover:text-red-300`} disabled={api.busy} onClick={() => void api.execute("snapshot.delete", { snapshotId: s.id })} title="Excluir snapshot" aria-label={`Excluir ${s.label}`}>
                  <Trash2 className="size-3" />
                </button>
              ) : null}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1">
        <input aria-label="Rótulo do snapshot" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} className={`${input} flex-1`} />
        <button type="button" className={btn} disabled={api.busy || !label.trim()} onClick={() => void api.execute("snapshot.create", { label: label.trim() })}>
          Salvar
        </button>
      </div>
    </Section>
  )
}

function IssueList({ issues }: { issues: ContractIssue[] }) {
  if (!issues.length) return <div className="text-[10px] text-emerald-300">Nenhum problema encontrado.</div>
  return (
    <ul className="max-h-28 space-y-px overflow-auto text-[10px]" data-testid="dbg-import-issues">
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
    <div className="contents">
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
      {error ? <div className="basis-full text-[10px] text-destructive">{error}</div> : null}
      {preview ? (
        <div className="basis-full rounded border border-white/10 bg-black/20 p-1.5">
          <div className="truncate text-[10px] font-semibold">Prévia: {preview.fileName}</div>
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

/**
 * Tabela de parâmetros de UM módulo (auditoria de redundâncias: cada
 * parâmetro aparece só no módulo dono do registro). Somente leitura; a
 * edição é feita pelos comandos do registro (balance.setParameter…).
 */
function ParametersTable({ params, overrides }: { params: readonly ParameterDef[]; overrides: Record<string, number> | undefined }) {
  return (
    <div className="max-h-48 overflow-auto rounded border border-white/[0.05]">
        <table className="w-full table-fixed text-[10px]">
          <thead className="bg-[#141c2b] text-[9px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="py-0.5 pl-1 text-left font-medium">Parâmetro</th>
              <th className="w-14 text-right font-medium">Original</th>
              <th className="w-12 text-right font-medium">Atual</th>
              <th className="w-14 pr-1 text-right font-medium">Efetivo</th>
            </tr>
          </thead>
          <tbody>
            {params.map((p) => {
              const override = overrides?.[p.id]
              const changed = override !== undefined && override !== p.defaultValue
              return (
                <tr key={p.id} className={`border-t border-white/[0.04] ${changed ? "bg-amber-500/10" : ""}`} title={`${p.description} · ${p.kind === "BALANCING" ? "balanceamento" : p.kind === "SIMULATION_STATE" ? "estado" : "limite"} · ${p.sourceFile} → ${p.sourceSymbol}${p.requiresRestart ? " · exige reinício (só patch)" : ""}`}>
                  <td className="truncate py-0.5 pl-1 pr-1">
                    {changed ? <span className="mr-1 text-amber-400" aria-label="alterado">●</span> : null}
                    {p.name}
                  </td>
                  <td className="text-right font-mono text-muted-foreground">{String(p.defaultValue)}</td>
                  <td className={`text-right font-mono ${override !== undefined ? "text-amber-300" : "text-muted-foreground/60"}`}>{override !== undefined ? String(override) : "—"}</td>
                  <td className="pr-1 text-right font-mono">{String(override ?? p.defaultValue)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
    </div>
  )
}

/** Parâmetros (somente leitura) de um módulo que não é o de balanceamento. */
export function ModuleParameters({ moduleId, api }: { moduleId: string; api: DebugToolsApi }) {
  const params = parametersOf(moduleId)
  if (!params.length) return null
  return (
    <Section testId={`dbg-parameters-${moduleId}`} title={`Parâmetros (${params.length})`} info="Valores do código usados por este módulo. Passe o mouse sobre um parâmetro para ver a origem no código.">
      <ParametersTable params={params} overrides={api.sandbox?.balanceOverrides} />
    </Section>
  )
}

export function BalancingPanel({ api }: { api: DebugToolsApi }) {
  const sb = api.sandbox
  const commit = api.status?.commit ?? "local"
  const [reason, setReason] = useState("Ajuste de balanceamento")
  return (
    <Section testId="dbg-parameters" title="Parâmetros de balanceamento" info="Original = valor do código · Atual = override deste cenário · Efetivo = valor usado. Passe o mouse sobre um parâmetro para ver a origem no código. Parâmetros de outros módulos ficam no próprio módulo.">
      <ParametersTable params={parametersOf("economy.balancing")} overrides={sb?.balanceOverrides} />
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <input aria-label="Motivo do patch" title="Motivo do patch" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} className={`${input} min-w-0 flex-1 text-[10px]`} />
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
    </Section>
  )
}

export function ScenarioPanel({ api }: { api: DebugToolsApi }) {
  const commit = api.status?.commit ?? "local"
  const [report, setReport] = useState<Record<string, unknown> | null>(null)
  return (
    <Section title="Arquivo de cenário (JSON B)" info="Exporta o cenário atual ou importa um arquivo B. A importação sempre mostra uma prévia validada antes de aplicar; o replay usa os comandos reais.">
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
      <ReplayLogNotice api={api} />
      {report ? <ReportView report={report} /> : null}
    </Section>
  )
}

/**
 * Prompt 18 — estado do registro de replay do cenário ativo (limite de
 * operações). Quando operações saíram do registro, a exportação B/C é
 * recusada pelo servidor; aqui o motivo fica visível antes do clique.
 */
function ReplayLogNotice({ api, alertOnly = false }: { api: DebugToolsApi; alertOnly?: boolean }) {
  const sb = api.sandbox
  if (!sb || typeof sb.commandLogCapacity !== "number") return null
  const dropped = sb.commandLogDropped ?? 0
  // Auditoria: a ocupação do registro aparece só no painel B; o painel C
  // mostra apenas o motivo de a exportação C estar indisponível.
  if (alertOnly && dropped <= 0) return null
  if (dropped > 0) {
    return (
      <div role="alert" className="mt-1 text-[10px] text-red-300">
        Registro de replay no limite ({sb.commandLogCapacity}): {dropped} operação(ões) fora do registro — exportação B/C indisponível (replay não seria fiel).
      </div>
    )
  }
  return (
    <div className={`mt-1 font-mono text-[9.5px] ${sb.commandLogLength >= sb.commandLogCapacity * 0.9 ? "text-amber-300/90" : "text-muted-foreground/70"}`}>
      Registro de replay: {sb.commandLogLength}/{sb.commandLogCapacity} operações
    </div>
  )
}

export function RegressionPanel({ api }: { api: DebugToolsApi }) {
  const commit = api.status?.commit ?? "local"
  const [testId, setTestId] = useState("regressao-01")
  const [report, setReport] = useState<Record<string, unknown> | null>(null)
  return (
    <Section title="Perfil de regressão (JSON C)" info="Exporta o cenário atual como perfil C (com métricas de render do F3) ou executa um perfil importado num cenário novo, comparando com os resultados esperados.">
      <div className="flex flex-wrap gap-1">
        <input aria-label="Id do teste" title="Id do teste" value={testId} maxLength={60} onChange={(e) => setTestId(e.target.value)} className={`${input} min-w-0 flex-1 text-[10px]`} />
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
      <ReplayLogNotice api={api} alertOnly />
      {report ? <ReportView report={report} /> : null}
    </Section>
  )
}

function ReportView({ report }: { report: Record<string, unknown> }) {
  const rows = (report.results ?? report.comparison ?? []) as { metric: string; expected: number; actual: number; pass: boolean }[]
  const replay = report.replay as { executed: number; errors: { index: number; command: string; message: string }[] } | undefined
  const invariants = (report.invariants ?? []) as { id: string; pass: boolean }[]
  return (
    <div className="mt-1 max-h-40 overflow-auto rounded border border-white/10 bg-black/20 p-1.5 text-[10px]" data-testid="dbg-report">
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

/**
 * Inspetor de entidades de UM módulo (auditoria de redundâncias): População
 * só inspeciona cidadãos, Construções só construções, Vias e manutenção só
 * vias e Bairros só bairros. Não há abas de outras entidades nem botões de
 * comando: a seleção alimenta automaticamente os formulários do próprio
 * módulo (sem digitar identificadores). Nenhum campo bruto é editável.
 */
export function EntityInspector({ api, kind, selected, onSelect }: { api: DebugToolsApi; kind: EntityKind; selected: string | null; onSelect: (id: string | null) => void }) {
  const [query, setQuery] = useState("")
  const sb = api.sandbox
  const inspector = ENTITY_INSPECTORS.find((e) => e.id === kind)
  const list = useMemo(() => {
    if (!sb) return [] as { id: string; label: string; detail: Record<string, unknown> }[]
    const q = query.trim().toLowerCase()
    const match = (t: string) => !q || t.toLowerCase().includes(q)
    if (kind === "building" || kind === "road") {
      // Construções lista TODAS as construções (vias incluídas, para
      // demolir/fechar), com as demais primeiro; Vias lista só vias e pontes.
      const pool = kind === "road" ? sb.state.buildings.filter((b) => isRoadType(b.type)) : [...sb.state.buildings].sort((a, b) => Number(isRoadType(a.type)) - Number(isRoadType(b.type)))
      return pool
        .filter((b) => match(`${b.id} ${b.type} ${getBuilding(b.type).name} ${b.x},${b.z}`))
        .slice(0, 200)
        .map((b) => ({
          id: b.id,
          label: `${getBuilding(b.type).name} (${b.x},${b.z})`,
          detail:
            kind === "road"
              ? { id: b.id, tipo: b.type, x: b.x, z: b.z, desgaste: b.maintenance?.wear ?? 0, estado: b.maintenance?.status ?? "—", fechada: b.closed ?? false }
              : { id: b.id, tipo: b.type, x: b.x, z: b.z, nível: b.level, ocupada: b.occupied ?? false, fechada: b.closed ?? false },
        }))
    }
    if (kind === "citizen") {
      // Prompt 18: `estado` (HOME…) é só o estado de deslocamento — não prova
      // que a moradia existe. A moradia é conferida contra as construções.
      const homes = new Map(sb.state.buildings.map((b) => [b.id, b]))
      const homeLabel = (id: string) => {
        const home = homes.get(id)
        if (!home) return `${id} (inexistente — inconsistência de integridade)`
        if (getBuilding(home.type).category !== "RESIDENTIAL") return `${id} (não residencial — inconsistência de integridade)`
        return home.occupied ? id : `${id} (marcada como vazia — inconsistência de integridade)`
      }
      return sb.state.citizens
        .filter((c) => match(`${c.id} ${c.name} ${c.homeBuildingId}`))
        .slice(0, 200)
        .map((c) => ({ id: c.id, label: `${c.name} · ${c.age} anos`, detail: { id: c.id, idade: c.age, fase: c.lifeStage, classe: c.citizenClass, moradia: homeLabel(c.homeBuildingId), trabalho: c.workplaceBuildingId ?? "—", empregado: c.employed, estado: c.workState, opinião: c.opinion?.score ?? "—" } }))
    }
    if (kind === "region") {
      return (sb.state.regions ?? []).filter((r) => match(`${r.id} ${r.name}`)).map((r) => ({ id: r.id, label: r.name, detail: { id: r.id, nome: r.name, zona: r.zone, classe: r.citizenClass ?? "—", tiles: r.tiles.length } }))
    }
    return []
  }, [sb, kind, query])
  const current = list.find((e) => e.id === selected) ?? null
  const actionable = (inspector?.commands.length ?? 0) > 0

  return (
    <Section
      testId="dbg-inspector"
      title={`Inspetor — ${inspector?.name ?? kind}`}
      info={`${inspector?.description ?? ""} Somente leitura.${actionable ? " A entidade selecionada é usada automaticamente pelos comandos deste módulo." : ""}`}
    >
      {!sb ? (
        <div className="text-[10px] text-muted-foreground">Selecione um cenário para inspecionar entidades.</div>
      ) : (
        <>
          <input aria-label="Filtrar entidades" placeholder="Filtrar por id, nome, tipo…" value={query} onChange={(e) => setQuery(e.target.value)} className={`${input} mb-1 w-full text-[10px]`} />
          <div className="grid grid-cols-2 gap-1">
            <div className="max-h-36 overflow-auto rounded border border-white/[0.05]" data-testid="dbg-inspector-list">
              {list.map((e) => (
                <button key={e.id} type="button" aria-pressed={selected === e.id} onClick={() => onSelect(selected === e.id ? null : e.id)} className={`block w-full truncate px-1 py-px text-left text-[10px] hover:bg-white/[0.06] ${selected === e.id ? "bg-amber-500/10 text-foreground" : ""}`}>
                  {e.label}
                </button>
              ))}
              {!list.length ? <div className="p-1 text-[10px] text-muted-foreground">Nada encontrado.</div> : null}
            </div>
            <div className="text-[10px]">
              {current ? (
                <dl className="grid grid-cols-[auto_1fr] gap-x-1">
                  {Object.entries(current.detail).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className="truncate font-mono">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <span className="text-muted-foreground">Selecione uma entidade.</span>
              )}
            </div>
          </div>
        </>
      )}
    </Section>
  )
}

/**
 * Presets do registro: a lista É o controle (antes havia a lista e um
 * formulário "Aplicar preset" com as mesmas opções).
 */
export function PresetsPanel({ api, disabledReason }: { api: DebugToolsApi; disabledReason?: string }) {
  return (
    <Section testId="dbg-presets" title="Presets" info="Cada preset executa comandos reais do registro, em sequência, no cenário selecionado. Passe o mouse sobre um preset para ver os passos.">
      <div className="space-y-px">
        {SCENARIO_PRESETS.map((p) => (
          <div key={p.id} className="group flex items-center gap-1 rounded px-1 text-[10.5px] hover:bg-white/[0.04]" title={`${p.description}\n${p.steps.map((st) => st.command).join(" → ")}`}>
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium">{p.name}</span> <span className="text-[10px] text-muted-foreground">— {p.description}</span>
            </span>
            <button
              type="button"
              className={iconBtn}
              disabled={api.busy || Boolean(disabledReason)}
              title={disabledReason ?? `Aplicar preset: ${p.name}`}
              aria-label={`Aplicar preset ${p.name}`}
              onClick={() => void api.execute("scenario.applyPreset", { presetId: p.id })}
            >
              <Play className="size-3" />
            </button>
          </div>
        ))}
      </div>
    </Section>
  )
}

export function RenderingMetrics() {
  const snapshot = useSyncExternalStore(subscribePerformance, getPerformanceSnapshot, getServerPerformanceSnapshot)
  const t = snapshot.tracker
  return (
    <Section testId="dbg-rendering" title="Métricas reais" info="Mesma fonte do F3. Nenhum controle aqui reduz qualidade gráfica. Orçamento: 00.5; LOD: 17.3.">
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
    </Section>
  )
}

export type HistoryTab = "history" | "console"

/**
 * Área inferior recolhível: histórico do cenário + console local. Conteúdo,
 * armazenamento e o "Limpar" do console são os mesmos de antes; só o layout
 * mudou (aba e abertura podem ser controladas pelo rodapé do painel).
 */
export function HistoryConsole({ api, tab: tabProp, onTabChange, open: openProp, onOpenChange }: { api: DebugToolsApi; tab?: HistoryTab; onTabChange?: (t: HistoryTab) => void; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const [tabState, setTabState] = useState<HistoryTab>("history")
  const [openState, setOpenState] = useState(true)
  const tab = tabProp ?? tabState
  const open = openProp ?? openState
  const setTab = (t: HistoryTab) => (onTabChange ? onTabChange(t) : setTabState(t))
  const setOpen = (o: boolean) => (onOpenChange ? onOpenChange(o) : setOpenState(o))
  const history = api.sandbox?.history ?? []
  const last = tab === "history" ? history[0] : api.consoleEntries[0]
  const lastText = last ? ("simulatedLabel" in last ? `${last.command} · ${last.message}` : `${last.command} — ${last.message}`) : "Vazio."
  const tabBtn = (t: HistoryTab, label: string) => (
    <button
      type="button"
      onClick={() => {
        setTab(t)
        if (!open) setOpen(true)
      }}
      className={`rounded px-1.5 py-px text-[10px] ${tab === t ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground"}`}
    >
      {label}
    </button>
  )
  return (
    <div data-testid="dbg-history">
      <div className="flex items-center gap-1">
        <button type="button" aria-expanded={open} aria-label={open ? "Recolher histórico e console" : "Expandir histórico e console"} title={open ? "Recolher" : "Expandir"} onClick={() => setOpen(!open)} className="rounded p-0.5 text-muted-foreground hover:bg-white/10 hover:text-foreground">
          <ChevronRight className={`size-3 transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        {tabBtn("history", `Histórico do cenário (${history.length})`)}
        {tabBtn("console", `Console (${api.consoleEntries.length})`)}
        {!open ? <span className="min-w-0 flex-1 truncate font-mono text-[9.5px] text-muted-foreground/80" title={lastText}>{lastText}</span> : <span className="flex-1" />}
        {tab === "console" && open ? (
          <button type="button" className="rounded px-1 text-[10px] text-muted-foreground hover:bg-white/10 hover:text-foreground" onClick={api.clearConsole}>
            Limpar
          </button>
        ) : null}
      </div>
      <div hidden={!open} className="mt-1 max-h-36 overflow-auto font-mono text-[9.5px] leading-snug">
        {tab === "history"
          ? history.map((h) => (
              <div
                key={h.id}
                className={`border-b border-white/[0.04] py-0.5 ${h.result === "OK" ? "" : "text-red-300"}`}
                title={[h.errors.join("; "), `${h.category} · ${h.origin} · ${h.scope}${h.entity ? ` · ${h.entity}` : ""}${h.parameter ? ` · ${h.parameter}: ${String(h.oldValue)} → ${String(h.newValue)}` : ""}`].filter(Boolean).join("\n")}
              >
                <span className="text-muted-foreground">{new Date(h.at).toLocaleTimeString("pt-BR")}</span> <span className="text-sky-300/90">{h.simulatedLabel}</span> <span className="font-semibold">{h.command}</span>
 <span className={h.result === "OK" ? "text-emerald-300/80" : ""}>{h.result}</span>
                <div className="truncate text-muted-foreground" title={h.message}>{h.message}</div>
              </div>
            ))
          : api.consoleEntries.map((e) => (
              <div key={e.id} className={`border-b border-white/[0.04] py-0.5 ${e.level === "ok" ? "" : e.level === "info" ? "text-muted-foreground" : "text-red-300"}`}>
                <span className="text-muted-foreground">{new Date(e.at).toLocaleTimeString("pt-BR")}</span> [{e.origin}] <span className="font-semibold">{e.command}</span> — {e.message}
              </div>
            ))}
        {(tab === "history" ? history.length : api.consoleEntries.length) === 0 ? <div className="text-muted-foreground">Vazio.</div> : null}
      </div>
    </div>
  )
}

export function SearchResults({ hits, onOpen }: { hits: SearchHit[]; onOpen: (hit: SearchHit) => void }) {
  return (
    <div className="space-y-px" data-testid="dbg-search-results">
      {hits.map((h) => (
        <button key={`${h.kind}-${h.id}`} type="button" onClick={() => onOpen(h)} title={h.id} className={`flex w-full items-center justify-between gap-1 rounded px-1.5 py-0.5 text-left text-[10.5px] hover:bg-white/[0.06] ${h.locked ? "text-muted-foreground" : ""}`}>
          <span className="truncate">
            {h.locked ? <Lock className="mr-1 inline size-2.5" /> : null}
            <span>{h.label}</span>
          </span>
          <span className="shrink-0 text-[9px] text-muted-foreground/70">{h.kind === "module" ? "módulo" : h.kind === "command" ? "comando" : h.kind === "parameter" ? "parâmetro" : "evento"}</span>
        </button>
      ))}
      {!hits.length ? <div className="px-1.5 text-[10px] text-muted-foreground">Nada encontrado.</div> : null}
    </div>
  )
}
