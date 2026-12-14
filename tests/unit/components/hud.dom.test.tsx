// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { ResourceBar } from "@/components/hud/ResourceBar"
import { GameToast } from "@/components/hud/GameToast"

// Matriz: UI (UI-xx) — componentes de HUD sem WebGL, em DOM simulado.

afterEach(() => cleanup())

describe("ResourceBar", () => {
  it("UI-01: mostra os valores autoritativos do servidor formatados em pt-BR", () => {
    render(<ResourceBar state={{ money: 12345.4, population: 1200, happiness: 63, energy: 40, water: -5 }} />)
    // Sprint 01: o caixa guarda centavos e a barra os mostra (antes: "$12.345").
    expect(screen.getByText("$12.345,40")).toBeTruthy()
    expect(screen.getByText("1.200")).toBeTruthy()
    expect(screen.getByText("63%")).toBeTruthy()
    expect(screen.getByText("+40")).toBeTruthy()
    expect(screen.getByText("-5")).toBeTruthy()
  })

  it("UI-01b: caixa em centavos (Sprint 01) — inteiro sem casas, centavos quando existem, negativo destacado", () => {
    const { rerender } = render(<ResourceBar state={{ money: 5000, population: 0, happiness: 50, energy: 0, water: 0 }} />)
    expect(screen.getByText("$5.000")).toBeTruthy()
    rerender(<ResourceBar state={{ money: 99.92, population: 0, happiness: 50, energy: 0, water: 0 }} />)
    expect(screen.getByText("$99,92")).toBeTruthy()
    rerender(<ResourceBar state={{ money: -0.3, population: 0, happiness: 50, energy: 0, water: 0 }} />)
    expect(screen.getByText("-$0,30")).toBeTruthy()
  })
})

describe("GameToast", () => {
  it("UI-02: não renderiza sem mensagem e auto-dispensa após 3,2 s", () => {
    vi.useFakeTimers()
    const onDismiss = vi.fn()
    const { rerender, container } = render(<GameToast message={null} onDismiss={onDismiss} />)
    expect(container.textContent).toBe("")
    rerender(<GameToast message="Dinheiro insuficiente." onDismiss={onDismiss} />)
    expect(screen.getByText("Dinheiro insuficiente.")).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(3199)
    })
    expect(onDismiss).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})
