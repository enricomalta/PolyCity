import { beforeEach, describe, expect, it } from "vitest"
import { getCity, postAction } from "../../support/api"
import { REAL_DAY, freezeTime, T0 } from "../../support/clock"
import { seedMathRandom } from "../../support/rng"
import { readCity, seedCity } from "../../support/seed"
import { building, citizen, familyTownBuildings, road, terrainOverrides } from "../../fixtures/cities"
import { checkIntegrity } from "@/lib/debug/invariants"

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

  it.fails("KD-22 regra desejada: após DEMOLISH nenhum cidadão referencia construção inexistente (integridade referencial íntegra)", async () => {
    const { doc } = await demolishOccupiedHouse()
    const ids = new Set(doc.buildings.map((b) => b.id))
    expect(doc.citizens.filter((c) => !ids.has(c.homeBuildingId))).toEqual([])
    expect(checkIntegrity({ money: doc.money, buildings: doc.buildings, citizens: doc.citizens }).ok).toBe(true)
  })
})

