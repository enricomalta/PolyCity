import { existsSync, readFileSync } from "node:fs"
import { defineConfig, devices } from "@playwright/test"

// E2E do PolyCity (Sprint 00). Ver docs/TESTES.md, seção "E2E".
//
// Dois modos:
//  1. SMOKE (padrão, `pnpm test:e2e`): app real (`next build` + `next start`)
//     SEM configuração Firebase. Nada sai da máquina; não há conta nem banco.
//  2. FLUXO COMPLETO (`pnpm test:e2e:emulator`): exige Firebase Emulator Suite
//     (auth + firestore, projeto demo-*). A ponte de Auth no cliente (P-03) foi
//     aplicada na Sprint 00.1; o Firestore Emulator precisa de Java. Sem
//     E2E_FIREBASE_EMULATOR=1 os testes `@emulator` são pulados com motivo.

// ---------------------------------------------------------------------------
// GUARDA: nunca rodar E2E contra um projeto Firebase real. O Next carrega
// automaticamente .env*, então inspecionamos o ambiente e esses arquivos.
// ---------------------------------------------------------------------------
function firebaseProjectsInEnvFiles() {
  const files = [".env", ".env.local", ".env.production", ".env.production.local"]
  const found: string[] = []
  for (const file of files) {
    if (!existsSync(file)) continue
    const match = readFileSync(file, "utf8").match(/^\s*NEXT_PUBLIC_FIREBASE_PROJECT_ID\s*=\s*"?([^"\s#]*)/m)
    if (match?.[1]) found.push(`${file}:${match[1]}`)
  }
  return found
}
const envProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
const fileProjects = firebaseProjectsInEnvFiles()
const offending = [...(envProject ? [`env:${envProject}`] : []), ...fileProjects].filter((entry) => !entry.split(":").pop()!.startsWith("demo-"))
if (offending.length > 0) {
  throw new Error(
    `[e2e] Projeto Firebase não-demo detectado (${offending.join(", ")}). ` +
      "E2E só roda sem Firebase (smoke) ou com projeto demo-* no emulador. Remova/renomeie os .env antes de rodar.",
  )
}

const PORT = Number(process.env.E2E_PORT ?? 3100)
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`

// Contorno OPCIONAL de ambiente (sandbox sem acesso ao CDN do Playwright):
// usar um Chromium já presente na máquina. Em CI usa-se `playwright install`.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined
const chromiumLaunch = executablePath ? { executablePath, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } : {}

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // Build de produção real. Em ambientes sem acesso a fonts.googleapis.com
        // use E2E_WEB_SERVER_COMMAND="node scripts/build-offline.mjs && pnpm exec next start -p 3100".
        command: process.env.E2E_WEB_SERVER_COMMAND ?? `pnpm build && pnpm exec next start -H 127.0.0.1 -p ${PORT}`,
        url: baseURL,
        timeout: 240_000,
        reuseExistingServer: !process.env.CI,
        stdout: "pipe",
        stderr: "pipe",
      },
  projects: [
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"], launchOptions: chromiumLaunch } },
    {
      // Emulação de iPhone 12 Pro no motor Chromium: referência de viewport/touch,
      // NÃO substitui Safari real em dispositivo.
      name: "chromium-iphone12pro-portrait",
      use: { ...devices["iPhone 12 Pro"], browserName: "chromium", launchOptions: chromiumLaunch },
    },
    {
      name: "chromium-iphone12pro-landscape",
      use: { ...devices["iPhone 12 Pro landscape"], browserName: "chromium", launchOptions: chromiumLaunch },
    },
    {
      // Requer `pnpm exec playwright install webkit`. Rodar com --project webkit-iphone12pro.
      name: "webkit-iphone12pro",
      use: { ...devices["iPhone 12 Pro"] },
    },
  ],
})
