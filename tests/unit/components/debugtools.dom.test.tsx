// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"

const apiRequestRaw = vi.fn()
vi.mock("@/lib/api/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/client")>()
  return { ...original, apiRequestRaw: (...args: unknown[]) => apiRequestRaw(...args) }
})

import { DebugTools } from "@/components/debug/DebugTools"
import { DevTools } from "@/components/ui/DevTools"
import { getVisualClockOverride, resetVisualClock, visualClockNow } from "@/lib/debug/visualClock"
import { getGameMinuteOfDayPrecise } from "@/lib/game/clock"
import { MODULES } from "@/lib/debug/registry"

// Matriz: Interface (UI-xx) — painel F4 do DebugTools (Sprint 02.1),
// convivência com o F3, módulos bloqueados, relógio visual e envelope enviado.

const AUTHORIZED = {
  ok: true,
  enabled: true,
  authorized: true,
  uid: "owner-uid-1",
  permissions: ["debug:read", "debug:sandbox", "debug:balance", "debug:godmode", "debug:visual", "debug:export"],
  registryVersion: "02.1.1",
  schemaVersion: 1,
  gameVersion: "0.6.0.2",
  commit: "local",
  sandboxes: [],
}

function mockStatus(body: Record<string, unknown>) {
  apiRequestRaw.mockImplementation(async (path: string) => (path === "/api/debug" ? { status: 200, body } : { status: 404, body: { ok: false, error: { code: "NOT_FOUND", message: "x" } } }))
}

beforeEach(() => {
  apiRequestRaw.mockReset()
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  act(() => resetVisualClock())
})

function pressKey(key: string) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key }))
  })
}

describe("UI — DebugTools (F4)", () => {
  it("UI-45: F4 abre o DebugTools, F3 abre o DevTools e os dois convivem abertos", async () => {
    mockStatus(AUTHORIZED)
    render(
      <>
        <DevTools />
        <DebugTools />
      </>,
    )
    expect(screen.queryByTestId("debugtools-panel")).toBeNull()
    pressKey("F4")
    expect(await screen.findByTestId("debugtools-panel")).toBeTruthy()
    pressKey("F3")
    expect(screen.getByText("POLYCITY DEVTOOLS")).toBeTruthy()
    expect(screen.getByTestId("debugtools-panel")).toBeTruthy()
    pressKey("F4")
    expect(screen.queryByTestId("debugtools-panel")).toBeNull()
    expect(screen.getByText("POLYCITY DEVTOOLS")).toBeTruthy()
  })

  it("UI-46: servidor desativado → aviso, registro navegável e nenhum comando habilitado", async () => {
    mockStatus({ ...AUTHORIZED, enabled: false, authorized: false, permissions: [] })
    render(<DebugTools />)
    pressKey("F4")
    expect((await screen.findByTestId("dbg-access-denied")).textContent).toContain("desativado neste servidor")
    const run = within(screen.getByTestId("dbg-module-debug.sandboxes")).queryAllByRole("button", { name: /Executar/ })
    for (const b of run) expect((b as HTMLButtonElement).disabled).toBe(true)
    expect(apiRequestRaw).toHaveBeenCalledTimes(1) // só o GET de status
  })

  it("UI-47: todas as categorias visíveis; módulo bloqueado mostra sprint e nenhum controle", async () => {
    mockStatus(AUTHORIZED)
    render(<DebugTools />)
    pressKey("F4")
    await screen.findByTestId("dbg-access")
    for (const m of MODULES) expect(screen.getByTestId(`dbg-nav-${m.id}`)).toBeTruthy()
    fireEvent.click(screen.getByTestId("dbg-nav-order.corruption"))
    const view = screen.getByTestId("dbg-module-order.corruption")
    expect(within(view).getByTestId("dbg-locked-module")).toBeTruthy()
    expect(view.textContent).toContain("32")
    expect(within(view).queryAllByRole("button", { name: /Executar/ })).toHaveLength(0)
    // Busca global sem acento
    fireEvent.change(screen.getByLabelText("Busca global do DebugTools"), { target: { value: "corrupcao" } })
    expect(within(screen.getByTestId("dbg-search-results")).getByText("Corrupção e abuso de poder")).toBeTruthy()
  })

  it("UI-48: relógio visual fixo muda só a aparência (indicador) e volta ao real", async () => {
    mockStatus(AUTHORIZED)
    render(<DebugTools />)
    pressKey("F4")
    await screen.findByTestId("dbg-access")
    fireEvent.click(screen.getByTestId("dbg-nav-visual.daynight"))
    const form = screen.getByTestId("dbg-command-visual.setClock")
    fireEvent.click(within(form).getByRole("button", { name: /Executar/ }))
    await waitFor(() => expect(getVisualClockOverride().mode).toBe("fixed"))
    expect(screen.getByTestId("dbg-visual-clock-indicator").textContent).toContain("fixo 18:00")
    const start = Date.UTC(2026, 0, 1)
    const real = start + 3 * 60_000 // 07:03 no relógio do jogo
    expect(getGameMinuteOfDayPrecise(start, visualClockNow(start, real))).toBeCloseTo(18 * 60, 5)
    // Nenhuma chamada de servidor para um comando local.
    expect(apiRequestRaw.mock.calls.some(([, opts]) => (opts as { method?: string } | undefined)?.method === "POST")).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao real" }))
    expect(getVisualClockOverride().mode).toBe("real")
    expect(visualClockNow(start, real)).toBe(real)
    expect(screen.queryByTestId("dbg-visual-clock-indicator")).toBeNull()
  })

  it("UI-49: comando de servidor envia commandId, sandboxId e revisão esperada; argumento inválido nem sai do navegador", async () => {
    const sandbox = {
      id: "sb_test1234",
      name: "Teste",
      origin: "blank",
      revision: 7,
      state: { money: 100, population: 0, happiness: 50, energy: 0, water: 0, citizens: [], buildings: [], regions: [], budget: { net: 1 }, clock: { day: 1, hour: 7, minute: 0 } },
      derivedHappiness: 50,
      sim: { paused: true, speed: 1, label: "Dia 1 07:00" },
      godMode: { freeConstruction: false, unlimitedMoney: false, freezeWear: false, freezeCitizens: false },
      flowFreeze: { freezeRevenue: false, freezeExpenses: false },
      happinessOverride: null,
      balanceOverrides: {},
      history: [],
      snapshots: [],
      undoDepth: 0,
      redoDepth: 0,
      integrity: { ok: true, issues: [] },
      sizeBytes: 2048,
    }
    apiRequestRaw.mockImplementation(async (path: string, opts?: { method?: string; body?: unknown }) => {
      if (opts?.method === "POST") return { status: 200, body: { ok: true, message: "feito", sandbox: { ...sandbox, revision: 8 } } }
      if (path.startsWith("/api/debug?sandboxId=")) return { status: 200, body: { ok: true, sandbox } }
      return { status: 200, body: { ...AUTHORIZED, sandboxes: [{ id: sandbox.id, name: "Teste", updatedAt: "", revision: 7, origin: "blank" }] } }
    })
    render(<DebugTools />)
    pressKey("F4")
    fireEvent.click(await screen.findByText("Teste"))
    await screen.findByTestId("dbg-state-summary")
    fireEvent.click(screen.getByTestId("dbg-nav-economy.treasury"))
    const form = screen.getByTestId("dbg-command-economy.adjustBalance")
    const amount = within(form).getByLabelText(/^Valor/)
    fireEvent.change(amount, { target: { value: "2000000000" } }) // acima do máximo do registro
    fireEvent.click(within(form).getByRole("button", { name: /Executar/ }))
    expect((await within(form).findByRole("status")).textContent).toContain("Valor")
    expect(apiRequestRaw.mock.calls.some(([, o]) => (o as { method?: string } | undefined)?.method === "POST")).toBe(false)
    fireEvent.change(amount, { target: { value: "250" } })
    fireEvent.click(within(form).getByRole("button", { name: /Executar/ }))
    await waitFor(() => expect(apiRequestRaw.mock.calls.some(([, o]) => (o as { method?: string } | undefined)?.method === "POST")).toBe(true))
    const post = apiRequestRaw.mock.calls.find(([, o]) => (o as { method?: string } | undefined)?.method === "POST")!
    const body = (post[1] as { body: Record<string, unknown> }).body
    expect(body).toMatchObject({ command: "economy.adjustBalance", sandboxId: "sb_test1234", expectedRevision: 7, origin: "ui" })
    expect(String(body.commandId)).toMatch(/^ui_[a-z0-9]+_[A-Za-z0-9]+$/)
    expect((body.args as Record<string, unknown>).amount).toBe(250)
  })
})
