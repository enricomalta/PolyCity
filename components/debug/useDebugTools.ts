"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

import { ApiError, apiRequestRaw, type RawApiResponse } from "@/lib/api/client"
import { COMMAND_BY_ID } from "@/lib/debug/registry"
import { validateArgs } from "@/lib/debug/validation"
import type { ContractIssue } from "@/lib/debug/contracts"
import type { DebugPermission, IntegrityIssue } from "@/lib/debug/types"
import type { SandboxView } from "@/lib/debug/server/engine"
import { setVisualClock, type VisualClockMode } from "@/lib/debug/visualClock"
import {
  activateScenario,
  deactivateScenario,
  getActiveScenario,
  getServerActiveScenario,
  receiveScenarioView,
  subscribeActiveScenario,
} from "@/lib/debug/activeScenario"
import { fetchScenarioView, newDebugCommandId } from "@/services/game/scenarioGameService"
import { tileToWorld } from "@/lib/game/constants"
import { CAMERA_FOCUS_EVENT } from "@/lib/game/cameraFocus"

// Estado e chamadas do painel F4. Toda decisão de acesso é do servidor; este
// hook só reflete o que a rota /api/debug devolve.
//
// 02.1 (integração): o cenário selecionado NÃO é mais estado do painel. Ele é
// a FONTE ATIVA do jogo (lib/debug/activeScenario.ts): selecionar aqui faz o
// jogo inteiro (HUD, cena, trânsito, Inspector, Gabinete, relógio, luz) usar
// o cenário; fechar o F4 não o descarrega; a sincronização periódica é do
// GameProvider (uma só, com o painel aberto ou fechado).

export interface DebugStatus {
  enabled: boolean
  authorized: boolean
  uid: string
  permissions: DebugPermission[]
  registryVersion: string
  schemaVersion: number
  gameVersion: string
  commit: string
  sandboxes: { id: string; name: string; updatedAt: string; revision: number; origin: string }[]
}

export interface ConsoleEntry {
  id: string
  at: string
  level: "ok" | "rejected" | "error" | "info"
  command: string
  message: string
  origin: "server" | "local"
}

export interface CommandResult {
  ok: boolean
  message: string
  issues?: ContractIssue[]
  report?: Record<string, unknown>
  duplicate?: boolean
}

interface DebugBody {
  ok: boolean
  error?: { code: string; message: string }
  message?: string
  sandbox?: SandboxView
  report?: Record<string, unknown>
  issues?: ContractIssue[]
  duplicate?: boolean
  deleted?: string
  scenario?: unknown
}

const FAVORITES_KEY = "polycity.debugtools.favorites"
const MAX_CONSOLE = 200

const newCommandId = newDebugCommandId

function readFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string" && COMMAND_BY_ID.has(x)).slice(0, 50) : []
  } catch {
    return []
  }
}

async function fetchDebugStatus(): Promise<{ status: DebugStatus | null; error: string | null }> {
  try {
    const res = await apiRequestRaw<DebugStatus & { ok: boolean; error?: { message: string } }>("/api/debug")
    if (res.status !== 200 || !res.body) return { status: null, error: res.body?.error?.message ?? `Falha ao consultar o DebugTools (HTTP ${res.status}).` }
    return { status: res.body, error: null }
  } catch (err) {
    return { status: null, error: err instanceof ApiError ? err.message : "Falha de rede ao consultar o DebugTools." }
  }
}

export function useDebugTools(enabled: boolean) {
  const [status, setStatus] = useState<DebugStatus | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const active = useSyncExternalStore(subscribeActiveScenario, getActiveScenario, getServerActiveScenario)
  const sandbox: SandboxView | null = active?.view ?? null
  const [busy, setBusy] = useState(false)
  const [consoleEntries, setConsole] = useState<ConsoleEntry[]>([])
  // O painel só monta no navegador (após F4): ler o localStorage aqui é seguro.
  const [favorites, setFavorites] = useState<string[]>(() => (typeof window === "undefined" ? [] : readFavorites()))

  const log = useCallback((entry: Omit<ConsoleEntry, "id" | "at">) => {
    setConsole((list) => [{ ...entry, id: newCommandId(), at: new Date().toISOString() }, ...list].slice(0, MAX_CONSOLE))
  }, [])

  const toggleFavorite = useCallback((commandId: string) => {
    setFavorites((list) => {
      const next = list.includes(commandId) ? list.filter((x) => x !== commandId) : [...list, commandId]
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next))
      } catch {
        // armazenamento indisponível: favoritos ficam só na sessão
      }
      return next
    })
  }, [])

  const applyStatus = useCallback((result: { status: DebugStatus | null; error: string | null }) => {
    if (result.status) setStatus(result.status)
    setStatusError(result.error)
  }, [])

  const refreshStatus = useCallback(async () => {
    const result = await fetchDebugStatus()
    applyStatus(result)
    return result.status
  }, [applyStatus])

  // Selecionar = carregar o cenário NO JOGO. `null` = sair do cenário.
  const loadSandbox = useCallback(async (id: string | null) => {
    if (!id) {
      deactivateScenario()
      return
    }
    const result = await fetchScenarioView(id)
    if (result.view) {
      if (getActiveScenario()?.id === id) receiveScenarioView(result.view)
      else activateScenario(result.view)
    }
    else log({ level: "error", command: "sandbox.get", message: result.error ?? `HTTP ${result.status}`, origin: "server" })
  }, [log])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void fetchDebugStatus().then((result) => {
      if (!cancelled) applyStatus(result)
    })
    return () => {
      cancelled = true
    }
  }, [enabled, applyStatus])

  const runLocal = useCallback((command: string, args: Record<string, unknown>): CommandResult => {
    if (command === "visual.setClock") {
      setVisualClock({ mode: String(args.mode) as VisualClockMode, hour: Number(args.hour ?? 18), minute: Number(args.minute ?? 0), speed: Number(args.speed ?? 10) })
      const message = args.mode === "real" ? "Relógio visual: real (servidor)." : args.mode === "fixed" ? `Relógio visual fixo em ${String(args.hour ?? 18).padStart(2, "0")}:${String(args.minute ?? 0).padStart(2, "0")} (só neste navegador).` : `Relógio visual acelerado ${String(args.speed ?? 10)}× a partir de ${String(args.hour ?? 18).padStart(2, "0")}:${String(args.minute ?? 0).padStart(2, "0")}.`
      return { ok: true, message }
    }
    if (command === "camera.focus") {
      window.dispatchEvent(new CustomEvent(CAMERA_FOCUS_EVENT, { detail: { tileX: Number(args.x), tileZ: Number(args.z), x: tileToWorld(Number(args.x)), z: tileToWorld(Number(args.z)) } }))
      return { ok: true, message: `Câmera focada no tile (${String(args.x)}, ${String(args.z)}).` }
    }
    if (command === "camera.reset") {
      window.dispatchEvent(new CustomEvent(CAMERA_FOCUS_EVENT, { detail: { reset: true, x: 0, z: 0 } }))
      return { ok: true, message: "Câmera recentralizada." }
    }
    return { ok: false, message: "Comando local desconhecido." }
  }, [])

  const execute = useCallback(
    async (command: string, rawArgs: Record<string, unknown>, opts: { sandboxId?: string | null; origin?: "ui" | "import" } = {}): Promise<CommandResult> => {
      const def = COMMAND_BY_ID.get(command)
      if (!def) return { ok: false, message: "Comando fora do registro." }
      const parsed = validateArgs(def, rawArgs)
      if (!parsed.ok) {
        log({ level: "rejected", command, message: parsed.message, origin: "local" })
        return { ok: false, message: parsed.message }
      }
      if (def.executor === "client") {
        const result = runLocal(command, parsed.args)
        log({ level: result.ok ? "ok" : "error", command, message: result.message, origin: "local" })
        return result
      }
      const current = getActiveScenario()?.view ?? null
      const sandboxId = def.scope === "SANDBOX" ? (opts.sandboxId ?? current?.id ?? null) : undefined
      if (def.scope === "SANDBOX" && !sandboxId) return { ok: false, message: "Selecione ou crie um cenário experimental primeiro." }
      setBusy(true)
      try {
        const envelope: Record<string, unknown> = { commandId: newCommandId(), command, args: parsed.args, origin: opts.origin ?? "ui" }
        if (sandboxId) {
          envelope.sandboxId = sandboxId
          if (current && current.id === sandboxId) envelope.expectedRevision = current.revision
        }
        const res = await apiRequestRaw<DebugBody>("/api/debug", { method: "POST", body: envelope })
        const body = res.body
        if (body?.sandbox) {
          // Cenário NOVO (criar/importar/regressão) = selecionado = carregado
          // no jogo. Demais comandos atualizam o cenário ativo (reconciliado
          // por revisão: resposta atrasada não sobrescreve estado mais novo).
          if (def.createsSandbox) activateScenario(body.sandbox)
          else receiveScenarioView(body.sandbox)
        }
        if (command === "sandbox.delete" && body?.ok && getActiveScenario()?.id === sandboxId) {
          deactivateScenario()
        }
        if (def.createsSandbox || command === "sandbox.delete") void refreshStatus()
        const ok = Boolean(body?.ok)
        const message = body?.message ?? body?.error?.message ?? `HTTP ${res.status}`
        log({ level: ok ? "ok" : res.status >= 500 ? "error" : "rejected", command, message: body?.duplicate ? `${message} (duplicado)` : message, origin: "server" })
        if (res.status === 409 && sandboxId) void loadSandbox(sandboxId)
        return { ok, message, issues: body?.issues, report: body?.report, duplicate: body?.duplicate }
      } catch (err) {
        const message = err instanceof ApiError ? err.message : "Falha de rede."
        log({ level: "error", command, message, origin: "server" })
        return { ok: false, message }
      } finally {
        setBusy(false)
      }
    },
    [log, runLocal, refreshStatus, loadSandbox],
  )

  const exportScenario = useCallback(async (): Promise<unknown | null> => {
    const current = getActiveScenario()?.view ?? null
    if (!current) return null
    const res = await apiRequestRaw<DebugBody>(`/api/debug?sandboxId=${encodeURIComponent(current.id)}&export=scenario`)
    if (res.status === 200 && res.body?.scenario) {
      log({ level: "ok", command: "scenario.export", message: `Cenário "${current.name}" exportado.`, origin: "server" })
      return res.body.scenario
    }
    log({ level: "error", command: "scenario.export", message: res.body?.error?.message ?? `HTTP ${res.status}`, origin: "server" })
    return null
  }, [log])

  // Prompt 14 — TODAS as inconsistências do cenário (o documento guarda só as
  // primeiras INTEGRITY_STORED_LIMIT). O servidor calcula sob demanda e pagina;
  // aqui as páginas são juntadas. Somente leitura.
  const fetchAllIntegrityIssues = useCallback(async (sandboxId: string): Promise<IntegrityPageResult | null> => {
    const issues: IntegrityIssue[] = []
    let offset: number | null = 0
    let first: { revision: number; total: number } | null = null
    for (let page = 0; offset !== null && page < 1_000; page++) {
      const res: RawApiResponse<IntegrityPageBody> = await apiRequestRaw<IntegrityPageBody>(`/api/debug?sandboxId=${encodeURIComponent(sandboxId)}&integrity=all&offset=${offset}&limit=500`)
      const body: IntegrityPageBody | null = res.body
      if (res.status !== 200 || !body?.ok || !Array.isArray(body.issues)) {
        log({ level: "error", command: "integrity.list", message: body?.error?.message ?? `HTTP ${res.status}`, origin: "server" })
        return null
      }
      // O cenário mudou entre páginas: recomeça para não misturar revisões.
      if (first && body.revision !== first.revision) {
        issues.length = 0
        first = null
        offset = 0
        continue
      }
      first ??= { revision: body.revision, total: body.total }
      issues.push(...body.issues)
      offset = body.nextOffset
    }
    if (!first || offset !== null) return null
    return { revision: first.revision, total: first.total, issues }
  }, [log])

  return {
    status,
    statusError,
    sandbox,
    busy,
    consoleEntries,
    favorites,
    toggleFavorite,
    refreshStatus,
    loadSandbox,
    execute,
    exportScenario,
    fetchAllIntegrityIssues,
    log,
    clearConsole: () => setConsole([]),
  }
}

export type DebugToolsApi = ReturnType<typeof useDebugTools>

interface IntegrityPageBody {
  ok: boolean
  error?: { code: string; message: string }
  revision: number
  total: number
  nextOffset: number | null
  issues: IntegrityIssue[]
}

export interface IntegrityPageResult {
  revision: number
  total: number
  issues: IntegrityIssue[]
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
