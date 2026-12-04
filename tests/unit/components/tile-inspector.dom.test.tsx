// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { TileInspector } from "@/components/hud/TileInspector"
import type { Building } from "@/types/city"

// Matriz: UI (UI-xx). KD-21 (Sprint 00.1, encontrado pelo ESLint
// react-hooks/rules-of-hooks): TileInspector chamava useGame() DEPOIS do
// `return null` para tile vazio, violando a regra de hooks.
//
// Impacto real: LATENTE. O useGame atual só usa useContext (que não cria
// estado de hook), então o React não lança erro hoje; qualquer hook com estado
// adicionado ao caminho de useGame faria o inspetor quebrar ao abrir/fechar
// ("Rendered fewer/more hooks…"). Os testes verificam a regra diretamente e a
// robustez com um dublê que usa hooks com estado.
//
// useGame é a dependência externa (contexto do jogo), não o objeto sob teste.
const useGameCalls = vi.hoisted(() => ({ count: 0 }))
vi.mock("@/hooks/useGame", async () => {
  const React = await import("react")
  return {
    useGame: () => {
      useGameCalls.count++
      const [state] = React.useState({ citizens: [] })
      React.useState(0) // segundo hook com estado: torna detectável a mudança de contagem
      return { state }
    },
  }
})

beforeEach(() => {
  useGameCalls.count = 0
})
afterEach(() => cleanup())

const noop = () => undefined
const props = { onClose: noop, onVacate: noop, onCloseBuilding: noop, onOpenBuilding: noop }
const house: Building = { id: "h1", type: "HOUSE", x: 2, z: 3, rotation: 0, level: 1, occupied: false }
const tile = { x: 2, z: 3, terrain: "GRASS" as const, occupiedBy: "h1" }

describe("TileInspector", () => {
  it("UI-10 (KD-21): useGame é chamado em todo render, inclusive sem tile selecionado (regra dos hooks)", () => {
    const { container } = render(<TileInspector tile={null} building={null} {...props} />)
    expect(container.textContent).toBe("")
    expect(useGameCalls.count).toBe(1)
  })

  it("UI-11 (KD-21): aberto → fechado → aberto no mesmo componente não quebra a ordem dos hooks", () => {
    const { rerender, container } = render(<TileInspector tile={tile} building={house} {...props} />)
    expect(screen.getAllByText(/Casa/i).length).toBeGreaterThan(0)
    expect(() => rerender(<TileInspector tile={null} building={null} {...props} />)).not.toThrow()
    expect(container.textContent).toBe("")
    expect(() => rerender(<TileInspector tile={tile} building={house} {...props} />)).not.toThrow()
    expect(screen.getAllByText(/Casa/i).length).toBeGreaterThan(0)
  })
})
