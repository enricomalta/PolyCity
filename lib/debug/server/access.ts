import "server-only"
import { ALL_DEBUG_PERMISSIONS, type DebugPermission } from "../types"

// ---------------------------------------------------------------------------
// Autorização do DebugTools (Sprint 02.1) — docs/DEBUGTOOLS_SEGURANCA.md.
//
// Duas condições explícitas, avaliadas SOMENTE no servidor:
//  1. DEBUGTOOLS_ENABLED === "true"  (qualquer outro valor/ausência = desligado)
//  2. o uid do ID token verificado está em DEBUGTOOLS_ALLOWED_UIDS
//     (lista separada por vírgula; "uid" = todas as permissões,
//      "uid:read" = somente leitura e visual local).
// NODE_ENV não participa da decisão. F4 ou qualquer estado do cliente também
// não: o painel só reflete o que o servidor responde.
// ---------------------------------------------------------------------------

export interface DebugAccess {
  enabled: boolean
  authorized: boolean
  permissions: DebugPermission[]
  reason: "DISABLED" | "NOT_ALLOWED" | null
}

type Env = Record<string, string | undefined>

const READ_ONLY: DebugPermission[] = ["debug:read", "debug:visual"]

export function isDebugToolsEnabled(env: Env = process.env): boolean {
  return env.DEBUGTOOLS_ENABLED === "true"
}

/** uid → permissões. Entradas malformadas são ignoradas (nunca ampliam acesso). */
export function parseAllowlist(raw: string | undefined): Map<string, DebugPermission[]> {
  const out = new Map<string, DebugPermission[]>()
  for (const entry of (raw ?? "").split(",")) {
    const trimmed = entry.trim()
    if (!trimmed) continue
    const [uid, role, ...rest] = trimmed.split(":")
    if (rest.length || !/^[A-Za-z0-9_-]{6,128}$/.test(uid)) continue
    if (role === undefined) out.set(uid, [...ALL_DEBUG_PERMISSIONS])
    else if (role === "read") out.set(uid, [...READ_ONLY])
  }
  return out
}

export function resolveDebugAccess(uid: string, env: Env = process.env): DebugAccess {
  if (!isDebugToolsEnabled(env)) return { enabled: false, authorized: false, permissions: [], reason: "DISABLED" }
  const permissions = parseAllowlist(env.DEBUGTOOLS_ALLOWED_UIDS).get(uid)
  if (!permissions) return { enabled: true, authorized: false, permissions: [], reason: "NOT_ALLOWED" }
  return { enabled: true, authorized: true, permissions, reason: null }
}

/** Commit do build (variável de sistema da Vercel; "local" fora dela). */
export function currentCommit(env: Env = process.env): string {
  const sha = env.VERCEL_GIT_COMMIT_SHA
  return typeof sha === "string" && /^[0-9a-f]{7,40}$/i.test(sha) ? sha : "local"
}
