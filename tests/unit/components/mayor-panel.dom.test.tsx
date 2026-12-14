// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { DEFAULT_POLICY, computeBudget, deriveState } from "@/lib/game/economy"
import { TAX_RATE_LIMITS } from "@/lib/game/balance"
import type { CityState } from "@/types/city"
import { building, citizen, clonePolicy, roadLine } from "../../fixtures/cities"
import { T0 } from "../../support/clock"

// Matriz: UI (UI-xx) — Gabinete do Prefeito em DOM simulado. A fronteira
// substituída é só o contexto useGame (estado vindo do servidor); o painel e
// computeBudget são os reais.
// KD-02 (promovido na Sprint 01 de tests/regression/pending/ui.dom.test.tsx):
// o Gabinete somava a capacidade das casas VAGAS e mostrava o dobro do
// servidor ($36 × $18).

const useGameMock = vi.fn()
vi.mock("@/hooks/useGame", () => ({ useGame: () => useGameMock() }))

afterEach(() => cleanup())

const money = (n: number) => `${n < 0 ? "-" : ""}$${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(n))}`

// 1 casa ocupada (com 1 trabalhador e 1 desempregado) + 1 casa vaga + loja,
// em rede ligada à borda (gera imposto de energia/água e importação).
function serverState(cash = 5000): CityState {
  const buildings = [
    ...roadLine([0, 10], [3, 10]),
    ...[0, 1, 2, 3].flatMap((x) => [building("ELECTRIC_GRID", x, 10), building("SEWER_NETWORK", x, 10)]),
    building("HOUSE", 1, 11, { occupied: true }),
    building("HOUSE", 2, 11, { occupied: false }),
    building("SHOP", 3, 11),
  ]
  const citizens = [
    citizen("w1", "fx_house_1_11", { employed: true, workplaceBuildingId: "fx_shop_3_11" }),
    citizen("u1", "fx_house_1_11", { employed: false }),
  ]
  // Exatamente o que o servidor monta em docToState (mesmo contexto).
  return deriveState(buildings, cash, clonePolicy(), T0, T0, { citizens, regions: [] })
}

function cardValue(label: string) {
  return screen.getByText(label).previousElementSibling?.textContent
}

function renderPanel(state: CityState) {
  useGameMock.mockReturnValue({ city: { name: "Vila" }, state, status: "ready", updatePolicy: vi.fn(), renameCity: vi.fn(), pending: false })
  return import("@/components/mayor/MayorPanel").then(({ MayorPanel }) => render(<MayorPanel />))
}

describe("Gabinete — mesma fonte de cálculo do servidor", () => {
  let state: CityState
  beforeEach(() => {
    state = serverState()
  })

  it("UI-20: população e totais do Gabinete são os do servidor; casa vaga não conta (KD-02)", async () => {
    await renderPanel(state)
    expect(state.population).toBe(4) // a casa vaga ficaria 8 na regra antiga
    expect(cardValue("População")).toBe("4")
    expect(cardValue("Receitas / dia")).toBe(money(state.budget.totalRevenue))
    expect(cardValue("Despesas / dia")).toBe(money(state.budget.totalExpenses))
    expect(cardValue("Saldo / dia")).toBe(`${state.budget.net >= 0 ? "+" : ""}${money(state.budget.net)}`)
    expect(screen.queryByTestId("budget-estimate")).toBeNull()
  })

  it("UI-21: cada rubrica exibida corresponde ao orçamento do servidor, com a base efetiva", async () => {
    await renderPanel(state)
    const line = (id: string) => within(screen.getByTestId(id))
    expect(line("budget-income-tax").getByText(money(state.budget.revenue.incomeTax))).toBeTruthy()
    expect(line("budget-income-tax").getByText(/1 trabalhadores/)).toBeTruthy()
    expect(line("budget-consumption-tax").getByText(money(state.budget.revenue.consumptionTax))).toBeTruthy()
    expect(line("budget-energy-tax").getByText(money(state.budget.revenue.energyTax))).toBeTruthy()
    expect(line("budget-upkeep").getByText(money(state.budget.expenses.upkeep))).toBeTruthy()
    expect(line("budget-energy-import").getByText(money(state.budget.expenses.energyImport))).toBeTruthy()
    expect(line("budget-service-roads").getByText(money(state.budget.expenses.services.roads))).toBeTruthy()
    expect(screen.getByTestId("budget-per-tick").textContent).toContain(`${state.budget.netPerTick >= 0 ? "+" : ""}${money(state.budget.netPerTick)}`)
  })

  it("UI-22: rascunho é marcado como estimativa e usa computeBudget com os mesmos dados (prévia = servidor)", async () => {
    await renderPanel(state)
    fireEvent.change(screen.getByLabelText(/Média · imposto/), { target: { value: "20" } })
    expect(screen.getByTestId("budget-estimate")).toBeTruthy()
    const draft = { ...clonePolicy(), classTaxRates: { ...DEFAULT_POLICY.classTaxRates, MIDDLE: 20 } }
    const expected = computeBudget({ buildings: state.buildings, citizens: state.citizens, regions: state.regions, policy: draft })
    expect(expected.revenue.incomeTax).toBeGreaterThan(state.budget.revenue.incomeTax)
    expect(cardValue("Receitas / dia")).toBe(money(expected.totalRevenue))
    expect(within(screen.getByTestId("budget-income-tax")).getByText(money(expected.revenue.incomeTax))).toBeTruthy()
  })

  it("UI-24: interface usa os mesmos limites do backend (0–100%) e aceita alíquotas extremas", async () => {
    await renderPanel(state)
    const slider = screen.getByLabelText("Alíquota de imposto")
    expect(slider.getAttribute("min")).toBe(String(TAX_RATE_LIMITS.income.min))
    expect(slider.getAttribute("max")).toBe(String(TAX_RATE_LIMITS.income.max))
    for (const label of [/Baixa · imposto/, /Média · imposto/, /Alta · imposto/]) {
      expect(screen.getByLabelText(label).getAttribute("max")).toBe(String(TAX_RATE_LIMITS.income.max))
    }
    for (const label of [/Consumo · alíquota/, /Energia · alíquota/, /Água · alíquota/, /Combustível · alíquota/]) {
      expect(screen.getByLabelText(label).getAttribute("max")).toBe(String(TAX_RATE_LIMITS.selective.max))
    }
    // 85% é aceito no rascunho (antes o painel cortava em 50%); 150% é normalizado para 100%.
    fireEvent.change(screen.getByLabelText(/Média · imposto/), { target: { value: "85" } })
    expect(screen.getByLabelText<HTMLInputElement>(/Média · imposto/).value).toBe("85")
    fireEvent.change(screen.getByLabelText(/Consumo · alíquota/), { target: { value: "150" } })
    expect(screen.getByLabelText<HTMLInputElement>(/Consumo · alíquota/).value).toBe("100")
    fireEvent.change(slider, { target: { value: "100" } })
    expect((slider as HTMLInputElement).value).toBe("100")
  })

  it("UI-25: a 100% a prévia do Gabinete continua idêntica ao cálculo do servidor (renda = salário dos empregados)", async () => {
    await renderPanel(state)
    fireEvent.change(screen.getByLabelText("Alíquota de imposto"), { target: { value: "100" } })
    const draft = {
      ...clonePolicy(),
      taxRate: 100,
      classTaxRates: { LOW: 100, MIDDLE: 100, HIGH: 100 },
      selectiveTaxes: { consumption: 100, energy: 100, water: 100, fuel: 100 },
    }
    const expected = computeBudget({ buildings: state.buildings, citizens: state.citizens, regions: state.regions, policy: draft })
    expect(expected.revenue.incomeTax).toBe(state.budget.bases.workers * DEFAULT_POLICY.prices.salary.MIDDLE)
    expect(cardValue("Receitas / dia")).toBe(money(expected.totalRevenue))
    expect(within(screen.getByTestId("budget-income-tax")).getByText(money(expected.revenue.incomeTax))).toBeTruthy()
  })

  it("UI-23: caixa negativo é avisado no Gabinete (construções bloqueadas)", async () => {
    await renderPanel(serverState(-12.5))
    expect(screen.getByTestId("budget-negative").textContent).toContain(money(-12.5))
  })
})
