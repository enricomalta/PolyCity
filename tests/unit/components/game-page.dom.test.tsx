// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { ApiError } from "@/lib/api/client"

// Matriz: UI (UI-xx) — tratamento de erros ao abrir /game.
// KD-13 (promovido na Sprint 01 de tests/regression/pending/ui.dom.test.tsx):
// qualquer erro de carregamento abria a criação de cidade. Fronteiras
// substituídas: useAuth, roteador do Next, serviço HTTP e os filhos pesados
// (GameShell/CityCreationModal viram marcadores). A página é a real.

const useAuthMock = vi.fn()
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => useAuthMock() }))
const replaceMock = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: replaceMock, push: vi.fn() }) }))
vi.mock("@/components/game/GameShell", () => ({ GameShell: () => <div>GAME_SHELL</div> }))
vi.mock("@/components/game/CityCreationModal", () => ({ CityCreationModal: () => <div>CITY_CREATION_MODAL</div> }))
const getCityMock = vi.fn()
vi.mock("@/services/game/apiGameService", () => ({ apiGameService: { getCity: (...args: unknown[]) => getCityMock(...args) } }))

const logoutMock = vi.fn()

beforeEach(() => {
  getCityMock.mockReset()
  logoutMock.mockReset()
  useAuthMock.mockReturnValue({ status: "authenticated", logout: logoutMock })
})
afterEach(() => cleanup())

async function renderPage() {
  const { default: GamePage } = await import("@/app/game/page")
  return render(<GamePage />)
}

describe("/game — carregamento da cidade (KD-13)", () => {
  it("UI-30: só 404 CITY_NOT_CREATED abre a criação de cidade", async () => {
    getCityMock.mockRejectedValue(new ApiError("NOT_FOUND", 404, "CITY_NOT_CREATED"))
    await renderPage()
    await waitFor(() => expect(screen.getByText("CITY_CREATION_MODAL")).toBeTruthy())
    expect(screen.queryByTestId("city-load-error")).toBeNull()
  })

  it("UI-31: erro 500 mostra a falha (sem modal de criação) e 'Tentar novamente' refaz a leitura", async () => {
    getCityMock.mockRejectedValueOnce(new ApiError("SERVER", 500, "Algo deu errado."))
    getCityMock.mockResolvedValueOnce({})
    await renderPage()
    await waitFor(() => expect(screen.getByTestId("city-load-error")).toBeTruthy())
    expect(screen.queryByText("CITY_CREATION_MODAL")).toBeNull()
    expect(screen.getByText("Algo deu errado.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    await waitFor(() => expect(screen.getByText("GAME_SHELL")).toBeTruthy())
    expect(getCityMock).toHaveBeenCalledTimes(2)
  })

  it("UI-32: 401 oferece entrar novamente (logout → login), nunca a criação", async () => {
    getCityMock.mockRejectedValue(new ApiError("UNAUTHENTICATED", 401, "Sua sessão expirou."))
    await renderPage()
    await waitFor(() => expect(screen.getByTestId("city-load-error")).toBeTruthy())
    expect(screen.queryByText("CITY_CREATION_MODAL")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Entrar novamente" }))
    expect(logoutMock).toHaveBeenCalledTimes(1)
  })

  it("UI-33: outro 404 (sem CITY_NOT_CREATED) e falha de rede também não abrem a criação", async () => {
    for (const error of [new ApiError("NOT_FOUND", 404, "Recurso não encontrado."), new ApiError("NETWORK", 0, "Não foi possível conectar ao servidor.")]) {
      getCityMock.mockRejectedValueOnce(error)
      const view = await renderPage()
      await waitFor(() => expect(screen.getByTestId("city-load-error")).toBeTruthy())
      expect(screen.queryByText("CITY_CREATION_MODAL")).toBeNull()
      view.unmount()
    }
  })

  it("UI-34: sem sessão redireciona para /login sem consultar a cidade", async () => {
    useAuthMock.mockReturnValue({ status: "unauthenticated", logout: logoutMock })
    await renderPage()
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/login"))
    expect(getCityMock).not.toHaveBeenCalled()
  })
})
