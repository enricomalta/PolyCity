// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { RegressionPanel, ScenarioPanel } from "@/components/debug/panels"
import type { DebugToolsApi } from "@/components/debug/useDebugTools"

// Matriz: Interface (UI-50) — Sprint 02.1, prompt 18: limite do registro de
// replay (500 operações) visível nos painéis de exportação B e C; nada é
// descartado em silêncio.

function apiWith(sandbox: Record<string, unknown> | null): DebugToolsApi {
  return { sandbox, status: { commit: "local" }, busy: false, exportScenario: async () => null, execute: async () => ({}) } as unknown as DebugToolsApi
}

afterEach(() => cleanup())

describe("UI — registro de replay", () => {
  it("UI-50: painéis B/C mostram ocupação do registro; com operações fora do limite, alerta explícito de exportação indisponível", () => {
    const { unmount } = render(<ScenarioPanel api={apiWith({ id: "sb1", commandLogLength: 12, commandLogCapacity: 500, commandLogDropped: 0 })} />)
    expect(screen.getByText("Registro de replay: 12/500 operações")).toBeTruthy()
    expect(screen.queryByRole("alert")).toBeNull()
    unmount()

    render(
      <>
        <ScenarioPanel api={apiWith({ id: "sb1", commandLogLength: 500, commandLogCapacity: 500, commandLogDropped: 3 })} />
        <RegressionPanel api={apiWith({ id: "sb1", commandLogLength: 500, commandLogCapacity: 500, commandLogDropped: 3 })} />
      </>,
    )
    const alerts = screen.getAllByRole("alert")
    expect(alerts).toHaveLength(2)
    for (const alert of alerts) {
      expect(alert.textContent).toContain("3 operação(ões) fora do registro")
      expect(alert.textContent).toContain("exportação B/C indisponível")
    }
  })

  it("UI-50b: sem cenário ativo (ou servidor antigo sem o campo) nada é mostrado", () => {
    render(<ScenarioPanel api={apiWith(null)} />)
    expect(screen.queryByText(/Registro de replay/)).toBeNull()
    cleanup()
    render(<ScenarioPanel api={apiWith({ id: "sb1", commandLogLength: 3 })} />)
    expect(screen.queryByText(/Registro de replay/)).toBeNull()
  })
})
