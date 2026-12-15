// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { EntityInspector } from "@/components/debug/panels"
import type { DebugToolsApi } from "@/components/debug/useDebugTools"
import { building, citizen } from "../../fixtures/cities"

// Matriz: Interface (UI-51) — Sprint 02.1, prompt 18: no Inspetor, o estado
// HOME (deslocamento) não é apresentado como prova de moradia válida.

afterEach(() => cleanup())

describe("UI — Inspetor: moradia conferida", () => {
  it("UI-51: cidadão em HOME com casa demolida aparece com moradia inexistente (inconsistência); morador válido aparece normal", () => {
    const buildings = [building("HOUSE", 5, 5, { occupied: true }), building("SHOP", 8, 7)]
    const citizens = [
      citizen("valido", "fx_house_5_5", { name: "Válido", employed: true, workplaceBuildingId: "fx_shop_8_7", workState: "HOME" }),
      citizen("orfao", "b_demolida", { name: "Órfão", employed: true, workplaceBuildingId: "fx_shop_8_7", workState: "HOME" }),
    ]
    const api = { sandbox: { id: "sb1", state: { buildings, citizens, regions: [] } }, status: { commit: "local" }, busy: false } as unknown as DebugToolsApi
    render(<EntityInspector api={api} onPick={() => undefined} />)
    fireEvent.click(screen.getByRole("button", { name: "Cidadãos" }))
    fireEvent.click(screen.getByRole("button", { name: /Órfão/ }))
    expect(screen.getByText("b_demolida (inexistente — inconsistência de integridade)")).toBeTruthy()
    expect(screen.getByText("HOME")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /Válido/ }))
    expect(screen.getByText("fx_house_5_5")).toBeTruthy()
    expect(screen.queryByText(/inconsistência de integridade/)).toBeNull()
  })
})
