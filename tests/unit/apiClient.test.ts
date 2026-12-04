import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Matriz: API/persistência — lado cliente (API-C-xx).
// Fronteiras substituídas: SDK Firebase do navegador (getIdToken) e fetch.

const getIdToken = vi.fn<() => Promise<string | null>>()
vi.mock("@/lib/firebase/auth", () => ({ getIdToken: () => getIdToken() }))

// vi.mock é içado acima dos imports pelo Vitest, então os módulos abaixo já
// recebem o getIdToken substituído.
import { ApiError, apiRequest, friendlyMessage } from "@/lib/api/client"
import { apiGameService } from "@/services/game/apiGameService"

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
}

describe("lib/api/client — apiRequest", () => {
  const fetchMock = vi.fn<typeof fetch>()
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock)
    fetchMock.mockReset()
    getIdToken.mockReset()
  })
  afterEach(() => vi.unstubAllGlobals())

  it("API-C-01: envia Bearer token quando há sessão", async () => {
    getIdToken.mockResolvedValue("tok-123")
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }))
    await apiRequest("/api/x")
    const [, init] = fetchMock.mock.calls[0]
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer tok-123")
  })

  it("API-C-02: sem sessão não envia Authorization", async () => {
    getIdToken.mockResolvedValue(null)
    fetchMock.mockResolvedValue(jsonResponse(200, {}))
    await apiRequest("/api/x")
    expect((fetchMock.mock.calls[0][1]?.headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it.each([
    [401, "UNAUTHENTICATED"],
    [403, "FORBIDDEN"],
    [404, "NOT_FOUND"],
    [409, "CONFLICT"],
    [500, "SERVER"],
  ] as const)("API-C-03: HTTP %i → ApiError %s com mensagem do servidor", async (status, code) => {
    getIdToken.mockResolvedValue("t")
    fetchMock.mockResolvedValue(jsonResponse(status, { message: "msg do servidor" }))
    await expect(apiRequest("/api/x")).rejects.toMatchObject({ code, status, message: "msg do servidor" })
  })

  it("API-C-04: falha de rede vira ApiError NETWORK", async () => {
    getIdToken.mockResolvedValue("t")
    fetchMock.mockRejectedValue(new TypeError("fetch failed"))
    const error: unknown = await apiRequest("/api/x").catch((err: unknown) => err)
    expect(error).toBeInstanceOf(ApiError)
    if (!(error instanceof ApiError)) return
    expect(error.code).toBe("NETWORK")
    expect(error.message).toBe(friendlyMessage("NETWORK"))
  })

  it("API-C-05: corpo de erro não-JSON usa mensagem amigável padrão", async () => {
    getIdToken.mockResolvedValue("t")
    fetchMock.mockResolvedValue(new Response("<html>", { status: 500 }))
    await expect(apiRequest("/api/x")).rejects.toMatchObject({ code: "SERVER", message: friendlyMessage("SERVER") })
  })

  it("API-C-06: apiGameService envia somente intenções para as rotas /api/cities/:id", async () => {
    getIdToken.mockResolvedValue("t")
    fetchMock.mockImplementation(async () => jsonResponse(200, { success: true }))
    await apiGameService.performAction("me", { type: "BUILD", buildingType: "ROAD", x: 1, z: 2, rotation: 0 })
    await apiGameService.renameCity("me", "Nova")
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method, JSON.parse(String(init?.body))])).toEqual([
      ["/api/cities/me/actions", "POST", { type: "BUILD", buildingType: "ROAD", x: 1, z: 2, rotation: 0 }],
      ["/api/cities/me/actions", "POST", { type: "RENAME_CITY", name: "Nova" }],
    ])
  })
})
