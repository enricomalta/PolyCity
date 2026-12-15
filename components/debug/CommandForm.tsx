"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { ChevronRight, Play, Star } from "lucide-react"

import { GOD_MODE_RULES } from "@/lib/debug/registry"
import type { ArgDef, CommandDef } from "@/lib/debug/types"
import type { CommandResult } from "./useDebugTools"

// Formulário genérico gerado a partir do registro de comandos: cada argumento
// vira input numérico + slider, switch, select ou texto conforme o ArgDef.
// Os mesmos limites são validados de novo no servidor.
//
// Layout compacto (reformulação visual): uma linha por comando com o rótulo,
// o valor atual e o botão de execução; os argumentos ficam numa seção
// expansível. A execução e a validação não mudaram.

function initialArgs(def: CommandDef, preset?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const a of def.args) {
    if (a.type === "json") continue
    if (preset && a.name in preset) out[a.name] = preset[a.name]
    else if (a.defaultValue !== undefined) out[a.name] = a.defaultValue
  }
  return out
}

export const fieldCls = "h-6 rounded border border-white/10 bg-black/30 px-1.5 text-[11px] text-foreground outline-none focus:border-amber-400/60"

/** Texto técnico do comando: vai para tooltips e "Detalhes técnicos". */
export function commandTechLine(def: CommandDef): string {
  return `${def.id} · ${def.executor === "client" ? "local (visual)" : "servidor"} · ${def.permission}`
}

function argTooltip(arg: ArgDef): string | undefined {
  const parts = [arg.unit ? `Unidade: ${arg.unit}` : null, !arg.required ? "Opcional" : null, arg.min !== undefined || arg.max !== undefined ? `Faixa: ${arg.min ?? "—"} a ${arg.max ?? "—"}` : null, arg.help ?? null].filter(Boolean)
  return parts.length ? parts.join(" · ") : undefined
}

export function Switch({ id, checked, onChange, disabled, label }: { id?: string; checked: boolean; onChange: () => void; disabled?: boolean; label?: string }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative h-4 w-7 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${checked ? "bg-amber-500" : "bg-white/15"}`}
    >
      <span className={`absolute top-0.5 size-3 rounded-full bg-white shadow transition-all ${checked ? "left-3.5" : "left-0.5"}`} />
    </button>
  )
}

function ArgInput({ arg, value, onChange, idPrefix, allowed }: { arg: ArgDef; value: unknown; onChange: (v: unknown) => void; idPrefix: string; allowed?: readonly string[] }) {
  const id = `${idPrefix}-${arg.name}`
  const label = (
    <label htmlFor={id} className="truncate text-[10px] text-muted-foreground" title={argTooltip(arg)}>
      {arg.label}
      {arg.unit ? <span className="ml-1 text-muted-foreground/60">{arg.unit}</span> : null}
    </label>
  )
  let control: ReactNode
  if (arg.type === "boolean") {
    control = (
      <div className="flex justify-end">
        <Switch id={id} checked={Boolean(value)} onChange={() => onChange(!value)} />
      </div>
    )
  } else if (arg.type === "select") {
    control = (
      <select id={id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={`${fieldCls} w-full min-w-0`}>
        {(arg.options ?? []).filter((o) => !allowed || allowed.includes(o.value)).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    )
  } else if (arg.type === "number" || arg.type === "integer") {
    const num = typeof value === "number" ? value : value === undefined || value === "" ? "" : Number(value)
    const hasRange = arg.min !== undefined && arg.max !== undefined && arg.max - arg.min <= 100_000
    control = (
      <div className="flex min-w-0 items-center gap-1.5">
        {hasRange ? (
          <input
            aria-label={`${arg.label} (controle deslizante)`}
            type="range"
            min={arg.min}
            max={arg.max}
            step={arg.step ?? (arg.type === "integer" ? 1 : "any")}
            value={num === "" ? (arg.min ?? 0) : num}
            onChange={(e) => onChange(Number(e.target.value))}
            className="h-1 min-w-0 flex-1 accent-amber-400"
          />
        ) : null}
        <input
          id={id}
          type="number"
          min={arg.min}
          max={arg.max}
          step={arg.step ?? (arg.type === "integer" ? 1 : "any")}
          value={num}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
          className={`${fieldCls} ${hasRange ? "w-16" : "w-full"} min-w-0 text-right font-mono`}
        />
      </div>
    )
  } else {
    control = <input id={id} type="text" maxLength={arg.maxLength} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={`${fieldCls} w-full min-w-0`} />
  }
  return (
    <div className={`grid items-center gap-2 py-0.5 ${arg.type === "boolean" ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"}`}>
      {label}
      {control}
    </div>
  )
}

export function ResultLine({ result }: { result: CommandResult | null }) {
  if (!result) return null
  return (
    <div role="status" className={`truncate px-1.5 pb-1 text-[10px] ${result.ok ? "text-emerald-300" : "text-red-300"}`} title={result.message}>
      {result.ok ? "✓ " : "✕ "}
      {result.message}
    </div>
  )
}

export function CommandForm({
  def,
  disabled,
  disabledReason,
  favorite,
  onToggleFavorite,
  onRun,
  preset,
  compact = false,
  defaultOpen,
  bound,
  boundArgNames,
  allowedOptions,
  highlight = false,
}: {
  def: CommandDef
  disabled?: boolean
  disabledReason?: string
  favorite: boolean
  onToggleFavorite: () => void
  onRun: (args: Record<string, unknown>) => Promise<CommandResult>
  preset?: Record<string, unknown>
  /** Sem argumentos visíveis: renderiza como botão de ação rápida. */
  compact?: boolean
  defaultOpen?: boolean
  /**
   * Argumentos preenchidos AUTOMATICAMENTE pela entidade selecionada no
   * inspetor do módulo (auditoria de redundâncias): não viram campos e não
   * exigem digitar identificador. `label` descreve o alvo.
   */
  bound?: { args: Record<string, unknown>; label: string } | null
  /** Nomes dos argumentos ligados à entidade (ocultos mesmo sem seleção). */
  boundArgNames?: readonly string[]
  /** Restringe as opções exibidas de um argumento `select` (ex.: eventos sem equivalente). */
  allowedOptions?: Readonly<Record<string, readonly string[]>>
  /** Destino de busca/favoritos: o próprio formulário é destacado (nunca uma cópia). */
  highlight?: boolean
}) {
  const [args, setArgs] = useState<Record<string, unknown>>(() => initialArgs(def, preset))
  const [result, setResult] = useState<CommandResult | null>(null)
  const [running, setRunning] = useState(false)
  const visibleArgs = def.args.filter((a) => a.type !== "json" && !boundArgNames?.includes(a.name) && !(bound && a.name in bound.args))
  const [open, setOpen] = useState(Boolean(defaultOpen ?? highlight))
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (highlight) rootRef.current?.scrollIntoView?.({ block: "nearest" })
  }, [highlight])
  const godOption = def.id === "godMode.set" ? GOD_MODE_RULES[String(args.option)] : null
  const tooltip = `${def.description}\n${commandTechLine(def)}`

  const run = async () => {
    setRunning(true)
    const clean = Object.fromEntries(Object.entries({ ...args, ...(bound?.args ?? {}) }).filter(([, v]) => v !== undefined && v !== ""))
    const r = await onRun(clean)
    setResult(r)
    setRunning(false)
  }

  const runTitle = disabled ? disabledReason : running ? "Executando…" : `Executar: ${def.label}${bound ? ` — ${bound.label}` : ""}`
  const ring = highlight ? " ring-1 ring-amber-500/40" : ""

  if (compact || visibleArgs.length === 0) {
    return (
      <div ref={rootRef} className={`group inline-flex items-center rounded${ring}`} data-testid={`dbg-command-${def.id}`} data-highlight={highlight || undefined}>
        <button
          type="button"
          disabled={disabled || running}
          title={`${runTitle ?? ""}\n${tooltip}${result ? `\nÚltimo resultado: ${result.message}` : ""}`}
          aria-label={`Executar ${def.label}`}
          onClick={() => void run()}
          className={`flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-medium transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 ${result ? (result.ok ? "border-emerald-500/50" : "border-red-500/50") : "border-white/10"}`}
        >
          <Play className="size-2.5" />
          {def.label}
        </button>
        <button type="button" onClick={onToggleFavorite} title={favorite ? "Remover dos favoritos" : "Adicionar aos favoritos"} aria-pressed={favorite} className={`ml-0.5 rounded p-0.5 ${favorite ? "text-amber-400" : "text-muted-foreground/0 group-hover:text-muted-foreground"} hover:text-amber-400`}>
          <Star className={`size-3 ${favorite ? "fill-amber-400" : ""}`} />
        </button>
        {result ? <span role="status" className="sr-only">{result.message}</span> : null}
      </div>
    )
  }

  return (
    <div ref={rootRef} className={`group rounded-md ${open ? "bg-white/[0.04]" : "hover:bg-white/[0.03]"}${ring}`} data-testid={`dbg-command-${def.id}`} data-highlight={highlight || undefined}>
      <div className="flex items-center gap-1 px-1 py-0.5">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} title={tooltip} className="flex min-w-0 flex-1 items-center gap-1 text-left">
          <ChevronRight className={`size-3 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />
          <span className="truncate text-[11px] font-medium text-foreground">{def.label}</span>
        </button>
        <button type="button" onClick={onToggleFavorite} title={favorite ? "Remover dos favoritos" : "Adicionar aos favoritos"} aria-pressed={favorite} className={`rounded p-0.5 ${favorite ? "text-amber-400" : "text-muted-foreground/0 group-hover:text-muted-foreground"} hover:text-amber-400`}>
          <Star className={`size-3 ${favorite ? "fill-amber-400" : ""}`} />
        </button>
        <button
          type="button"
          disabled={disabled || running}
          title={runTitle}
          aria-label={`Executar ${def.label}`}
          onClick={() => void run()}
          className="flex size-6 shrink-0 items-center justify-center rounded bg-amber-500/90 text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted-foreground"
        >
          <Play className={`size-3 ${running ? "animate-pulse" : ""}`} />
        </button>
      </div>
      <div hidden={!open} className="px-1.5 pb-1.5 pl-5">
        {bound ? (
          <div className="truncate py-0.5 text-[10px] text-muted-foreground" data-testid="dbg-bound-target" title="Preenchido pela seleção do inspetor deste módulo">
            Alvo: <span className="text-foreground/90">{bound.label}</span>
          </div>
        ) : null}
        {visibleArgs.map((a) => (
          <ArgInput key={a.name} idPrefix={def.id} arg={a} value={args[a.name]} allowed={allowedOptions?.[a.name]} onChange={(v) => setArgs((cur) => ({ ...cur, [a.name]: v }))} />
        ))}
        {godOption ? (
          <div className="mt-1 rounded border border-amber-500/30 bg-amber-500/5 px-1.5 py-1 text-[10px] leading-snug text-amber-200/90">
            <div>
              <span className="font-semibold">Regras suspensas:</span> {godOption.rules.join("; ")}
            </div>
            <div className="text-amber-200/70">
              <span className="font-semibold">Escopo:</span> {godOption.scope} · <span className="font-semibold">Término:</span> {godOption.end}
            </div>
          </div>
        ) : null}
        {def.suspendsRules?.length && !godOption ? <div className="mt-1 text-[10px] text-amber-300/90">Suspende: {def.suspendsRules.join("; ")}</div> : null}
      </div>
      <ResultLine result={result} />
    </div>
  )
}
