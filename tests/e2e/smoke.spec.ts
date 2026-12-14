import { expect, test, type Page } from "@playwright/test"

// Smoke E2E (sem Firebase). Matriz: UI e navegador (E2E-xx).
// Executa contra o build de produção real. Nenhum backend externo é contatado:
// sem NEXT_PUBLIC_FIREBASE_*, o app usa a sessão local de convidado
// (hooks/useAuth.tsx) e as rotas /api respondem 401 por falta de token.

// Respostas HTTP de erro ESPERADAS neste modo (lista explícita, por URL):
//  - /_vercel/insights/script.js: o <Analytics /> da Vercel só é servido quando
//    o app roda na Vercel; em `next start` local responde 404 (observação O-05
//    em docs/BASELINE_0.6.0.2.md).
//  - /api/cities/* com 401: convidado local sem ID token (modo sem Firebase).
const EXPECTED_HTTP_ERRORS: Array<{ status: number; url: RegExp }> = [
  { status: 404, url: /\/_vercel\/insights\/script\.js$/ },
  { status: 401, url: /\/api\/cities\// },
]

function collectPageErrors(page: Page) {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`))
  page.on("response", (response) => {
    if (response.status() < 400) return
    const expected = EXPECTED_HTTP_ERRORS.some((item) => item.status === response.status() && item.url.test(response.url()))
    if (!expected) errors.push(`http ${response.status()}: ${response.url()}`)
  })
  page.on("console", (message) => {
    if (message.type() !== "error") return
    // Falhas de rede já são avaliadas acima, por URL e status.
    if (message.text().startsWith("Failed to load resource:")) return
    errors.push(`console: ${message.text()}`)
  })
  return errors
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, "a página não deve ter rolagem horizontal").toBeLessThanOrEqual(1)
}

test.describe("smoke sem backend", () => {
  test("E2E-01: landing carrega com marca e ação principal, sem erros inesperados", async ({ page }) => {
    const errors = collectPageErrors(page)
    await page.goto("/")
    await expect(page).toHaveTitle(/PolyCity/)
    await expect(page.getByRole("button", { name: /jogar/i }).first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    expect(errors).toEqual([])
  })

  test("E2E-02: /login carrega", async ({ page }) => {
    const errors = collectPageErrors(page)
    await page.goto("/login")
    await expect(page.locator("body")).toContainText(/PolyCity|Entrar|Google|convidado/i)
    await expectNoHorizontalOverflow(page)
    expect(errors).toEqual([])
  })

  test("E2E-03: /game e /game/mayor sem sessão redirecionam para /login", async ({ page }) => {
    await page.goto("/game")
    await expect(page).toHaveURL(/\/login$/)
    await page.goto("/game/mayor")
    await expect(page).toHaveURL(/\/login$/)
  })

  test("E2E-04: convidado local entra em /game; sem backend autenticado a UI não quebra", async ({ page }) => {
    // Sem Firebase o backend recusa a sessão. Desde a Sprint 01 (KD-13) a
    // página mostra o cartão de falha em vez do modal de criação; o fluxo
    // completo exige o emulador.
    const errors = collectPageErrors(page)
    await page.goto("/")
    await page.getByRole("button", { name: /jogar/i }).first().click()
    await expect(page).toHaveURL(/\/game$/)
    await expect(page.getByTestId("city-load-error")).toBeVisible()
    await expect(page.getByRole("button", { name: "Entrar novamente" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Criar cidade e abrir gabinete" })).toHaveCount(0)
    await page.waitForLoadState("networkidle")
    expect(errors).toEqual([])
  })
})
