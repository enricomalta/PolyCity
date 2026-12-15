import { beforeEach, describe, expect, it, vi } from "vitest"
import { getCity, postAction, postDebug } from "../support/api"
import { REAL_HOUR, freezeTime, T0 } from "../support/clock"
import { fakeDb } from "../support/firebaseAdminFake"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { building, citizen, familyTownBuildings } from "../fixtures/cities"
import { checkIntegrity } from "@/lib/debug/invariants"
import { resetRateLimits } from "@/lib/debug/server/rateLimit"
import { getBuilding } from "@/lib/game/buildings"
import { findOrphanCitizens, removeResidentsOf } from "@/lib/game/residents"
import { findReturnTripRoutes, findWorkTripRoutes } from "@/lib/game/traffic"
import { TrafficController } from "@/lib/game/trafficController"
import type { Building, Citizen, CityState } from "@/types/city"

// KD-22 — CORRIGIDO na Sprint 02.1 (antecipado da Sprint 03, prompt 21).
// DEMOLISH de residência ocupada removia a construção e deixava os moradores
// no documento (órfãos: homeBuildingId → construção inexistente), segurando
// vagas de emprego. Agora o DEMOLISH aplica a MESMA regra do VACATE
// (lib/game/residents.ts › removeResidentsOf) antes de remover a construção,
// na mesma escrita atômica. Promovido de tests/regression/pending/server.test.ts
// (a regra desejada virou CID-I-30; as evidências do defeito foram apagadas).

type Doc = { money: number; buildings: Building[]; citizens: Citizen[]; updatedAt: string }

beforeEach(() => {
  seedMathRandom(13)
  resetRateLimits()
})

function integrityOf(doc: Doc) {
  return checkIntegrity({ money: doc.money, buildings: doc.buildings, citizens: doc.citizens })
}

function noOrphans(doc: Doc) {
  expect(findOrphanCitizens(doc.citizens, doc.buildings)).toEqual([])
  const ids = new Set(doc.buildings.map((b) => b.id))
  for (const c of doc.citizens) if (c.workplaceBuildingId) expect(ids.has(c.workplaceBuildingId)).toBe(true)
}

async function demolishOccupiedHouse(uid = "u1") {
  freezeTime(T0)
  const buildings = familyTownBuildings({ occupied: true })
  const house = buildings.find((b) => b.type === "HOUSE")!
  const citizens = [1, 2, 3, 4].map((n) => citizen(`c${n}`, house.id, { employed: true, workplaceBuildingId: "fx_shop_6_11", lifeStage: "ADULT" }))
  const { authorization } = seedCity(uid, { money: 1000, buildings, citizens })
  const res = await postAction(authorization, { type: "DEMOLISH", x: house.x, z: house.z })
  return { res, doc: readCity<Doc>(uid)!, house, authorization }
}

/** Família na casa (5,11) + apartamento popular (4,11) com 24 moradores. */
function apartmentTown() {
  const buildings: Building[] = [...familyTownBuildings({ occupied: true }), building("LOW_INCOME_APARTMENT", 4, 11, { occupied: true })]
  const house = buildings.find((b) => b.type === "HOUSE")!
  const apartment = buildings.find((b) => b.type === "LOW_INCOME_APARTMENT")!
  const citizens = [...Array.from({ length: 24 }, (_, n) => citizen(`a${n}`, apartment.id)), ...[1, 2, 3, 4].map((n) => citizen(`h${n}`, house.id))]
  return { buildings, citizens, house, apartment }
}

async function demolishApartment(uid: string, vacateFirst: boolean) {
  freezeTime(T0)
  const town = apartmentTown()
  const { authorization } = seedCity(uid, { buildings: town.buildings, citizens: town.citizens })
  const before = readCity<Doc>(uid)!
  if (vacateFirst) expect((await postAction(authorization, { type: "VACATE", x: town.apartment.x, z: town.apartment.z })).body.success).toBe(true)
  const res = await postAction(authorization, { type: "DEMOLISH", x: town.apartment.x, z: town.apartment.z })
  expect(res.body.success).toBe(true)
  return { ...town, before, res, state: res.body.state, doc: readCity<Doc>(uid)!, authorization }
}

describe("KD-22 — DEMOLISH de residência remove os moradores pela regra do VACATE (Sprint 02.1)", () => {
  it("CID-I-30: após DEMOLISH nenhum cidadão referencia construção inexistente (integridade referencial íntegra) — regra desejada do KD-22 promovida", async () => {
    const { res, doc, house } = await demolishOccupiedHouse()
    expect(res.body.success).toBe(true)
    expect(doc.buildings.some((b) => b.id === house.id)).toBe(false)
    expect(doc.citizens.filter((c) => c.homeBuildingId === house.id)).toEqual([])
    noOrphans(doc)
    expect(integrityOf(doc).ok).toBe(true)
  })

  it("CID-I-31: casa VAZIA — demolição igual a antes: reembolso de 25%, nenhum cidadão afetado", async () => {
    freezeTime(T0)
    const buildings = familyTownBuildings({ occupied: false })
    const { authorization } = seedCity("u1", { money: 1000, buildings, citizens: [] })
    const res = await postAction(authorization, { type: "DEMOLISH", x: 5, z: 11 })
    expect(res.body.success).toBe(true)
    const doc = readCity<Doc>("u1")!
    expect(doc.money).toBe(1000 + Math.floor(getBuilding("HOUSE").cost * 0.25))
    expect(doc.citizens).toEqual([])
    expect(doc.buildings.some((b) => b.type === "HOUSE")).toBe(false)
    expect(integrityOf(doc).ok).toBe(true)
  })

  it("CID-I-32: casa OCUPADA — os 4 moradores saem, reembolso de 25% preservado, população derivada 0, escrita única e atômica", async () => {
    const writesBefore = () => fakeDb.writesTo("cities/u1").length
    freezeTime(T0)
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    const { authorization } = seedCity("u1", { money: 1000, buildings, citizens: [1, 2, 3, 4].map((n) => citizen(`c${n}`, house.id, { employed: true, workplaceBuildingId: "fx_shop_6_11" })) })
    const before = writesBefore()
    const res = await postAction(authorization, { type: "DEMOLISH", x: house.x, z: house.z })
    expect(res.body.success).toBe(true)
    const doc = readCity<Doc>("u1")!
    expect(doc.money).toBe(1000 + Math.floor(getBuilding("HOUSE").cost * 0.25))
    expect(doc.citizens).toEqual([])
    expect(res.body.state.population).toBe(0)
    expect(res.body.state.citizens).toEqual([])
    // Construção e moradores saem no MESMO commit (uma única escrita do documento).
    expect(writesBefore() - before).toBe(1)
    expect(integrityOf(doc).ok).toBe(true)
  })

  it("CID-I-33: apartamento com 24 moradores — todos saem; resultado idêntico ao caminho VACATE → DEMOLISH (mesma regra, sem duplicação)", async () => {
    const direct = await demolishApartment("u-direct", false)
    const reference = await demolishApartment("u-ref", true)
    expect(direct.before.citizens.filter((c) => c.homeBuildingId === direct.apartment.id)).toHaveLength(24)
    expect(direct.doc.citizens.filter((c) => c.homeBuildingId === direct.apartment.id)).toEqual([])
    expect(direct.doc.citizens).toHaveLength(4)
    expect(direct.doc.citizens).toEqual(reference.doc.citizens)
    expect(direct.state.population).toBe(reference.state.population)
    expect(direct.state.budget).toEqual(reference.state.budget)
    expect(direct.doc.money).toBe(reference.doc.money)
    noOrphans(direct.doc)
    expect(integrityOf(direct.doc).ok).toBe(true)
  })

  it("CID-I-34: vagas liberadas — moradores das outras residências passam a trabalhar, pagam imposto e geram viagens de trabalho", async () => {
    const { doc, state, house } = await demolishApartment("u-jobs", false)
    const housed = doc.citizens.filter((c) => c.homeBuildingId === house.id)
    expect(housed).toHaveLength(4)
    expect(housed.filter((c) => c.employed)).toHaveLength(4)
    for (const c of housed) expect(doc.buildings.some((b) => b.id === c.workplaceBuildingId)).toBe(true)
    expect(state.budget.revenue.incomeTax).toBeGreaterThan(0)
    expect(state.budget.revenue.consumptionTax).toBeGreaterThan(0)
    const toWork = doc.citizens.map((c) => (c.employed ? { ...c, workState: "TO_WORK" as const } : c))
    const toHome = doc.citizens.map((c) => (c.employed ? { ...c, workState: "TO_HOME" as const } : c))
    expect(findWorkTripRoutes(doc.buildings, toWork)).toHaveLength(4)
    expect(findReturnTripRoutes(doc.buildings, toHome)).toHaveLength(4)
  })

  it("CID-I-35: viagens canceladas — morador em trânsito some do estado; o veículo dele é cancelado pela reconciliação do tráfego e não renasce", async () => {
    freezeTime(T0)
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    const commuter = citizen("c1", house.id, { employed: true, workplaceBuildingId: "fx_shop_6_11", workState: "TO_WORK" })
    const { authorization } = seedCity("u1", { buildings, citizens: [commuter] })
    const ctrl = new TrafficController({ random: () => 0 })
    ctrl.setInputs({ buildings, citizens: [commuter], timeStage: "DAY", paused: false, speed: 1 })
    expect(ctrl.trySpawn(T0)).not.toBeNull()
    ctrl.step(0.2)
    expect(ctrl.listCars()).toHaveLength(1)
    const res = await postAction(authorization, { type: "DEMOLISH", x: house.x, z: house.z })
    expect(res.body.success).toBe(true)
    const state = res.body.state
    expect(state.citizens.some((c) => c.id === "c1")).toBe(false)
    // O cliente recebe o estado novo: o carro do cidadão removido é cancelado.
    ctrl.setInputs({ buildings: state.buildings, citizens: state.citizens, timeStage: "DAY", paused: false, speed: 1 })
    expect(ctrl.listCars()).toHaveLength(0)
    expect(ctrl.stats(T0).cancelled).toBe(1)
    expect(ctrl.trySpawn(T0 + 60_000)).toBeNull()
    // Uma chegada atrasada do cidadão removido é recusada sem recriá-lo.
    const late = await postAction(authorization, { type: "ARRIVE_WORK", citizenId: "c1" })
    expect(late.body.success).toBe(false)
    expect(readCity<Doc>("u1")!.citizens).toEqual([])
  })

  it("CID-I-36: outras residências e seus moradores são preservados (ids, casa, estado de ocupação); só os da residência demolida saem", async () => {
    const { doc, before, house, apartment } = await demolishApartment("u-keep", false)
    const housedBefore = before.citizens.filter((c) => c.homeBuildingId === house.id).map((c) => c.id)
    expect(doc.citizens.map((c) => c.id)).toEqual(housedBefore)
    expect(doc.buildings.find((b) => b.id === house.id)?.occupied).toBe(true)
    expect(doc.buildings.some((b) => b.id === apartment.id)).toBe(false)
    // Demais construções intactas (só o apartamento saiu).
    expect(doc.buildings.map((b) => b.id)).toEqual(before.buildings.filter((b) => b.id !== apartment.id).map((b) => b.id))
  })

  it("CID-I-37: removeResidentsOf é puro e restrito ao conjunto informado", () => {
    const { buildings, citizens, house, apartment } = apartmentTown()
    const snapshot = structuredClone(citizens)
    const { citizens: rest, removed } = removeResidentsOf(citizens, buildings.filter((b) => b.id !== apartment.id), new Set([apartment.id]))
    expect(citizens).toEqual(snapshot) // entrada não é mutada
    expect(removed.map((c) => c.id)).toEqual(snapshot.filter((c) => c.homeBuildingId === apartment.id).map((c) => c.id))
    expect(rest.every((c) => c.homeBuildingId === house.id)).toBe(true)
    expect(removeResidentsOf(citizens, buildings, new Set()).removed).toEqual([])
  })

  it("CID-I-38: falha de persistência — nenhuma remoção parcial (nem a construção, nem os moradores, nem o reembolso)", async () => {
    freezeTime(T0)
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    const { authorization } = seedCity("u1", { money: 1000, buildings, citizens: [1, 2, 3, 4].map((n) => citizen(`c${n}`, house.id)) })
    const before = readCity<Doc>("u1")
    const writes = fakeDb.writesTo("cities/u1").length
    fakeDb.failNextTransactionCommits(50)
    const res = await postAction(authorization, { type: "DEMOLISH", x: house.x, z: house.z })
    fakeDb.failNextTransactionCommits(0)
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(readCity<Doc>("u1")).toEqual(before)
    expect(fakeDb.writesTo("cities/u1").length).toBe(writes)
  })

  it("CID-I-39: integridade referencial após ciclos sucessivos de BUILD → OCCUPY → DEMOLISH (e ao longo do tempo)", async () => {
    const clock = freezeTime(T0)
    const base = familyTownBuildings().filter((b) => b.type !== "HOUSE")
    const { authorization } = seedCity("u1", { money: 50_000, buildings: base })
    for (let cycle = 0; cycle < 4; cycle++) {
      expect((await postAction(authorization, { type: "BUILD", buildingType: "HOUSE", x: 5, z: 11, rotation: 0 })).body.success).toBe(true)
      expect((await postAction(authorization, { type: "OCCUPY", x: 5, z: 11 })).body.success).toBe(true)
      let doc = readCity<Doc>("u1")!
      expect(doc.citizens).toHaveLength(4)
      expect(integrityOf(doc).ok).toBe(true)
      clock.advance(REAL_HOUR)
      await getCity(authorization)
      expect((await postAction(authorization, { type: "DEMOLISH", x: 5, z: 11 })).body.success).toBe(true)
      doc = readCity<Doc>("u1")!
      expect(doc.citizens).toEqual([])
      noOrphans(doc)
      expect(integrityOf(doc).ok).toBe(true)
    }
    clock.advance(30 * REAL_HOUR)
    const final = (await getCity(authorization)).body.state
    expect(final.citizens).toEqual([])
  })
})

describe("KD-22 — DEMOLISH nos cenários do DebugTools (mesmo motor) e preservação do save oficial", () => {
  const OWNER = "owner-kd22"
  function enable() {
    vi.stubEnv("DEBUGTOOLS_ENABLED", "true")
    vi.stubEnv("DEBUGTOOLS_ALLOWED_UIDS", OWNER)
  }

  it("CID-I-40: demolir residência ocupada num cenário remove os moradores no cenário, sem inconsistência nova; o save oficial fica byte a byte igual", async () => {
    enable()
    freezeTime(T0)
    const town = apartmentTown()
    const { authorization } = seedCity(OWNER, { buildings: town.buildings, citizens: town.citizens })
    const officialBefore = readCity(OWNER)
    const officialWrites = fakeDb.writesTo(`cities/${OWNER}`).length
    const created = await postDebug(authorization, { command: "sandbox.create", args: { name: "KD-22", origin: "cloneOwnCity" } })
    expect(created.status).toBe(201)
    const sb = created.body.sandbox as { id: string; state: CityState; integrity: { ok: boolean; issues: unknown[] } }
    expect(sb.integrity.issues).toHaveLength(0)
    const res = await postDebug(authorization, { command: "buildings.demolish", sandboxId: sb.id, args: { x: town.apartment.x, z: town.apartment.z } })
    expect(res.body.ok).toBe(true)
    const view = res.body.sandbox as { state: CityState; integrity: { ok: boolean; issues: unknown[] } }
    expect(view.state.citizens.map((c) => c.id)).toEqual(["h1", "h2", "h3", "h4"])
    expect(view.state.citizens.every((c) => c.employed)).toBe(true)
    expect(view.integrity.issues).toHaveLength(0)
    expect(findOrphanCitizens(view.state.citizens, view.state.buildings)).toEqual([])
    // Save oficial preservado durante o uso dos cenários.
    expect(readCity(OWNER)).toEqual(officialBefore)
    expect(fakeDb.writesTo(`cities/${OWNER}`).length).toBe(officialWrites)
  })
})
