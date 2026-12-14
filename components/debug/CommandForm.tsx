"use client"

import { useState } from "react"
import { Play, Star } from "lucide-react"

import { GOD_MODE_RULES } from "@/lib/debug/registry"
import type { ArgDef, CommandDef } from "@/lib/debug/types"
import type { CommandResult } from "./useDebugTools"

// Formulário genérico gerado a partir do registro de comandos: cada argumento
// vira input numérico + slider, switch, select ou texto conforme o ArgDef.
// Os mesmos limites são validados de novo no servidor.

function initialArgs(def: CommandDef, preset?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const a of def.args) {
    if (a.type === "json") continue
    if (preset && a.name in preset) out[a.name] = preset[a.name]
    else if (a.defaultValue !== undefined) out[a.name] = a.defaultValue
  }
  return out
}

function ArgInput({ arg, value, onChange, idPrefix }: { arg: ArgDef; value: unknown; onChange: (v: unknown) => void; idPrefix: string }) {
  const id = `${idPrefix}-${arg.name}`
  const label = (
    <label htmlFor={id} className="text-[10px] font-medium text-muted-foreground">
      {arg.label}
      {arg.unit ? <span className="ml-1 text-muted-foreground/70">({arg.unit})</span> : null}
      {!arg.required ? <span className="ml-1 text-muted-foreground/60">opcional</span> : null}
    </label>
  )
  if (arg.type === "boolean") {
    return (
      <div className="flex items-center justify-between gap-2 py-0.5">
        {label}
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={Boolean(value)}
          onClick={() => onChange(!value)}
          className={`relative h-4 w-7 rounded-full transition ${value ? "bg-primary" : "bg-secondary"}`}
        >
          <span className={`absolute top-0.5 size-3 rounded-full bg-background transition ${value ? "left-3.5" : "left-0.5"}`} />
        </button>
      </div>
    )
  }
  if (arg.type === "select") {
    return (
      <div className="flex flex-col gap-0.5">
        {label}
        <select id={id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className="rounded-md border border-border/60 bg-background/60 px-1.5 py-1 text-[11px]">
          {(arg.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    )
  }
  if (arg.type === "number" || arg.type === "integer") {
    const num = typeof value === "number" ? value : value === undefined || value === "" ? "" : Number(value)
    const hasRange = arg.min !== undefined && arg.max !== undefined && arg.max - arg.min <= 100_000
    return (
      <div className="flex flex-col gap-0.5">
        {label}
        <div className="flex items-center gap-1.5">
          {hasRange ? (
            <input
              aria-label={`${arg.label} (controle deslizante)`}
              type="range"
              min={arg.min}
              max={arg.max}
              step={arg.step ?? (arg.type === "integer" ? 1 : "any")}
              value={num === "" ? (arg.min ?? 0) : num}
              onChange={(e) => onChange(Number(e.target.value))}
              className="h-1 flex-1 accent-primary"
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
            className={`${hasRange ? "w-20" : "w-full"} rounded-md border border-border/60 bg-background/60 px-1.5 py-1 font-mono text-[11px]`}
          />
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-0.5">
      {label}
      <input id={id} type="text" maxLength={arg.maxLength} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className="rounded-md border border-border/60 bg-background/60 px-1.5 py-1 text-[11px]" />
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
}: {
  def: CommandDef
  disabled?: boolean
  disabledReason?: string
  favorite: boolean
  onToggleFavorite: () => void
  onRun: (args: Record<string, unknown>) => Promise<CommandResult>
  preset?: Record<string, unknown>
  compact?: boolean
}) {
  const [args, setArgs] = useState<Record<string, unknown>>(() => initialArgs(def, preset))
  const [result, setResult] = useState<CommandResult | null>(null)
  const [running, setRunning] = useState(false)
  const visibleArgs = def.args.filter((a) => a.type !== "json")
  const godOption = def.id === "godMode.set" ? GOD_MODE_RULES[String(args.option)] : null

  const run = async () => {
    setRunning(true)
    const clean = Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined && v !== ""))
    const r = await onRun(clean)
    setResult(r)
    setRunning(false)
  }

  return (
    <div className="rounded-lg border border-border/50 bg-background/30 p-2" data-testid={`dbg-command-${def.id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-foreground">{def.label}</div>
          {!compact ? <div className="text-[10px] leading-snug text-muted-foreground">{def.description}</div> : null}
        </div>
        <button type="button" onClick={onToggleFavorite} title={favorite ? "Remover dos favoritos" : "Adicionar aos favoritos"} aria-pressed={favorite} className="rounded p-0.5 text-muted-foreground hover:text-amber-400">
          <Star className={`size-3.5 ${favorite ? "fill-amber-400 text-amber-400" : ""}`} />
        </button>
      </div>
      {visibleArgs.length ? (
        <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1">
          {visibleArgs.map((a) => (
            <ArgInput key={a.name} idPrefix={def.id} arg={a} value={args[a.name]} onChange={(v) => setArgs((cur) => ({ ...cur, [a.name]: v }))} />
          ))}
        </div>
      ) : null}
      {godOption ? (
        <div className="mt-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-1.5 text-[10px] leading-snug text-amber-200">
          <div className="font-semibold">Regras suspensas:</div>
          <ul className="ml-3 list-disc">
            {godOption.rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <div>
            <span className="font-semibold">Escopo:</span> {godOption.scope}
          </div>
          <div>
            <span className="font-semibold">Término:</span> {godOption.end}
          </div>
        </div>
      ) : null}
      {def.suspendsRules?.length && !godOption ? (
        <div className="mt-1 text-[10px] text-amber-300">Suspende: {def.suspendsRules.join("; ")}</div>
      ) : null}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="font-mono text-[9px] text-muted-foreground/70">
          {def.id} · {def.executor === "client" ? "local (visual)" : "servidor"}
        </span>
        <button
          type="button"
          disabled={disabled || running}
          title={disabled ? disabledReason : undefined}
          onClick={() => void run()}
          className="flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-[10px] font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Play className="size-3" /> {running ? "Executando…" : "Executar"}
        </button>
      </div>
      {disabled && disabledReason ? <div className="mt-1 text-[10px] text-muted-foreground">{disabledReason}</div> : null}
      {result ? (
        <div role="status" className={`mt-1 rounded px-1.5 py-1 text-[10px] ${result.ok ? "bg-emerald-500/10 text-emerald-300" : "bg-destructive/10 text-destructive"}`}>
          {result.message}
        </div>
      ) : null}
    </div>
  )
}
