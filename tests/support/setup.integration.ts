import { afterEach, beforeEach, vi } from "vitest"
import { TEST_PROJECT_ID, fakeDb, fakeVerifyIdToken, resetFirebaseFakes } from "./firebaseAdminFake"

// ---------------------------------------------------------------------------
// GUARDA DE AMBIENTE: os testes de integração NUNCA tocam um projeto real.
// Abortamos se houver qualquer sinal de credencial/projeto de produção.
// ---------------------------------------------------------------------------
const forbidden = ["GOOGLE_APPLICATION_CREDENTIALS", "FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]
for (const name of forbidden) {
  if (process.env[name]) {
    throw new Error(`[tests] ${name} está definido. Testes de integração em memória não podem rodar com credenciais/emulador externos.`)
  }
}
if (process.env.FIREBASE_PROJECT_ID && !process.env.FIREBASE_PROJECT_ID.startsWith("demo-")) {
  throw new Error(`[tests] FIREBASE_PROJECT_ID="${process.env.FIREBASE_PROJECT_ID}" não é um projeto demo-*. Abortando.`)
}

// Credenciais fictícias exigidas por lib/firebase/admin.ts (getServiceAccount).
// `cert` é substituído abaixo, então a chave nunca é interpretada.
process.env.FIREBASE_PROJECT_ID = TEST_PROJECT_ID
process.env.FIREBASE_CLIENT_EMAIL = "test@demo-polycity-test.iam.gserviceaccount.com"
process.env.FIREBASE_PRIVATE_KEY = "fake-private-key-for-tests"

// ---------------------------------------------------------------------------
// Dublês do SDK firebase-admin (fronteira externa). lib/firebase/admin.ts e
// lib/game/server.ts continuam sendo o código real.
// ---------------------------------------------------------------------------
vi.mock("firebase-admin/app", () => {
  const apps: Array<{ name: string }> = []
  return {
    cert: (serviceAccount: unknown) => ({ serviceAccount }),
    initializeApp: () => {
      const app = { name: "[DEFAULT]" }
      apps.push(app)
      return app
    },
    getApps: () => apps,
    getApp: () => apps[0],
  }
})

vi.mock("firebase-admin/firestore", () => ({
  getFirestore: () => fakeDb,
}))

vi.mock("firebase-admin/auth", () => ({
  getAuth: () => ({ verifyIdToken: fakeVerifyIdToken }),
}))

beforeEach(() => {
  resetFirebaseFakes()
})

afterEach(() => {
  vi.useRealTimers()
})
