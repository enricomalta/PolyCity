import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { EmulatorGuardError, resolveEmulatorHost } from "@/lib/firebase/emulator"

// Matriz: API/segurança (API-xx) — P-03 (Sprint 00.1): guarda do Emulator
// Suite e ponte opcional do SDK cliente para o Auth Emulator.

describe("resolveEmulatorHost (guarda pura)", () => {
  const variable = "FIREBASE_AUTH_EMULATOR_HOST"

  it("API-20: sem variável → null (caminho de produção inalterado)", () => {
    expect(resolveEmulatorHost({ variable, host: undefined, projectId: "polycity-prod" })).toBeNull()
    expect(resolveEmulatorHost({ variable, host: "", projectId: undefined })).toBeNull()
  })

  it("API-21: host local + projeto demo-* → host liberado", () => {
    for (const host of ["127.0.0.1:9099", "localhost:9099", "[::1]:8080"]) {
      expect(resolveEmulatorHost({ variable, host, projectId: "demo-polycity" })).toBe(host)
    }
  })

  it.each([
    ["projeto real", "127.0.0.1:9099", "polycity-prod"],
    ["projeto ausente", "127.0.0.1:9099", undefined],
    ["prefixo parecido", "127.0.0.1:9099", "demopolycity"],
    ["host remoto", "emulator.example.com:9099", "demo-polycity"],
    ["host 0.0.0.0", "0.0.0.0:9099", "demo-polycity"],
    ["host sem porta", "localhost", "demo-polycity"],
    ["host com caminho", "127.0.0.1:9099/x", "demo-polycity"],
    ["URL com esquema", "http://127.0.0.1:9099", "demo-polycity"],
  ])("API-22: %s → erro (falha fechada)", (_label, host, projectId) => {
    expect(() => resolveEmulatorHost({ variable, host, projectId })).toThrow(EmulatorGuardError)
  })
})

// ---------------------------------------------------------------------------
// Cliente (lib/firebase/auth.ts). O SDK firebase/auth e a configuração do app
// são a fronteira externa; authFor/guarda são o código real sob teste.
// ---------------------------------------------------------------------------
const sdk = vi.hoisted(() => ({
  connectAuthEmulator: vi.fn(),
  auth: { currentUser: null as null | { getIdToken: () => Promise<string> } },
}))
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {},
  connectAuthEmulator: sdk.connectAuthEmulator,
  getAuth: () => sdk.auth,
  onAuthStateChanged: () => () => undefined,
  signInAnonymously: vi.fn(),
  signInWithPopup: vi.fn(),
  linkWithPopup: vi.fn(),
  signOut: vi.fn(async () => undefined),
  updateProfile: vi.fn(),
}))
vi.mock("@/lib/firebase/config", () => ({
  isFirebaseConfigured: true,
  getFirebaseApp: () => ({ name: "[DEFAULT]" }),
}))

describe("ponte do SDK cliente para o Auth Emulator (P-03)", () => {
  beforeEach(() => {
    vi.resetModules()
    sdk.connectAuthEmulator.mockClear()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("API-23: sem NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST nunca conecta ao emulador (produção)", async () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST", "")
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "polycity-prod")
    const auth = await import("@/lib/firebase/auth")
    await auth.signOut()
    expect(await auth.getIdToken()).toBeNull()
    expect(sdk.connectAuthEmulator).not.toHaveBeenCalled()
  })

  it("API-24: com host local e projeto demo-* conecta UMA vez, em http://host", async () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099")
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "demo-polycity")
    const auth = await import("@/lib/firebase/auth")
    await auth.signOut()
    await auth.getIdToken()
    expect(sdk.connectAuthEmulator).toHaveBeenCalledTimes(1)
    expect(sdk.connectAuthEmulator).toHaveBeenCalledWith(sdk.auth, "http://127.0.0.1:9099", { disableWarnings: true })
  })

  it("API-25: emulador apontado para projeto real é recusado antes de qualquer operação de auth", async () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099")
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "polycity-prod")
    const auth = await import("@/lib/firebase/auth")
    await expect(auth.getIdToken()).rejects.toThrow(/demo-\*/)
    expect(sdk.connectAuthEmulator).not.toHaveBeenCalled()
  })
})
