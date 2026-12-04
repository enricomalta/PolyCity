"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import type { AuthState, User } from "@/types/auth"
import { getIdToken, isFirebaseConfigured, linkAnonymousWithGoogle, signInAnonymouslyAsGuest, signInWithGoogle, signOut, subscribeToAuth, updateUserDisplayName } from "@/lib/firebase/auth"

interface AuthContextValue extends AuthState {
  // Firebase is configured with real credentials.
  firebaseEnabled: boolean
  loginWithGoogle: () => Promise<void>
  loginAsGuest: () => Promise<void>
  linkGoogleAccount: () => Promise<void>
  renameProfile: (displayName: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const GUEST_KEY = "polycity:guest"

// When Firebase is not configured we keep a local guest session so the whole
// flow (landing -> login -> game) stays testable. This is clearly separated
// from the real Firebase path and never touches game authorization, which is
// always the backend's job.
function loadGuest(): User | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(GUEST_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", user: null, error: null })

  useEffect(() => {
    if (!isFirebaseConfigured) {
      const guest = loadGuest()
      // Justificativa (KD-16, docs/TESTES.md#lint): o localStorage só existe no
      // cliente; ler no inicializador do useState causaria divergência de
      // hidratação SSR. Sincronização única com sistema externo após montar.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ status: guest ? "authenticated" : "unauthenticated", user: guest, error: null })
      return
    }
    const unsub = subscribeToAuth((user) => {
      if (!user) return setState({ status: "unauthenticated", user: null, error: null })
      void getIdToken().then(async (token) => {
        if (!token) return setState({ status: "authenticated", user, error: null })
        const response = await fetch("/api/profile", { headers: { Authorization: `Bearer ${token}` } })
        const profile = response.ok ? await response.json() as { isRenamed?: boolean; anonymousExpiresAt?: string | null } : {}
        setState({ status: "authenticated", user: { ...user, isRenamed: profile.isRenamed === true, anonymousExpiresAt: profile.anonymousExpiresAt ?? null }, error: null })
      })
    })
    return unsub
  }, [])

  const loginWithGoogle = useCallback(async () => {
    setState((s) => ({ ...s, error: null }))
    try {
      if (!isFirebaseConfigured) {
        // demo/guest sign-in
        const guest: User = {
          id: "guest",
          email: "guest@polycity.local",
          displayName: "Prefeito Convidado",
          photoURL: null,
        }
        localStorage.setItem(GUEST_KEY, JSON.stringify(guest))
        setState({ status: "authenticated", user: guest, error: null })
        return
      }
      await signInWithGoogle()
      // state updates via subscribeToAuth
    } catch {
      setState((s) => ({ ...s, error: "Não foi possível entrar. Tente novamente." }))
    }
  }, [])

  const loginAsGuest = useCallback(async () => {
    if (!isFirebaseConfigured) return loginWithGoogle()
    const user = await signInAnonymouslyAsGuest()
    setState({ status: "authenticated", user, error: null })
  }, [loginWithGoogle])

  const linkGoogleAccount = useCallback(async () => {
    const user = await linkAnonymousWithGoogle()
    setState({ status: "authenticated", user, error: null })
  }, [])

  const renameProfile = useCallback(async (displayName: string) => {
    const user = await updateUserDisplayName(displayName)
    setState({ status: "authenticated", user, error: null })
  }, [])

  const logout = useCallback(async () => {
    if (!isFirebaseConfigured) {
      localStorage.removeItem(GUEST_KEY)
      setState({ status: "unauthenticated", user: null, error: null })
      return
    }
    await signOut()
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, firebaseEnabled: isFirebaseConfigured, loginWithGoogle, loginAsGuest, linkGoogleAccount, renameProfile, logout }),
    [state, loginWithGoogle, loginAsGuest, linkGoogleAccount, renameProfile, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth deve ser usado dentro de <AuthProvider>")
  return ctx
}
