import { beforeEach, describe, expect, it } from "vitest"
import { adminDb } from "@/lib/firebase/admin"
import { getBuilding } from "@/lib/game/buildings"
import type { Building } from "@/types/city"
import type { TerrainType } from "@/types/game"
import { buildableTiles } from "../support/buildable"
import { createCity, getCity, postAction, postProfile } from "../support/api"
import { clientRestGet, clientRestList, clientRestWrite, emulatorSignUp, resetEmulators } from "../support/emulator"

// Testes contra o Firebase Emulator Suite REAL (Auth + Firestore), projeto demo-*.
// Usam as rotas reais (app/api), lib/game/server.ts e lib/firebase/admin.ts sem
// substituições. Executar: pnpm test:emulator (ver docs/TESTES.md).
// Status na Sprint 00 e na Sprint 00.1: ESCRITOS, NÃO EXECUTADOS (sandbox sem Java;
// o jar do Firestore Emulator e um JRE só são baixáveis de hosts bloqueados).
// EMU-07..EMU-12 = auditoria P-04 (Sprint 00.1). EMU-13..EMU-16 = concorrência
// (KD-05/KD-17) contra transações REAIS do Firestore Emulator. A parte estática da auditoria
// roda sempre em tests/unit/firestore-rules.test.ts (RUL-xx).

const createPayload = { name: "Vila Emulador", economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" }

beforeEach(async () => {
  await resetEmulators()
})

describe("persistência real (emulador)", () => {
  it("EMU-01: criar cidade grava cities/{uid} e o GET devolve os mesmos dados após nova leitura", async () => {
    const user = await emulatorSignUp("a@polycity.test")
    expect((await createCity(user.authorization, createPayload)).status).toBe(201)

    const snapshot = await adminDb().doc(`cities/${user.uid}`).get()
    expect(snapshot.exists).toBe(true)
    expect(snapshot.data()).toMatchObject({ name: "Vila Emulador", ownerId: user.uid })

    const loaded = await getCity(user.authorization)
    expect(loaded.status).toBe(200)
    expect(loaded.body.city.name).toBe("Vila Emulador")
  })

  it("EMU-02: ação BUILD persiste e debita o tesouro no Firestore real", async () => {
    const user = await emulatorSignUp("b@polycity.test")
    await createCity(user.authorization, createPayload)
    const before = (await adminDb().doc(`cities/${user.uid}`).get()).data()!
    // Tile construível do terreno deste uid (aleatório no emulador); coordenada fixa era instável.
    const [tile] = buildableTiles(before as Parameters<typeof buildableTiles>[0], 1)
    const res = await postAction(user.authorization, { type: "BUILD", buildingType: "ROAD", x: tile.x, z: tile.z, rotation: 0 })
    expect(res.body.success).toBe(true)
    const after = (await adminDb().doc(`cities/${user.uid}`).get()).data()!
    expect(after.buildings).toHaveLength(before.buildings.length + 1)
    expect(after.money).toBeLessThan(before.money)
  })
})

describe("autenticação e isolamento (emulador)", () => {
  it("EMU-03: token inválido → 401 e nada é gravado", async () => {
    const res = await getCity("Bearer token-invalido")
    expect(res.status).toBe(401)
    expect((await adminDb().collection("cities").get()).size).toBe(0)
  })

  it("EMU-04: usuário B não lê nem altera a cidade de A", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    const b = await emulatorSignUp("b@polycity.test")
    await createCity(a.authorization, createPayload)
    expect((await getCity(b.authorization)).status).toBe(404)
    await postAction(b.authorization, { type: "RENAME_CITY", name: "Invasão" })
    expect((await adminDb().doc(`cities/${a.uid}`).get()).data()!.name).toBe("Vila Emulador")
  })
})

describe("regras do Firestore — proposta firestore.rules (emulador)", () => {
  it("EMU-05: cliente autenticado NÃO lê o próprio documento direto no Firestore (todo acesso via API)", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    await createCity(a.authorization, createPayload)
    const res = await clientRestGet(`cities/${a.uid}`, a.authorization.slice("Bearer ".length))
    expect(res.status).toBe(403)
  })

  it("EMU-06: cliente anônimo NÃO lê users/ nem cities/", async () => {
    expect((await clientRestGet("users/qualquer")).status).toBe(403)
    expect((await clientRestGet("cities/qualquer")).status).toBe(403)
  })
})

describe("auditoria P-04 — escrita direta e manipulação pelo cliente (emulador)", () => {
  const tokenOf = (authorization: string) => authorization.slice("Bearer ".length)

  it("EMU-07: dono autenticado NÃO altera o próprio dinheiro direto no Firestore; documento intacto", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    await createCity(a.authorization, createPayload)
    const before = (await adminDb().doc(`cities/${a.uid}`).get()).data()!
    const res = await clientRestWrite("PATCH", `cities/${a.uid}?updateMask.fieldPaths=money`, { money: { integerValue: "999999999" } }, tokenOf(a.authorization))
    expect(res.status).toBe(403)
    expect((await adminDb().doc(`cities/${a.uid}`).get()).data()!.money).toBe(before.money)
  })

  it("EMU-08: usuário B NÃO lê, escreve nem apaga a cidade de A direto no Firestore", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    const b = await emulatorSignUp("b@polycity.test")
    await createCity(a.authorization, createPayload)
    expect((await clientRestGet(`cities/${a.uid}`, tokenOf(b.authorization))).status).toBe(403)
    expect((await clientRestWrite("PATCH", `cities/${a.uid}?updateMask.fieldPaths=name`, { name: { stringValue: "Invasão" } }, tokenOf(b.authorization))).status).toBe(403)
    expect((await clientRestWrite("DELETE", `cities/${a.uid}`, null, tokenOf(b.authorization))).status).toBe(403)
    expect((await adminDb().doc(`cities/${a.uid}`).get()).data()!.name).toBe("Vila Emulador")
  })

  it("EMU-09: cliente sem autenticação NÃO cria documentos em cities/ nem users/", async () => {
    expect((await clientRestWrite("PATCH", "cities/forjada", { money: { integerValue: "1" } })).status).toBe(403)
    expect((await clientRestWrite("PATCH", "users/forjado", { displayName: { stringValue: "x" } })).status).toBe(403)
    expect((await adminDb().doc("cities/forjada").get()).exists).toBe(false)
  })

  it("EMU-10: dono NÃO burla a regra de renomeação gravando users/{uid}.isRenamed direto", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    await createCity(a.authorization, createPayload)
    const res = await clientRestWrite("PATCH", `users/${a.uid}?updateMask.fieldPaths=isRenamed`, { isRenamed: { stringValue: "false" } }, tokenOf(a.authorization))
    expect(res.status).toBe(403)
  })

  it("EMU-11: listagem de coleções (cities, users) negada para anônimo e autenticado", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    for (const collection of ["cities", "users"]) {
      expect((await clientRestList(collection)).status).toBe(403)
      expect((await clientRestList(collection, tokenOf(a.authorization))).status).toBe(403)
    }
  })

  it("EMU-12: operação legítima continua funcionando pela API (Admin SDK) com as regras deny-all", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    await createCity(a.authorization, createPayload)
    const res = await postAction(a.authorization, { type: "RENAME_CITY", name: "Vila Renomeada" })
    expect(res.body.success).toBe(true)
    expect((await adminDb().doc(`cities/${a.uid}`).get()).data()!.name).toBe("Vila Renomeada")
  })
})

describe("concorrência com transações reais do Firestore (KD-05/KD-17, emulador)", () => {
  type StoredCity = { seed: number; money: number; buildings: Building[]; terrainOverrides?: Record<string, TerrainType> }

  async function storedCity(uid: string) {
    return (await adminDb().doc(`cities/${uid}`).get()).data() as StoredCity
  }

  it("EMU-13: duas construções paralelas em tiles distintos persistem ambas, com dois débitos", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    await createCity(a.authorization, createPayload)
    const before = await storedCity(a.uid)
    const [t1, t2] = buildableTiles(before, 2)
    const results = await Promise.all([
      postAction(a.authorization, { type: "BUILD", buildingType: "HOUSE", x: t1.x, z: t1.z, rotation: 0 }),
      postAction(a.authorization, { type: "BUILD", buildingType: "HOUSE", x: t2.x, z: t2.z, rotation: 0 }),
    ])
    expect(results.map((res) => res.body.success)).toEqual([true, true])
    const after = await storedCity(a.uid)
    expect(after.buildings).toHaveLength(before.buildings.length + 2)
    // Ticks podem ter vencido entre as leituras; o débito das duas casas tem de aparecer.
    // (Sprint 01: cidade nova sem moradores só tem custo de administração, saldo/tick < 0.)
    expect(after.money).toBeLessThanOrEqual(before.money - 2 * getBuilding("HOUSE").cost)
  })

  it("EMU-14: duas construções paralelas no MESMO tile → exatamente uma aceita e um único débito", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    await createCity(a.authorization, createPayload)
    const before = await storedCity(a.uid)
    const [tile] = buildableTiles(before, 1)
    const results = await Promise.all([
      postAction(a.authorization, { type: "BUILD", buildingType: "HOUSE", x: tile.x, z: tile.z, rotation: 0 }),
      postAction(a.authorization, { type: "BUILD", buildingType: "HOUSE", x: tile.x, z: tile.z, rotation: 0 }),
    ])
    expect(results.map((res) => res.body.success).sort()).toEqual([false, true])
    const after = await storedCity(a.uid)
    expect(after.buildings.filter((item) => item.x === tile.x && item.z === tile.z)).toHaveLength(1)
    expect(after.buildings).toHaveLength(before.buildings.length + 1)
  })

  it("EMU-15: demolições paralelas da mesma construção → um único reembolso", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    await createCity(a.authorization, createPayload)
    const [tile] = buildableTiles(await storedCity(a.uid), 1)
    expect((await postAction(a.authorization, { type: "BUILD", buildingType: "HOUSE", x: tile.x, z: tile.z, rotation: 0 })).body.success).toBe(true)
    const before = await storedCity(a.uid)
    const results = await Promise.all([
      postAction(a.authorization, { type: "DEMOLISH", x: tile.x, z: tile.z }),
      postAction(a.authorization, { type: "DEMOLISH", x: tile.x, z: tile.z }),
    ])
    expect(results.map((res) => res.body.success).sort()).toEqual([false, true])
    const after = await storedCity(a.uid)
    expect(after.buildings).toHaveLength(before.buildings.length - 1)
    // Reembolso = 25% do custo (regra atual). Dois reembolsos somariam 50%. Ticks no intervalo só reduzem o caixa (Sprint 01: cidade sem moradores, saldo/tick < 0).
    expect(after.money).toBeLessThanOrEqual(before.money + Math.floor(getBuilding("HOUSE").cost * 0.25))
  })

  it("EMU-16 (KD-17): duas renomeações de perfil paralelas → exatamente uma 200 e uma 409", async () => {
    const a = await emulatorSignUp("a@polycity.test")
    const results = await Promise.all([
      postProfile(a.authorization, { displayName: "Prefeita Ana" }),
      postProfile(a.authorization, { displayName: "Prefeita Bia" }),
    ])
    expect(results.map((res) => res.status).sort()).toEqual([200, 409])
    expect((await adminDb().doc(`users/${a.uid}`).get()).data()).toMatchObject({ isRenamed: true })
  })
})

