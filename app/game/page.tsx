"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/hooks/useAuth"
import { GameShell } from "@/components/game/GameShell"
import { CityCreationModal } from "@/components/game/CityCreationModal"
import { FullScreenLoader } from "@/components/ui/loader"
import { apiGameService } from "@/services/game/apiGameService"
import { ApiError } from "@/lib/api/client"

// KD-13 (Sprint 01): só "cidade não criada" (404 CITY_NOT_CREATED) abre a
// criação. Sessão recusada (401) e demais falhas mostram o motivo, sem
// oferecer criar outra cidade por cima de uma existente.
type LoadFailure = { kind: "SESSION" | "OTHER"; message: string }

function isCityNotCreated(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404 && error.message === "CITY_NOT_CREATED"
}

export default function GamePage() {
  const router = useRouter()
  const { status, logout } = useAuth()
  const [checkingCity, setCheckingCity] = useState(true)
  const [needsCreation, setNeedsCreation] = useState(false)
  const [failure, setFailure] = useState<LoadFailure | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (status !== "authenticated") return
    let active = true
    void apiGameService.getCity("me").then(() => {
      if (!active) return
      setFailure(null)
      setCheckingCity(false)
    }).catch((error: unknown) => {
      if (!active) return
      if (isCityNotCreated(error)) setNeedsCreation(true)
      else if (error instanceof ApiError && error.status === 401) setFailure({ kind: "SESSION", message: "Sua sessão expirou ou não foi reconhecida pelo servidor." })
      else setFailure({ kind: "OTHER", message: error instanceof ApiError ? error.message : "Não foi possível carregar a cidade." })
      setCheckingCity(false)
    })
    return () => { active = false }
  }, [status, attempt])

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login")
  }, [status, router])

  if (status === "loading" || (status === "authenticated" && checkingCity)) return <FullScreenLoader label="Preparando seu mandato..." />
  if (status !== "authenticated") return <FullScreenLoader label="Redirecionando..." />
  if (failure) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-background p-6 text-foreground">
        <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-center" role="alert" data-testid="city-load-error">
          <h1 className="font-display text-xl font-bold">Não foi possível abrir a sua cidade</h1>
          <p className="mt-2 text-sm text-muted-foreground">{failure.message}</p>
          <p className="mt-1 text-xs text-muted-foreground">A sua cidade não foi apagada.</p>
          {failure.kind === "SESSION" ? (
            <button type="button" onClick={() => { void logout() }} className="mt-5 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
              Entrar novamente
            </button>
          ) : (
            <button type="button" onClick={() => { setFailure(null); setCheckingCity(true); setAttempt((value) => value + 1) }} className="mt-5 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
              Tentar novamente
            </button>
          )}
        </div>
      </main>
    )
  }
  if (needsCreation) return <CityCreationModal onCreated={() => { setNeedsCreation(false); setCheckingCity(false) }} />
  return <GameShell />
}
