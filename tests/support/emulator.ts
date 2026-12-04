// Utilitários do projeto `emulator`: contas no Auth Emulator e limpeza do
// Firestore Emulator via REST local. Só funcionam com hosts localhost (a guarda
// em setup.emulator.ts já abortou qualquer outra configuração).
const projectId = process.env.FIREBASE_PROJECT_ID!
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST!
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST!

export async function emulatorSignUp(email: string, password = "senha-de-teste-123") {
  const res = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  if (!res.ok) throw new Error(`[emulator] signUp falhou: ${res.status} ${await res.text()}`)
  const body = (await res.json()) as { idToken: string; localId: string }
  return { uid: body.localId, authorization: `Bearer ${body.idToken}` }
}

export async function resetEmulators() {
  await fetch(`http://${firestoreHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" })
  await fetch(`http://${authHost}/emulator/v1/projects/${projectId}/accounts`, { method: "DELETE" })
}

/** Leitura DIRETA do Firestore como um cliente não-admin (sujeita a firestore.rules). */
export async function clientRestGet(path: string, idToken?: string) {
  return fetch(`http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/${path}`, {
    headers: idToken ? { authorization: `Bearer ${idToken}` } : {},
  })
}

/** Escrita DIRETA no Firestore como cliente não-admin (sujeita a firestore.rules). P-04. */
export async function clientRestWrite(
  method: "PATCH" | "DELETE",
  path: string,
  fields: Record<string, { integerValue?: string; stringValue?: string }> | null,
  idToken?: string,
) {
  return fetch(`http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/${path}`, {
    method,
    headers: { "content-type": "application/json", ...(idToken ? { authorization: `Bearer ${idToken}` } : {}) },
    body: fields ? JSON.stringify({ fields }) : undefined,
  })
}

/** Consulta de coleção (list) como cliente não-admin. P-04. */
export async function clientRestList(collection: string, idToken?: string) {
  return fetch(`http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/${collection}`, {
    headers: idToken ? { authorization: `Bearer ${idToken}` } : {},
  })
}
