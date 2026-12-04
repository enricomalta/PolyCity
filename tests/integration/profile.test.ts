import { beforeEach, describe, expect, it } from "vitest"
import { createCity, getProfile, postProfile } from "../support/api"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"

// Matriz: perfil users/{uid} (PRF-I-xx) — Sprint 00.1, KD-20.
// Antes: criar a cidade fazia set() SEM merge em users/{uid}, apagando
// isRenamed e anonymousExpiresAt → o jogador podia renomear de novo.

beforeEach(() => {
  seedMathRandom(4)
  freezeTime(T0)
})

type Profile = { displayName?: string; isRenamed?: boolean; anonymousExpiresAt?: string | null; createdAt?: string; cityId?: string; uid?: string }

async function renameThenCreateCity() {
  const guest = registerTestUser("g1", { firebase: { identities: {}, sign_in_provider: "anonymous" } })
  await getProfile(guest.authorization)
  expect((await postProfile(guest.authorization, { displayName: "Prefeita Ana" })).status).toBe(200)
  expect((await createCity(guest.authorization)).status).toBe(201)
  return guest
}

describe("KD-20 corrigido — criar a cidade preserva o perfil", () => {
  it("PRF-I-01 (KD-20): a renomeação única continua valendo depois de criar a cidade (2ª renomeação → 409)", async () => {
    const guest = await renameThenCreateCity()
    expect((await postProfile(guest.authorization, { displayName: "Outro Nome" })).status).toBe(409)
  })

  it("PRF-I-02: isRenamed, nome escolhido e anonymousExpiresAt sobrevivem à criação; campos da cidade são acrescentados", async () => {
    const guest = await renameThenCreateCity()
    const stored = fakeDb.read<Profile>("users/g1")!
    expect(stored).toMatchObject({ isRenamed: true, displayName: "Prefeita Ana", uid: "g1", cityId: "g1" })
    expect(stored.anonymousExpiresAt).toBe(new Date(T0 + 30 * 24 * 60 * 60 * 1000).toISOString())
    expect(await getProfile(guest.authorization)).toMatchObject({ status: 200, body: { isRenamed: true } })
  })

  it("PRF-I-03: sem perfil prévio, a criação grava o nome derivado do token e isRenamed continua ausente (renomeação ainda permitida)", async () => {
    const { authorization } = registerTestUser("u9")
    expect((await createCity(authorization)).status).toBe(201)
    const stored = fakeDb.read<Profile>("users/u9")!
    expect(stored).toMatchObject({ uid: "u9", cityId: "u9", displayName: "Prefeito u9" })
    expect(stored.isRenamed).toBeUndefined()
    expect((await postProfile(authorization, { displayName: "Novo Nome" })).status).toBe(200)
    expect((await postProfile(authorization, { displayName: "Terceiro" })).status).toBe(409)
  })

  it("PRF-I-04: createdAt do perfil existente não é sobrescrito pela criação da cidade", async () => {
    const { authorization } = registerTestUser("u8")
    fakeDb.seed("users/u8", { createdAt: "2025-01-01T00:00:00.000Z", displayName: "Antigo" })
    await createCity(authorization)
    expect(fakeDb.read<Profile>("users/u8")).toMatchObject({ createdAt: "2025-01-01T00:00:00.000Z", displayName: "Antigo" })
  })

  it("PRF-I-05: usuário e cidade são gravados no MESMO commit (transação única)", async () => {
    const { authorization } = registerTestUser("u7")
    await createCity(authorization)
    const writes = fakeDb.log.filter((entry) => entry.op !== "get")
    expect(writes.map((entry) => entry.path).sort()).toEqual(["cities/u7", "users/u7"])
    expect(writes.every((entry) => typeof entry.tx === "number")).toBe(true)
    expect(new Set(writes.map((entry) => entry.tx)).size).toBe(1)
  })
})
