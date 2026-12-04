import { describe, expect, it } from "vitest"
import { createCity, getProfile, postAction, postProfile } from "../support/api"
import { buildableTiles, type StoredCityTerrain } from "../support/buildable"
import { authEmulatorDb } from "../support/setup.auth-emulator"

// Matriz: API/segurança (AEM-xx) — Sprint 00.1, P-03, contra o Auth Emulator
// REAL (firebase-tools). Cadeia exercitada sem dublês de autenticação:
//   SDK cliente firebase/auth → ponte authFor (connectAuthEmulator) → emulador
//   → ID token real → rota Next real → verifyBearer → firebase-admin/auth real.
// Firestore em memória (o Firestore Emulator exige Java; ver docs/TESTES.md).

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST!

async function emulatorSignUp(email: string) {
  const res = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "senha-de-teste-123", returnSecureToken: true }),
  })
  expect(res.ok).toBe(true)
  const body = (await res.json()) as { idToken: string; localId: string }
  return { uid: body.localId, authorization: `Bearer ${body.idToken}` }
}

describe("ponte do Auth Emulator (P-03) — execução real", () => {
  it("AEM-01: convidado anônimo pelo SDK cliente real (via ponte) obtém token aceito pela API e cria a cidade", async () => {
    const auth = await import("@/lib/firebase/auth")
    const guest = await auth.signInAnonymouslyAsGuest()
    expect(guest.isAnonymous).toBe(true)
    const token = await auth.getIdToken()
    expect(token).toBeTruthy()
    const authorization = `Bearer ${token}`

    const profile = await getProfile(authorization)
    expect(profile.status).toBe(200)
    expect(profile.body.anonymousExpiresAt).toBeTruthy()

    const created = await createCity(authorization)
    expect(created.status).toBe(201)
    expect(created.body.city.ownerId).toBe(guest.id)
    expect(authEmulatorDb.read(`cities/${guest.id}`)).toBeTruthy()
    await auth.signOut()
  })

  it("AEM-02: identidade vem do token — usuário B não altera a cidade de A, mesmo informando o cityId de A", async () => {
    const a = await emulatorSignUp("a@example.test")
    const b = await emulatorSignUp("b@example.test")
    expect((await createCity(a.authorization)).status).toBe(201)
    expect((await createCity(b.authorization)).status).toBe(201)
    const before = authEmulatorDb.read(`cities/${a.uid}`)
    // Tile construível na cidade de B (o uid do emulador é aleatório; coordenada fixa era instável).
    const [tile] = buildableTiles(authEmulatorDb.read<StoredCityTerrain>(`cities/${b.uid}`)!, 1)
    const res = await postAction(b.authorization, { type: "BUILD", buildingType: "HOUSE", x: tile.x, z: tile.z, rotation: 0 }, a.uid)
    expect(res.body.success).toBe(true)
    expect(authEmulatorDb.read(`cities/${a.uid}`)).toEqual(before)
    expect(authEmulatorDb.read<{ buildings: unknown[] }>(`cities/${b.uid}`)!.buildings.length).toBeGreaterThan(0)
  })

  it("AEM-03: token malformado ou ausente → 401 (o emulador não abre bypass para lixo)", async () => {
    expect((await getProfile("Bearer isto-nao-e-um-jwt")).status).toBe(401)
    expect((await getProfile(undefined)).status).toBe(401)
    expect((await postAction("Bearer x.y.z", { type: "SYNC_TIME_STAGE" })).status).toBe(401)
  })

  it("AEM-04: renomeação única + criação de cidade com token real (KD-20 de ponta a ponta)", async () => {
    const user = await emulatorSignUp("r@example.test")
    expect((await postProfile(user.authorization, { displayName: "Prefeita Real" })).status).toBe(200)
    expect((await createCity(user.authorization)).status).toBe(201)
    expect((await postProfile(user.authorization, { displayName: "Outro" })).status).toBe(409)
    expect(authEmulatorDb.read(`users/${user.uid}`)).toMatchObject({ displayName: "Prefeita Real", isRenamed: true })
  })
})
