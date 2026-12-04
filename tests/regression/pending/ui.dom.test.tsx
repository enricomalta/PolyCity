// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { deriveState } from "@/lib/game/economy"
import { building, policyWith } from "../../fixtures/cities"
import { T0 } from "../../support/clock"

// Defeitos conhecidos de UI testáveis sem WebGL. Fronteiras substituídas:
// hooks de contexto (useGame/useAuth), roteador do Next e serviço HTTP.
// Componentes filhos pesados (GameShell/CityCreationModal) viram marcadores.

const useGameMock = vi.fn()
vi.mock("@/hooks/useGame", () => ({ useGame: () => useGameMock() }))

const useAuthMock = vi.fn()
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => useAuthMock() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock("@/components/game/GameShell", () => ({ GameShell: () => <div>GAME_SHELL</div> }))
vi.mock("@/components/game/CityCreationModal", () => ({ CityCreationModal: () => <div>CITY_CREATION_MODAL</div> }))
const getCityMock = vi.fn()
vi.mock("@/services/game/apiGameService", () => ({ apiGameService: { getCity: (...args: unknown[]) => getCityMock(...args) } }))

afterEach(() => cleanup())

describe("KD-02 — Gabinete prevê arrecadação contando casas VAGAS; servidor conta só ocupadas · Sprint 01", () => {
  beforeEach(() => {
    // 1 casa ocupada + 1 vaga, alíquota alta para tornar a diferença visível.
    const policy = policyWith({ taxRate: 50 })
    const buildings = [building("HOUSE", 1, 1, { occupied: true }), building("HOUSE", 2, 1, { occupied: false })]
    const state = { ...deriveState(buildings, 5000, policy, T0, T0), citizens: [] }
    useGameMock.mockReturnValue({ city: { name: "Vila" }, state, status: "ready", updatePolicy: vi.fn(), renameCity: vi.fn(), pending: false })
  })

  async function renderedRevenue() {
    const { MayorPanel } = await import("@/components/mayor/MayorPanel")
    render(<MayorPanel />)
    const label = screen.getByText("Arrecadação / mês")
    return label.previousElementSibling?.textContent
  }

  it("KD-02 evidência: servidor diz $18 (pop 4) e o gabinete mostra $36 (pop 8)", async () => {
    expect(useGameMock().state.budget.taxRevenue).toBe(18)
    expect(await renderedRevenue()).toBe("$36")
  })

  it.fails("KD-02 regra desejada: a previsão do gabinete usa a mesma base do servidor", async () => {
    expect(await renderedRevenue()).toBe(`$${useGameMock().state.budget.taxRevenue}`)
  })
})

describe("KD-13 — /game trata QUALQUER erro de carregamento como 'cidade não criada' · Sprint 01", () => {
  beforeEach(async () => {
    useAuthMock.mockReturnValue({ status: "authenticated" })
    const { ApiError } = await import("@/lib/api/client")
    getCityMock.mockRejectedValue(new ApiError("SERVER", 500, "Algo deu errado."))
  })

  it("KD-13 evidência: erro 500 abre o modal de criação de cidade", async () => {
    const { default: GamePage } = await import("@/app/game/page")
    render(<GamePage />)
    await waitFor(() => expect(screen.getByText("CITY_CREATION_MODAL")).toBeTruthy())
  })

  it.fails("KD-13 regra desejada: só 404 CITY_NOT_CREATED abre a criação; outros erros mostram falha", async () => {
    const { default: GamePage } = await import("@/app/game/page")
    render(<GamePage />)
    await waitFor(() => expect(getCityMock).toHaveBeenCalled())
    await new Promise((resolve) => {
      setTimeout(resolve, 20)
    })
    expect(screen.queryByText("CITY_CREATION_MODAL")).toBeNull()
  })
})
