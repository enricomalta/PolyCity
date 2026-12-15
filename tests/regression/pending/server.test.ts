import { beforeEach, describe, expect, it } from "vitest"
import { getCity, postAction } from "../../support/api"
import { REAL_DAY, REAL_HOUR, freezeTime, T0 } from "../../support/clock"
import { seedMathRandom } from "../../support/rng"
import { readCity, seedCity } from "../../support/seed"
import { building, citizen, familyTownBuildings, road, terrainOverrides } from "../../fixtures/cities"
import { checkIntegrity } from "@/lib/debug/invariants"
import { findReturnTripRoutes, findWorkTripRoutes } from "@/lib/game/traffic"
import type { Building, Citizen } from "@/types/city"

// Defeitos conhecidos no servidor/rotas. Ver tests/regression/pending/README.md.
// Sprint 00.1: KD-05, KD-07..KD-11, KD-17, KD-18 e KD-20 foram corrigidos e
// promovidos para tests/integration (concurrency, validation, profile).
// Sprint 01: KD-14 promovido para tests/integration/persistence (PER-06..08).

beforeEach(() => {
  seedMathRandom(13)
})

const freshRoad = () => road(3, 3, { maintenance: { status: "REGULAR", wear: 0, degradationRate: 0.02, lastMaintainedAt: new Date(T0).toISOString() } })

describe("KD-06 — desgaste das vias depende do padrão de acesso (GET degrada, ações não) · Sprint 00.4 (antecipado da 07)", () => {
  async function wearAfter(pattern: "get-only" | "action-then-get") {
    const clock = freezeTime(T0)
    const { authorization } = seedCity(`u-${pattern}`, { buildings: [freshRoad()] })
    if (pattern === "action-then-get") {
      clock.set(T0 + 10 * REAL_DAY)
      await postAction(authorization, { type: "RENAME_CITY", name: "Qualquer" })
    }
    clock.set(T0 + 20 * REAL_DAY)
    await getCity(authorization)
    return readCity(`u-${pattern}`)!.buildings[0].maintenance!.wear
  }

  it("KD-06 evidência: com uma ação no dia 10 o desgaste no dia 20 é 20, sem ela é 40", async () => {
    expect(await wearAfter("get-only")).toBeCloseTo(40, 6)
    expect(await wearAfter("action-then-get")).toBeCloseTo(20, 6)
  })

  it.fails("KD-06 regra desejada: o desgaste após o mesmo tempo independe de quantas ações/leituras houve", async () => {
    expect(await wearAfter("action-then-get")).toBeCloseTo(await wearAfter("get-only"), 6)
  })
})

describe("KD-12 — MOVE permite levar construção para água/rocha (BUILD proíbe) · Sprint 03", () => {
  async function moveIntoWater() {
    freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: [building("HOUSE", 3, 3)], terrainOverrides: terrainOverrides({ "6:6": "WATER" }) })
    return postAction(authorization, { type: "MOVE", x: 3, z: 3, toX: 6, toZ: 6, rotation: 0 })
  }

  it("KD-12 evidência", async () => {
    expect((await moveIntoWater()).body.success).toBe(true)
    expect(readCity("u1")!.buildings[0]).toMatchObject({ x: 6, z: 6 })
  })

  it.fails("KD-12 regra desejada: MOVE aplica as mesmas restrições de terreno do BUILD", async () => {
    expect((await moveIntoWater()).body.success).toBe(false)
  })
})

describe("KD-19 — mensagem do MOVE com texto corrompido (U+FFFD) · Sprint 03", () => {
  async function moveFromEmptyTile() {
    freezeTime(T0)
    const { authorization } = seedCity("u1")
    return postAction(authorization, { type: "MOVE", x: 9, z: 9, toX: 1, toZ: 1, rotation: 0 })
  }

  it("KD-19 evidência: a mensagem contém o caractere de substituição U+FFFD", async () => {
    const res = await moveFromEmptyTile()
    expect(res.body.success).toBe(false)
    expect(res.body.message).toContain("\uFFFD")
  })

  it.fails("KD-19 regra desejada: 'Nenhuma construção encontrada aqui.' em UTF-8 correto", async () => {
    expect((await moveFromEmptyTile()).body.message).toBe("Nenhuma construção encontrada aqui.")
  })
})

describe("KD-22 — DEMOLISH de residência ocupada deixa moradores órfãos · Sprint 03", () => {
  // Registrado na Sprint 02.1 (prompt 11/12) a partir do cenário do proprietário:
  // 4 referentialIntegrity apontando para a construção inexistente b_bfdryauc,
  // 36 cidadãos × 32 habitantes derivados, sem DEMOLISH no histórico do cenário
  // (o defeito veio da cidade oficial). A Sprint 03 já prevê a regra ("Demolição
  // residencial não deve deixar residentes órfãos"). NÃO corrigido aqui; os dados
  // do save oficial não são alterados.
  async function demolishOccupiedHouse() {
    freezeTime(T0)
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    const citizens = [1, 2, 3, 4].map((n) => citizen(`c${n}`, house.id, { employed: true, lifeStage: "ADULT" }))
    const { authorization } = seedCity("u1", { buildings, citizens })
    const res = await postAction(authorization, { type: "DEMOLISH", x: house.x, z: house.z })
    const doc = readCity("u1")!
    return { res, doc, houseId: house.id }
  }

  it("KD-22 evidência: casa some, população derivada cai 4, os 4 moradores ficam (ainda empregados) e a integridade acusa 4 referentialIntegrity", async () => {
    const { res, doc, houseId } = await demolishOccupiedHouse()
    expect(res.body.success).toBe(true)
    expect(doc.buildings.some((b) => b.id === houseId)).toBe(false)
    expect(res.body.state.population).toBe(0)
    const orphans = doc.citizens.filter((c) => c.homeBuildingId === houseId)
    expect(orphans).toHaveLength(4)
    // Efeito colateral: os órfãos continuam ocupando vagas de emprego.
    expect(orphans.every((c) => c.employed === true && typeof c.workplaceBuildingId === "string")).toBe(true)
    const issues = checkIntegrity({ money: doc.money, buildings: doc.buildings, citizens: doc.citizens }).issues
    expect(issues.map((i) => i.code)).toEqual(["referentialIntegrity", "referentialIntegrity", "referentialIntegrity", "referentialIntegrity"])
    expect(issues.every((i) => i.message.includes(`mora em construção inexistente (${houseId})`))).toBe(true)
  })

  // Prompt 15 — efeitos dos órfãos (evidência do estado ATUAL, sem corrigir).
  // Reproduz o caminho do save do proprietário: LOW_INCOME_APARTMENT ocupado
  // (24 moradores, b_vkb4jw21 no JSON) demolido pela ação oficial. Referência
  // correta de hoje: VACATE antes do DEMOLISH (moradores saem da cidade).
  async function demolishOccupiedApartment(uid: string, vacateFirst: boolean) {
    const clock = freezeTime(T0)
    const buildings: Building[] = [...familyTownBuildings({ occupied: true }), building("LOW_INCOME_APARTMENT", 4, 11, { occupied: true })]
    const house = buildings.find((b) => b.type === "HOUSE")!
    const apartment = buildings.find((b) => b.type === "LOW_INCOME_APARTMENT")!
    const citizens = [...Array.from({ length: 24 }, (_, n) => citizen(`a${n}`, apartment.id)), ...[1, 2, 3, 4].map((n) => citizen(`h${n}`, house.id))]
    const { authorization } = seedCity(uid, { buildings, citizens })
    if (vacateFirst) expect((await postAction(authorization, { type: "VACATE", x: apartment.x, z: apartment.z })).body.success).toBe(true)
    const res = await postAction(authorization, { type: "DEMOLISH", x: apartment.x, z: apartment.z })
    expect(res.body.success).toBe(true)
    const doc = readCity<{ citizens: Citizen[]; buildings: Building[] }>(uid)!
    const state = res.body.state
    const goingToWork = doc.citizens.map((c) => (c.employed ? { ...c, workState: "TO_WORK" as const } : c))
    const goingHome = doc.citizens.map((c) => (c.employed ? { ...c, workState: "TO_HOME" as const } : c))
    return {
      clock,
      authorization,
      state,
      orphans: doc.citizens.filter((c) => c.homeBuildingId === apartment.id),
      housed: doc.citizens.filter((c) => c.homeBuildingId === house.id),
      workTrips: findWorkTripRoutes(doc.buildings, goingToWork),
      returnTrips: findReturnTripRoutes(doc.buildings, goingHome),
      apartmentId: apartment.id,
    }
  }

  it("KD-22 evidência (efeitos): órfãos retêm as vagas de emprego; moradores reais ficam desempregados, sem viagens de trabalho (veículos) e sem imposto de renda", async () => {
    const orphaned = await demolishOccupiedApartment("u-kd22-a", false)
    const reference = await demolishOccupiedApartment("u-kd22-b", true)
    // Mesma população derivada (só a casa de 4) nos dois caminhos…
    expect(orphaned.state.population).toBe(4)
    expect(reference.state.population).toBe(4)
    // …mas 24 órfãos continuam na lista e ficam com TODAS as 16 vagas (SHOP 6 + usina 8 + caixa d'água 2).
    expect(orphaned.orphans).toHaveLength(24)
    expect(orphaned.orphans.filter((c) => c.employed)).toHaveLength(16)
    expect(orphaned.housed.filter((c) => c.employed)).toHaveLength(0)
    expect(reference.housed.filter((c) => c.employed)).toHaveLength(4)
    // Trânsito: órfão não gera carro (sem casa → sem rota); morador sem vaga também não.
    expect(orphaned.workTrips).toHaveLength(0)
    expect(orphaned.returnTrips).toHaveLength(0)
    expect(reference.workTrips).toHaveLength(4)
    expect(reference.returnTrips).toHaveLength(4)
    expect(orphaned.workTrips.some((t) => orphaned.orphans.some((o) => o.id === t.citizenId))).toBe(false)
    // Orçamento: órfão não é contribuinte (computeBudget ignora quem não tem casa) e ocupa a vaga de quem seria.
    expect(orphaned.state.budget.bases.workers).toBe(0)
    expect(orphaned.state.budget.revenue.incomeTax).toBe(0)
    expect(orphaned.state.budget.revenue.consumptionTax).toBe(0)
    expect(reference.state.budget.revenue.incomeTax).toBeGreaterThan(0)
    expect(reference.state.budget.revenue.consumptionTax).toBeGreaterThan(0)
    expect(orphaned.state.budget.net).toBeLessThan(reference.state.budget.net)
  })

  it("KD-22 evidência (efeitos, atualizada no prompt 18): órfão empregado não fica mais preso em TO_WORK — sem casa não há rota, a viagem não começa; continua órfão (KD-22 aberto) e a lista de cidadãos não cresce sozinha", async () => {
    // Até o prompt 17 o órfão entrava em TO_WORK de dia e nunca saía (DAY e
    // NIGHT:TO_WORK). O tratamento de cidadãos SEM ROTA (prompt 18, decisão 2
    // do proprietário) vale para qualquer cidadão: a casa não existe → não há
    // deslocamento → ele não entra em trânsito. O defeito KD-22 em si (morador
    // referenciando casa demolida) NÃO foi corrigido: o it.fails abaixo segue
    // falhando, ninguém é removido, realojado ou perde o emprego.
    const { clock, authorization, apartmentId } = await demolishOccupiedApartment("u-kd22-c", false)
    const stages = new Set<string>()
    let maxCitizens = 0
    let employedOrphansSeen = 0
    for (let i = 0; i < 30; i++) {
      clock.advance(REAL_HOUR)
      const state = (await getCity(authorization)).body.state
      maxCitizens = Math.max(maxCitizens, state.citizens.length)
      const employedOrphans = state.citizens.filter((c) => c.homeBuildingId === apartmentId && c.employed)
      employedOrphansSeen = Math.max(employedOrphansSeen, employedOrphans.length)
      if (employedOrphans.length === 0) continue
      const states = [...new Set(employedOrphans.map((c) => c.workState))].join("/")
      stages.add(`${state.timeStage}:${states}`)
    }
    // Continuam órfãos e empregados (emprego preservado)…
    expect(employedOrphansSeen).toBeGreaterThan(0)
    // …mas nunca em trânsito sem rota, de dia ou de noite.
    expect(stages.has("DAY:HOME")).toBe(true)
    expect(stages.has("NIGHT:HOME")).toBe(true)
    expect([...stages].some((s) => s.includes("TO_WORK") || s.includes("TO_HOME") || s.endsWith(":WORK"))).toBe(false)
    // Reconciliação não duplica nem cria cidadãos (28 = 24 órfãos + 4 moradores).
    expect(maxCitizens).toBe(28)
    // HOME é estado de deslocamento, NÃO prova de residência válida: todo
    // órfão em HOME continua acusado pela integridade (referentialIntegrity).
    const doc = readCity<{ money: number; buildings: Building[]; citizens: Citizen[] }>("u-kd22-c")!
    const orphans = doc.citizens.filter((c) => c.homeBuildingId === apartmentId)
    expect(orphans.length).toBe(24)
    expect(orphans.every((c) => c.workState === "HOME")).toBe(true)
    const report = checkIntegrity({ money: doc.money, buildings: doc.buildings, citizens: doc.citizens })
    expect(report.ok).toBe(false)
    const flagged = new Set(report.issues.filter((i) => i.code === "referentialIntegrity" && i.message.includes("inexistente")).map((i) => i.entity))
    for (const orphan of orphans) expect(flagged.has(orphan.id)).toBe(true)
  })

  it.fails("KD-22 regra desejada: após DEMOLISH nenhum cidadão referencia construção inexistente (integridade referencial íntegra)", async () => {
    const { doc } = await demolishOccupiedHouse()
    const ids = new Set(doc.buildings.map((b) => b.id))
    expect(doc.citizens.filter((c) => !ids.has(c.homeBuildingId))).toEqual([])
    expect(checkIntegrity({ money: doc.money, buildings: doc.buildings, citizens: doc.citizens }).ok).toBe(true)
  })
})

