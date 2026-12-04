import "server-only"
import { type App, cert, getApp, getApps, initializeApp } from "firebase-admin/app"
import { getAuth } from "firebase-admin/auth"
import { getFirestore } from "firebase-admin/firestore"
import { resolveEmulatorHost } from "./emulator"

// Server-side Firebase. Uses the service-account credentials, which must NEVER
// be exposed to the browser. Everything the game trusts (identity + data)
// flows through here.

function getServiceAccount() {
  const projectId = process.env.FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  // The private key is stored with escaped newlines in the env var.
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n")
  if (!projectId || !clientEmail || !privateKey) return null
  return { projectId, clientEmail, privateKey }
}

// P-03 (Sprint 00.1): com FIREBASE_AUTH_EMULATOR_HOST / FIRESTORE_EMULATOR_HOST
// definidos, o firebase-admin fala com o Emulator Suite (e aceita tokens não
// assinados). A guarda exige host local + projeto demo-*; caso contrário a
// inicialização FALHA (nenhuma requisição é atendida). Sem essas variáveis o
// caminho de produção (service account) é exatamente o de antes.
function emulatorProjectId(): string | null {
  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.GCLOUD_PROJECT
  const auth = resolveEmulatorHost({ variable: "FIREBASE_AUTH_EMULATOR_HOST", host: process.env.FIREBASE_AUTH_EMULATOR_HOST, projectId })
  const firestore = resolveEmulatorHost({ variable: "FIRESTORE_EMULATOR_HOST", host: process.env.FIRESTORE_EMULATOR_HOST, projectId })
  return auth || firestore ? (projectId ?? null) : null
}

let cachedApp: App | null = null

export function getAdminApp(): App {
  if (cachedApp) return cachedApp
  const emulatorProject = emulatorProjectId()
  if (getApps().length) {
    cachedApp = getApp()
    return cachedApp
  }
  if (emulatorProject) {
    // Emulador: nenhuma credencial é necessária nem usada.
    cachedApp = initializeApp({ projectId: emulatorProject })
    return cachedApp
  }
  const sa = getServiceAccount()
  if (!sa) {
    throw new Error(
      "Firebase Admin não está configurado. Defina FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY.",
    )
  }
  cachedApp = initializeApp({ credential: cert(sa) })
  return cachedApp
}

export function adminAuth() {
  return getAuth(getAdminApp())
}

export function adminDb() {
  return getFirestore(getAdminApp())
}

// Verify a Firebase ID token coming from the Authorization: Bearer header and
// return the decoded identity. Throws when the token is missing or invalid.
export async function verifyBearer(authHeader: string | null) {
  if (!authHeader?.startsWith("Bearer ")) {
    throw new UnauthenticatedError()
  }
  const token = authHeader.slice("Bearer ".length).trim()
  try {
    return await adminAuth().verifyIdToken(token)
  } catch {
    throw new UnauthenticatedError()
  }
}

export class UnauthenticatedError extends Error {
  constructor() {
    super("Sua sessão expirou.")
    this.name = "UnauthenticatedError"
  }
}
