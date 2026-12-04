import type { DecodedIdToken } from "firebase-admin/auth"
import { FakeFirestore } from "./fakeFirestore"

// Estado compartilhado dos dublês do SDK firebase-admin usados pelos projetos
// `integration` e `regression-pending` (ver tests/support/setup.integration.ts).
//
// - Firestore: FakeFirestore em memória.
// - Auth: verifyIdToken aceita somente tokens registrados pelo teste. Qualquer
//   outro token é rejeitado exatamente como um token inválido/expirado.
//
// Nenhuma credencial real é usada; o projectId é sempre `demo-*`.

export const TEST_PROJECT_ID = "demo-polycity-test"

export const fakeDb = new FakeFirestore()

const tokens = new Map<string, DecodedIdToken>()

export function makeDecodedToken(uid: string, extra: Partial<DecodedIdToken> = {}): DecodedIdToken {
  const nowSeconds = Math.floor(Date.now() / 1000)
  return {
    uid,
    sub: uid,
    aud: TEST_PROJECT_ID,
    iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
    auth_time: nowSeconds,
    email: `${uid}@example.test`,
    name: `Prefeito ${uid}`,
    firebase: { identities: {}, sign_in_provider: "password" },
    ...extra,
  }
}

// Registra um usuário de teste e devolve o header Authorization a usar.
export function registerTestUser(uid: string, extra: Partial<DecodedIdToken> = {}) {
  const token = `test-token-${uid}`
  tokens.set(token, makeDecodedToken(uid, extra))
  return { uid, token, authorization: `Bearer ${token}`, decoded: tokens.get(token)! }
}

export async function fakeVerifyIdToken(token: string): Promise<DecodedIdToken> {
  const decoded = tokens.get(token)
  if (!decoded) {
    const error = new Error("Decoding Firebase ID token failed.") as Error & { code: string }
    error.code = "auth/argument-error"
    throw error
  }
  return decoded
}

export function resetFirebaseFakes() {
  fakeDb.reset()
  tokens.clear()
}
