import { ApiError, apiRequestRaw } from "@/lib/api/client"
import { getActiveScenario, receiveScenarioView } from "@/lib/debug/activeScenario"
import type { SandboxView } from "@/lib/debug/server/engine"
import type { GameAction, GameResponse } from "@/types/game"

// ---------------------------------------------------------------------------
// Transporte do jogo quando a FONTE ATIVA é um cenário experimental (02.1).
//
// As ações normais do jogo viram o comando de cenário `game.action` na rota
// /api/debug (mesmo envelope, revisão esperada, idempotência por commandId).
// A cidade oficial (/api/cities/*) nunca é chamada daqui. A resposta só
// atualiza o store se ainda for o cenário ativo e não for mais antiga.
// ---------------------------------------------------------------------------

interface DebugBody {
  ok: boolean
  error?: { code: string; message: string }
  message?: string
  sandbox?: SandboxView
  duplicate?: boolean
}

export function newDebugCommandId(): string {
  const rnd = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "").slice(0, 16) : Math.random().toString(36).slice(2, 14)
  return `ui_${Date.now().toString(36)}_${rnd}`
}

export interface ScenarioFetchResult {
  status: number
  view: SandboxView | null
  error: string | null
}

export async function fetchScenarioView(sandboxId: string): Promise<ScenarioFetchResult> {
  try {
    const res = await apiRequestRaw<DebugBody>(`/api/debug?sandboxId=${encodeURIComponent(sandboxId)}`)
    if (res.status === 200 && res.body?.sandbox) return { status: 200, view: res.body.sandbox, error: null }
    return { status: res.status, view: null, error: res.body?.error?.message ?? `HTTP ${res.status}` }
  } catch (err) {
    return { status: 0, view: null, error: err instanceof ApiError ? err.message : "Falha de rede." }
  }
}

/** Busca a visão do cenário ativo e a entrega ao store (reconciliação inclusa). */
export async function refreshActiveScenario(): Promise<ScenarioFetchResult | null> {
  const current = getActiveScenario()
  if (!current) return null
  const result = await fetchScenarioView(current.id)
  if (result.view) receiveScenarioView(result.view)
  return result
}

/**
 * Executa uma ação normal do jogo no cenário ativo. Devolve no formato de
 * GameResponse para os chamadores do GameProvider não mudarem.
 */
export async function performScenarioAction(action: GameAction): Promise<GameResponse> {
  const current = getActiveScenario()
  if (!current) throw new Error("Nenhum cenário ativo.")
  const envelope = {
    commandId: newDebugCommandId(),
    command: "game.action",
    sandboxId: current.id,
    expectedRevision: current.view.revision,
    args: { action },
    origin: "ui",
  }
  const res = await apiRequestRaw<DebugBody>("/api/debug", { method: "POST", body: envelope })
  const body = res.body
  if (body?.sandbox) receiveScenarioView(body.sandbox)
  if (res.status === 409) void refreshActiveScenario()
  const latest = getActiveScenario()
  const state = body?.sandbox?.state ?? (latest?.id === current.id ? latest.view.state : current.view.state)
  return {
    success: Boolean(body?.ok),
    state,
    message: body?.message ?? body?.error?.message ?? `HTTP ${res.status}`,
  }
}

/**
 * Prompt 17 — chegadas de veículos no cenário ativo, EM LOTE: um único comando
 * `traffic.completeTrips` (sem `expectedRevision`: cada item é revalidado pelo
 * motor real e é idempotente; o commandId evita processamento duplicado).
 * Nunca uma requisição por veículo. `delivered` = o servidor processou o lote
 * (itens aceitos OU recusados por regra); rede/limite/pausa = não entregue.
 */
export async function completeScenarioTrips(
  sandboxId: string,
  trips: Array<{ type: "OCCUPY"; x: number; z: number } | { type: "ARRIVE_WORK" | "ARRIVE_HOME"; citizenId: string }>,
): Promise<{ delivered: boolean; view: SandboxView | null; message: string | null }> {
  const envelope = {
    commandId: newDebugCommandId(),
    command: "traffic.completeTrips",
    sandboxId,
    args: { batch: { trips } },
    origin: "ui",
  }
  try {
    const res = await apiRequestRaw<DebugBody>("/api/debug", { method: "POST", body: envelope })
    const body = res.body
    const view = body?.sandbox ?? null
    if (view) receiveScenarioView(view)
    const processed = res.status === 200 && view !== null && !view.sim.paused && (body?.ok === true || body?.error?.code === "REJECTED")
    return { delivered: processed, view, message: body?.message ?? body?.error?.message ?? null }
  } catch {
    return { delivered: false, view: null, message: null }
  }
}
