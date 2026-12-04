import type { FirebaseApp } from "firebase/app"
import {
  GoogleAuthProvider,
  type Auth,
  type User as FirebaseUser,
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  linkWithPopup,
  signOut as fbSignOut,
  updateProfile,
} from "firebase/auth"
import type { User } from "@/types/auth"
import { getFirebaseApp, isFirebaseConfigured } from "./config"
import { resolveEmulatorHost } from "./emulator"

// P-03 (Sprint 00.1): ponte OPCIONAL para o Auth Emulator, apenas em
// teste/desenvolvimento. Sem NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST o
// comportamento é exatamente o de antes (getAuth). Com a variável, a guarda
// exige host local + projeto demo-* e lança erro caso contrário.
// As referências process.env.NEXT_PUBLIC_* são literais para o Next inliná-las.
let emulatorConnected = false

function authFor(app: FirebaseApp): Auth {
  const auth = getAuth(app)
  const emulatorHost = resolveEmulatorHost({
    variable: "NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST",
    host: process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  })
  if (emulatorHost && !emulatorConnected) {
    connectAuthEmulator(auth, `http://${emulatorHost}`, { disableWarnings: true })
    emulatorConnected = true
  }
  return auth
}

function toUser(fb: FirebaseUser): User {
  return {
    id: fb.uid,
    email: fb.email,
    displayName: fb.displayName,
    photoURL: fb.photoURL,
    isAnonymous: fb.isAnonymous,
  }
}

// Subscribe to auth changes. Returns an unsubscribe function.
export function subscribeToAuth(cb: (user: User | null) => void): () => void {
  const app = getFirebaseApp()
  if (!app) {
    cb(null)
    return () => {}
  }
  const auth = authFor(app)
  return onAuthStateChanged(auth, (fb) => cb(fb ? toUser(fb) : null))
}

export async function signInAnonymouslyAsGuest(): Promise<User> {
  const app = getFirebaseApp()
  if (!app) throw new Error("Firebase não está configurado.")
  const result = await signInAnonymously(authFor(app))
  return toUser(result.user)
}

export async function linkAnonymousWithGoogle(): Promise<User> {
  const app = getFirebaseApp()
  if (!app) throw new Error("Firebase não está configurado.")
  const auth = authFor(app)
  if (!auth.currentUser?.isAnonymous) throw new Error("Esta sessão já está vinculada.")
  const result = await linkWithPopup(auth.currentUser, new GoogleAuthProvider())
  return toUser(result.user)
}

export async function updateUserDisplayName(displayName: string): Promise<User> {
  const app = getFirebaseApp()
  if (!app?.name) throw new Error("Firebase não está configurado.")
  const auth = authFor(app)
  if (!auth.currentUser) throw new Error("Sessão não encontrada.")
  const token = await auth.currentUser.getIdToken()
  const response = await fetch("/api/profile", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ displayName }) })
  if (!response.ok) throw new Error("Nome já alterado")
  await updateProfile(auth.currentUser, { displayName })
  return { ...toUser(auth.currentUser), isRenamed: true }
}

export async function signInWithGoogle(): Promise<User> {
  const app = getFirebaseApp()
  if (!app) throw new Error("Firebase não está configurado.")
  const auth = authFor(app)
  const provider = new GoogleAuthProvider()
  const result = await signInWithPopup(auth, provider)
  return toUser(result.user)
}

export async function signOut(): Promise<void> {
  const app = getFirebaseApp()
  if (!app) return
  await fbSignOut(authFor(app))
}

// Retrieve a fresh Firebase ID token to send to the backend as a Bearer
// token. Returns null when Firebase is not configured (guest mode).
export async function getIdToken(): Promise<string | null> {
  const app = getFirebaseApp()
  if (!app) return null
  const auth = authFor(app)
  const current = auth.currentUser
  if (!current) return null
  return current.getIdToken()
}

export { isFirebaseConfigured }
