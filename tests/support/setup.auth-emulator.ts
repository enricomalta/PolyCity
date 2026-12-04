import { beforeEach, vi } from "vitest"
import { FakeFirestore } from "./fakeFirestore"

// Projeto `auth-emulator` (Sprint 00.1 — P-03).
// GUARDA: só roda contra o Auth Emulator LOCAL com projeto demo-*. Aborta antes
// de qualquer cliente ser criado se houver credencial real ou host remoto.
// `firebase emulators:exec` exporta GCLOUD_PROJECT (não FIREBASE_PROJECT_ID).
const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.GCLOUD_PROJECT ?? ""
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? ""
const isLocal = (host: string) => /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host)

if (!projectId.startsWith("demo-")) {
  throw new Error(`[auth-emulator] FIREBASE_PROJECT_ID="${projectId}" não é demo-*. Use: pnpm test:emulator:auth`)
}
if (!isLocal(authHost)) {
  throw new Error(`[auth-emulator] FIREBASE_AUTH_EMULATOR_HOST="${authHost}" precisa ser local. Use: pnpm test:emulator:auth`)
}
if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_PRIVATE_KEY) {
  throw new Error("[auth-emulator] credencial real detectada (GOOGLE_APPLICATION_CREDENTIALS/FIREBASE_PRIVATE_KEY). Abortando.")
}
if (process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error("[auth-emulator] FIRESTORE_EMULATOR_HOST definido: use o projeto `emulator` para Firestore real.")
}

process.env.FIREBASE_PROJECT_ID = projectId

// Configuração PÚBLICA do SDK cliente apontando para o emulador (valores demo,
// não são segredos). Lida por lib/firebase/config.ts no import.
process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "demo-api-key"
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = `${projectId}.firebaseapp.com`
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = projectId
process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST = authHost

// Firestore: dublê em memória (fronteira externa). Auth: SDK REAL.
const db = vi.hoisted((): { current: FakeFirestore | null } => ({ current: null }))
vi.mock("firebase-admin/firestore", () => ({
  getFirestore: () => db.current,
}))

export const authEmulatorDb = new FakeFirestore()
db.current = authEmulatorDb

beforeEach(async () => {
  authEmulatorDb.reset()
  await fetch(`http://${authHost}/emulator/v1/projects/${projectId}/accounts`, { method: "DELETE" })
})
