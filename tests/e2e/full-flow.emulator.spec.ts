import { expect, test } from "@playwright/test"

// Fluxo E2E completo (@emulator). Matriz: UI e navegador (E2E-1x).
//
// PRÉ-REQUISITOS (ver docs/TESTES.md, "E2E com emulador"):
//  - Firebase Emulator Suite (auth + firestore) com projeto demo-polycity;
//  - servidor Next iniciado com FIREBASE_PROJECT_ID=demo-polycity,
//    FIREBASE_AUTH_EMULATOR_HOST/FIRESTORE_EMULATOR_HOST e, no cliente,
//    NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-polycity +
//    NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 (ponte P-03, APLICADA na
//    Sprint 00.1: lib/firebase/emulator.ts, fail-closed fora de demo-* / localhost).
// Status Sprint 00.1: NÃO EXECUTADO — o Firestore Emulator exige Java, ausente no
// sandbox (a ponte de Auth foi validada de verdade em tests/emulator-auth, AEM-01..04).
// Construir/demolir no canvas 3D não está automatizado aqui (sem seletor estável
// no WebGL); a regra é coberta na API (GRD-I-*, CON-I-*) e na UI (UI-*).
// Sem E2E_FIREBASE_EMULATOR=1 o arquivo inteiro é pulado com o motivo explícito.

test.skip(process.env.E2E_FIREBASE_EMULATOR !== "1", "Fluxo completo requer Firebase Emulator Suite (auth+firestore, Java) — docs/TESTES.md §6.")

test("E2E-10: convidado cria cidade, vê HUD, abre gabinete e a cidade persiste após recarga", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: /jogar/i }).first().click()
  await expect(page).toHaveURL(/\/game$/)

  // Criação explícita da cidade (CityCreationModal).
  await page.getByLabel("Nome da cidade").fill("Vila E2E")
  await page.getByRole("button", { name: "Criar cidade e abrir gabinete" }).click()

  // HUD carregada com valores do servidor.
  await expect(page.getByText("Dinheiro")).toBeVisible()
  await expect(page.getByText("$5.000")).toBeVisible()

  // Gabinete: mudança de política persiste após recarga.
  await page.goto("/game/mayor")
  // Sprint 01: orçamento discriminado por dia de jogo (antes "Arrecadação / mês").
  await expect(page.getByText("Receitas / dia")).toBeVisible()
  await expect(page.getByTestId("budget-breakdown")).toBeVisible()
  await page.getByLabel("Alíquota de imposto").fill("20")
  await expect(page.getByTestId("budget-estimate")).toBeVisible()
  await page.getByRole("button", { name: "Salvar políticas" }).click()
  await expect(page.getByText("Nenhuma alteração pendente.")).toBeVisible()
  await page.reload()
  await expect(page.getByLabel("Alíquota de imposto")).toHaveValue("20")
  await page.goto("/game")
  await expect(page.getByText("Dinheiro")).toBeVisible()

  // Recarga preserva a cidade.
  await page.reload()
  await expect(page.getByText("Vila E2E")).toBeVisible()
})
