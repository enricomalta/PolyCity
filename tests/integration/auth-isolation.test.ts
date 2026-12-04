import { beforeEach, describe, expect, it } from "vitest"
import { createCity, getCity, getProfile, postAction, postProfile } from "../support/api"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"

// Matriz: API/persistência (API-xx) — autenticação, autorização e isolamento.

beforeEach(() => {
  freezeTime(T0)
  seedMathRandom(7)
})

describe("autenticação", () => {
  it("API-01: sem Authorization todas as rotas respondem 401 e nada é escrito", async () => {
    expect((await getCity(undefined)).status).toBe(401)
    expect((await createCity(undefined)).status).toBe(401)
    expect((await postAction(undefined, { type: "SYNC_TIME_STAGE" })).status).toBe(401)
    expect((await getProfile(undefined)).status).toBe(401)
    expect((await postProfile(undefined, { displayName: "Ana" })).status).toBe(401)
    expect(fakeDb.log.filter((entry) => entry.op !== "get")).toEqual([])
  })

  it("API-02: token inválido/expirado e esquema diferente de Bearer respondem 401", async () => {
    expect((await getCity("Bearer token-que-nao-existe")).status).toBe(401)
    expect((await getCity("Basic abc")).status).toBe(401)
    expect((await getCity("Bearer ")).status).toBe(401)
  })
})

describe("criação e leitura da cidade", () => {
  it("API-03: GET de usuário sem cidade responde 404 CITY_NOT_CREATED, sem criar nada", async () => {
    const user = registerTestUser("alice")
    const res = await getCity(user.authorization)
    expect(res).toEqual({ status: 404, body: { message: "CITY_NOT_CREATED" } })
    expect(fakeDb.read("cities/alice")).toBeUndefined()
  })

  it("API-04: POST cria cidade com dinheiro inicial, política escolhida e cidade inicial", async () => {
    const user = registerTestUser("alice")
    const res = await createCity(user.authorization, { name: "  Vila Alice  ", economicModel: "FREE_MARKET", ideology: "LIBERALISM" })
    expect(res.status).toBe(201)
    expect(res.body.city).toMatchObject({ id: "alice", ownerId: "alice", name: "Vila Alice", clockStartedAt: T0 })
    expect(res.body.state.money).toBe(5000)
    expect(res.body.state.policy).toMatchObject({ economicModel: "FREE_MARKET", ideology: "LIBERALISM" })
    const stored = fakeDb.read<{ ownerId: string; buildings: Array<{ type: string }>; citizens: unknown[] }>("cities/alice")!
    expect(stored.ownerId).toBe("alice")
    expect(stored.citizens).toEqual([])
    expect(stored.buildings.map((b) => b.type).sort()).toEqual(["HOUSE", "HOUSE", "ROAD", "ROAD", "SHOP"])
    expect(fakeDb.read("users/alice")).toMatchObject({ uid: "alice", cityId: "alice" })
  })

  it.each([
    [{ name: "A", economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" }],
    [{ name: "x".repeat(41), economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" }],
    [{ name: "Vila", economicModel: "ANARCHY", ideology: "SOCIAL_DEMOCRACY" }],
    [{ name: "Vila", economicModel: "SOCIAL_MARKET", ideology: "MONARCHY" }],
    [{}],
  ])("API-05: payload de criação inválido responde 400 sem escrever (%j)", async (body) => {
    const user = registerTestUser("alice")
    const res = await createCity(user.authorization, body)
    expect(res.status).toBe(400)
    expect(fakeDb.log.filter((entry) => entry.op !== "get")).toEqual([])
  })

  it("API-06: POST de criação com cidade existente não sobrescreve os dados", async () => {
    const user = registerTestUser("alice")
    await createCity(user.authorization, { name: "Original", economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" })
    const again = await createCity(user.authorization, { name: "Invasora", economicModel: "FREE_MARKET", ideology: "LIBERALISM" })
    expect(again.body.city.name).toBe("Original")
    expect(fakeDb.read<{ name: string }>("cities/alice")!.name).toBe("Original")
  })
})

describe("isolamento entre proprietários", () => {
  it("API-07: o segmento :cityId é ignorado — B nunca lê nem altera a cidade de A", async () => {
    const alice = registerTestUser("alice")
    const bob = registerTestUser("bob")
    await createCity(alice.authorization, { name: "Vila Alice", economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" })
    const before = fakeDb.read("cities/alice")

    expect((await getCity(bob.authorization, "alice")).status).toBe(404)
    await createCity(bob.authorization, { name: "Vila Bob", economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" }, "alice")
    const asBob = await getCity(bob.authorization, "alice")
    expect(asBob.body.city).toMatchObject({ id: "bob", ownerId: "bob", name: "Vila Bob" })

    await postAction(bob.authorization, { type: "RENAME_CITY", name: "Hackeada" }, "alice")
    expect(fakeDb.read("cities/alice")).toEqual(before)
    expect(fakeDb.read<{ name: string }>("cities/bob")!.name).toBe("Hackeada")
  })
})

describe("perfil", () => {
  it("API-08: perfil anônimo recebe expiração de 30 dias; renomear só uma vez (409 na segunda)", async () => {
    const guest = registerTestUser("guest1", { firebase: { identities: {}, sign_in_provider: "anonymous" } })
    const profile = await getProfile(guest.authorization)
    expect(profile.status).toBe(200)
    expect(profile.body.anonymousExpiresAt).toBe(new Date(T0 + 30 * 24 * 60 * 60 * 1000).toISOString())
    expect((await postProfile(guest.authorization, { displayName: "X" })).status).toBe(400)
    expect((await postProfile(guest.authorization, { displayName: "Ana" })).body).toEqual({ isRenamed: true })
    expect((await postProfile(guest.authorization, { displayName: "Bia" })).status).toBe(409)
    expect(fakeDb.read("users/guest1")).toMatchObject({ displayName: "Ana", isRenamed: true })
  })
})
