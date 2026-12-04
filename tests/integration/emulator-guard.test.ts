import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getApps } from "firebase-admin/app"

// Matriz: API/segurança (API-I-xx) — P-03 (Sprint 00.1), lado servidor.
// lib/firebase/admin.ts é o código real; o SDK firebase-admin é o dublê de
// tests/support/setup.integration.ts. Cada teste recarrega o módulo para
// reproduzir a inicialização de um processo novo. O dublê do SDK mantém a
// lista de apps durante o arquivo, então o único teste que INICIALIZA um app
// (API-I-22) fica por último e API-I-23 verifica a pré-condição.

beforeEach(() => {
  vi.resetModules()
})
afterEach(() => {
  vi.unstubAllEnvs()
})

async function loadAdmin() {
  return import("@/lib/firebase/admin")
}

describe("guarda do emulador no servidor", () => {
  it("API-I-23: sem variáveis de emulador o caminho de produção continua exigindo a service account", async () => {
    expect(getApps()).toHaveLength(0) // pré-condição: nenhum app inicializado neste arquivo
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "")
    const admin = await loadAdmin()
    expect(() => admin.getAdminApp()).toThrow(/Firebase Admin não está configurado/)
  })

  it("API-I-20: FIREBASE_AUTH_EMULATOR_HOST com projeto NÃO demo → a inicialização falha (sem aceitar tokens não assinados)", async () => {
    vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099")
    vi.stubEnv("FIREBASE_PROJECT_ID", "polycity-prod")
    const admin = await loadAdmin()
    expect(() => admin.getAdminApp()).toThrow(/\[firebase-emulator\].*demo-\*/)
    // Falha fechada também na borda HTTP: o token é recusado (401), nunca aceito.
    await expect(admin.verifyBearer("Bearer token-nao-assinado")).rejects.toBeInstanceOf(admin.UnauthenticatedError)
  })

  it("API-I-21: FIRESTORE_EMULATOR_HOST remoto → a inicialização falha", async () => {
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", "10.0.0.5:8080")
    vi.stubEnv("FIREBASE_PROJECT_ID", "demo-polycity")
    const admin = await loadAdmin()
    expect(() => admin.adminDb()).toThrow(/não é um host local/)
  })

  it("API-I-22: emulador local + demo-* inicializa SEM service account (nenhuma credencial necessária)", async () => {
    vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099")
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080")
    vi.stubEnv("FIREBASE_PROJECT_ID", "demo-polycity")
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", "")
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "")
    const admin = await loadAdmin()
    expect(() => admin.getAdminApp()).not.toThrow()
  })

})
