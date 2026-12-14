import { COMMAND_BY_ID } from "./registry/commands"
import { MODULE_BY_ID } from "./registry/modules"
import type { CommandDef, CommandOrigin, DebugCommandEnvelope } from "./types"

// ---------------------------------------------------------------------------
// Validação da allowlist (Sprint 02.1). Usada pelo servidor ANTES de qualquer
// acesso ao banco e pelo cliente para mostrar erros cedo. Nunca avalia código:
// só tipos primitivos, faixas e opções do registro.
// ---------------------------------------------------------------------------

const ID_RE = /^[A-Za-z0-9_-]{8,64}$/
const SANDBOX_ID_RE = /^[A-Za-z0-9_-]{4,64}$/
const ORIGINS: readonly CommandOrigin[] = ["ui", "import", "replay", "scenario"]

/** Tamanho máximo do corpo JSON aceito pela rota (cenários incluem a cidade). */
export const MAX_DEBUG_BODY_BYTES = 900_000

export type EnvelopeValidation =
  | { ok: true; envelope: DebugCommandEnvelope; def: CommandDef }
  | { ok: false; code: "INVALID" | "UNKNOWN_COMMAND" | "LOCKED"; message: string }

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function validateArgs(def: CommandDef, raw: unknown): { ok: true; args: Record<string, unknown> } | { ok: false; message: string } {
  if (raw !== undefined && !isPlainObject(raw)) return { ok: false, message: "args deve ser um objeto." }
  const input: Record<string, unknown> = raw ?? {}
  const known = new Set(def.args.map((a) => a.name))
  for (const key of Object.keys(input)) {
    if (!known.has(key)) return { ok: false, message: `Argumento desconhecido: ${key}.` }
  }
  const out: Record<string, unknown> = {}
  for (const arg of def.args) {
    let value = input[arg.name]
    if (value === undefined || value === null || value === "") {
      if (arg.required && arg.defaultValue === undefined) return { ok: false, message: `${arg.label}: obrigatório.` }
      if (arg.defaultValue !== undefined) value = arg.defaultValue
      else continue
    }
    switch (arg.type) {
      case "number":
      case "integer": {
        if (typeof value !== "number" || !Number.isFinite(value)) return { ok: false, message: `${arg.label}: número finito esperado.` }
        if (arg.type === "integer" && !Number.isInteger(value)) return { ok: false, message: `${arg.label}: inteiro esperado.` }
        if (arg.min !== undefined && value < arg.min) return { ok: false, message: `${arg.label}: mínimo ${arg.min}.` }
        if (arg.max !== undefined && value > arg.max) return { ok: false, message: `${arg.label}: máximo ${arg.max}.` }
        break
      }
      case "boolean":
        if (typeof value !== "boolean") return { ok: false, message: `${arg.label}: verdadeiro/falso esperado.` }
        break
      case "select":
        if (typeof value !== "string" || !arg.options?.some((o) => o.value === value)) return { ok: false, message: `${arg.label}: opção inválida.` }
        break
      case "string": {
        if (typeof value !== "string") return { ok: false, message: `${arg.label}: texto esperado.` }
        const trimmed = value.trim()
        if (!trimmed) return { ok: false, message: `${arg.label}: não pode ficar vazio.` }
        if (arg.maxLength !== undefined && trimmed.length > arg.maxLength) return { ok: false, message: `${arg.label}: máximo ${arg.maxLength} caracteres.` }
        if ([...trimmed].some((ch) => ch.charCodeAt(0) < 0x20)) return { ok: false, message: `${arg.label}: caracteres de controle não permitidos.` }
        value = trimmed
        break
      }
      case "json":
        if (!isPlainObject(value)) return { ok: false, message: `${arg.label}: objeto JSON esperado.` }
        break
    }
    out[arg.name] = value
  }
  return { ok: true, args: out }
}

export function validateEnvelope(raw: unknown): EnvelopeValidation {
  if (!isPlainObject(raw)) return { ok: false, code: "INVALID", message: "Corpo inválido." }
  const allowed = new Set(["commandId", "command", "sandboxId", "expectedRevision", "args", "origin"])
  for (const key of Object.keys(raw)) if (!allowed.has(key)) return { ok: false, code: "INVALID", message: `Campo desconhecido: ${key}.` }
  const { commandId, command, sandboxId, expectedRevision, args, origin } = raw
  if (typeof commandId !== "string" || !ID_RE.test(commandId)) return { ok: false, code: "INVALID", message: "commandId inválido (8–64 caracteres [A-Za-z0-9_-])." }
  if (typeof command !== "string") return { ok: false, code: "INVALID", message: "command ausente." }
  const def = COMMAND_BY_ID.get(command)
  if (!def) return { ok: false, code: "UNKNOWN_COMMAND", message: `Comando fora da allowlist: ${command.slice(0, 64)}.` }
  if (def.executor !== "server") return { ok: false, code: "INVALID", message: "Comando local não é executado pelo servidor." }
  const mod = MODULE_BY_ID.get(def.moduleId)
  if (!mod || mod.status === "LOCKED") return { ok: false, code: "LOCKED", message: `Módulo bloqueado: ${def.moduleId}.` }
  if (def.scope === "SANDBOX") {
    if (typeof sandboxId !== "string" || !SANDBOX_ID_RE.test(sandboxId)) return { ok: false, code: "INVALID", message: "sandboxId obrigatório." }
  } else if (sandboxId !== undefined) {
    return { ok: false, code: "INVALID", message: "Este comando não aceita sandboxId." }
  }
  if (expectedRevision !== undefined && (typeof expectedRevision !== "number" || !Number.isInteger(expectedRevision) || expectedRevision < 0)) {
    return { ok: false, code: "INVALID", message: "expectedRevision inválido." }
  }
  const originValue = origin === undefined ? "ui" : origin
  if (typeof originValue !== "string" || !ORIGINS.includes(originValue as CommandOrigin)) return { ok: false, code: "INVALID", message: "origin inválido." }
  const parsed = validateArgs(def, args)
  if (!parsed.ok) return { ok: false, code: "INVALID", message: parsed.message }
  return {
    ok: true,
    def,
    envelope: {
      commandId,
      command,
      sandboxId: typeof sandboxId === "string" ? sandboxId : undefined,
      expectedRevision: typeof expectedRevision === "number" ? expectedRevision : undefined,
      args: parsed.args,
      origin: originValue as CommandOrigin,
    },
  }
}
