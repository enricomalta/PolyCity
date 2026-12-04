import { beforeEach, describe, expect, it } from "vitest"
import { getCity, postAction } from "../support/api"
import { fakeDb } from "../support/firebaseAdminFake"
import { REAL_SECOND, freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { DISCONNECTED_ROAD, building, citizen, familyTownBuildings } from "../fixtures/cities"

// Matriz: Cidadãos e tráfego (CID-I-xx) — regras autoritativas no servidor.

beforeEach(() => {
  seedMathRandom(3)
})

describe("OCCUPY", () => {
  it("CID-I-01: casa vaga, alcançável e com energia+água recebe uma família", async () => {
    freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings() })
    const res = await postAction(authorization, { type: "OCCUPY", x: 5, z: 11 })
    expect(res.body).toMatchObject({ success: true, message: "Uma família se mudou para casa." })
    const stored = readCity("u1")!
    expect(stored.buildings.find((item) => item.id === "fx_house_5_11")!.occupied).toBe(true)
    expect(stored.citizens).toHaveLength(4)
    expect(new Set(stored.citizens.map((item) => item.id)).size).toBe(4)
    for (const person of stored.citizens) expect(person.homeBuildingId).toBe("fx_house_5_11")
    expect(res.body.state.population).toBe(4)
  })

  it("CID-I-02: servidor rejeita casa sem energia/água mesmo alcançável pela via", async () => {
    freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings({ withUtilities: false }) })
    const res = await postAction(authorization, { type: "OCCUPY", x: 5, z: 11 })
    expect(res.body).toMatchObject({ success: false, message: "Esta residência precisa de energia e água por uma rede ativa." })
    expect(readCity("u1")!.citizens).toEqual([])
  })

  it("CID-I-03: repetir OCCUPY não duplica moradores (idempotência por estado)", async () => {
    freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings() })
    await postAction(authorization, { type: "OCCUPY", x: 5, z: 11 })
    const again = await postAction(authorization, { type: "OCCUPY", x: 5, z: 11 })
    expect(again.body).toMatchObject({ success: false, message: "Esta casa já está ocupada." })
    expect(readCity("u1")!.citizens).toHaveLength(4)
  })

  it("CID-I-04: rejeita residência fechada, não alcançável, não residencial e tile vazio", async () => {
    freezeTime(T0)
    const closed = familyTownBuildings().map((item) => (item.type === "HOUSE" ? { ...item, closed: true } : item))
    const a = seedCity("closed", { buildings: closed })
    expect((await postAction(a.authorization, { type: "OCCUPY", x: 5, z: 11 })).body.message).toBe("Esta residência está fechada.")

    const b = seedCity("far", { buildings: [...DISCONNECTED_ROAD(), building("HOUSE", 21, 21)] })
    expect((await postAction(b.authorization, { type: "OCCUPY", x: 21, z: 21 })).body.message).toBe("Esta casa não está conectada à rede viária da cidade.")

    const c = seedCity("shop", { buildings: familyTownBuildings() })
    expect((await postAction(c.authorization, { type: "OCCUPY", x: 6, z: 11 })).body.message).toBe("Esta construção não é residencial.")
    expect((await postAction(c.authorization, { type: "OCCUPY", x: 30, z: 30 })).body.message).toBe("Nenhuma construção encontrada aqui.")
  })

  it("CID-I-05: adultos são empregados até a capacidade de vagas", async () => {
    freezeTime(T0)
    // 6 adultos e uma loja com 6 vagas + usina (8) + caixa (2) → todos empregados.
    const adults = Array.from({ length: 6 }, (_, i) => citizen(`a${i}`, "fx_house_5_11"))
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings({ occupied: true }), citizens: adults })
    await postAction(authorization, { type: "BUILD", buildingType: "PARK", x: 20, z: 20, rotation: 0 })
    const stored = readCity("u1")!
    const byWorkplace = new Map<string, number>()
    for (const person of stored.citizens) {
      expect(person.employed).toBe(true)
      byWorkplace.set(person.workplaceBuildingId!, (byWorkplace.get(person.workplaceBuildingId!) ?? 0) + 1)
    }
    expect(byWorkplace.get("fx_shop_6_11")).toBe(6)
  })
})

describe("rotina trabalho/casa", () => {
  const worker = (state: string) =>
    citizen("w1", "fx_house_5_11", { employed: true, workplaceBuildingId: "fx_shop_6_11", workState: state })

  it("CID-I-06: ARRIVE_WORK só aceita quem está TO_WORK; ARRIVE_HOME só quem está TO_HOME", async () => {
    freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings({ occupied: true }), citizens: [worker("TO_WORK")] })
    expect((await postAction(authorization, { type: "ARRIVE_HOME", citizenId: "w1" })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "ARRIVE_WORK", citizenId: "w1" })).body.success).toBe(true)
    expect(readCity("u1")!.citizens[0].workState).toBe("WORK")
    expect((await postAction(authorization, { type: "ARRIVE_WORK", citizenId: "w1" })).body.success).toBe(false)
    expect((await postAction(authorization, { type: "ARRIVE_WORK", citizenId: "nao-existe" })).body.message).toBe("Cidadão não encontrado.")
  })

  it("CID-I-07: virada para a noite (18:00) faz quem está no trabalho voltar para casa", async () => {
    const clock = freezeTime(T0)
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings({ occupied: true }), citizens: [worker("WORK")] })
    clock.set(T0 + 660 * REAL_SECOND + 1) // 18:00 + 1 ms
    const res = await getCity(authorization)
    expect(res.body.state.clock.stage).toBe("NIGHT")
    const stored = readCity("u1")!
    expect(stored.timeStage).toBe(0)
    expect(stored.citizens[0].workState).toBe("TO_HOME")
  })
})

describe("VACATE / CLOSE / OPEN", () => {
  it("CID-I-08: [atual] VACATE remove os moradores imediatamente (sem viagem de saída)", async () => {
    freezeTime(T0)
    const residents = [citizen("r1", "fx_house_5_11"), citizen("r2", "fx_house_5_11"), citizen("x1", "outra")]
    const { authorization } = seedCity("u1", { buildings: familyTownBuildings({ occupied: true }), citizens: residents })
    const res = await postAction(authorization, { type: "VACATE", x: 5, z: 11 })
    expect(res.body.success).toBe(true)
    const stored = readCity("u1")!
    expect(stored.buildings.find((item) => item.id === "fx_house_5_11")!.occupied).toBe(false)
    expect(stored.citizens.map((item) => item.id)).toEqual(["x1"])
  })

  it("CID-I-09: fechar o local de trabalho desemprega; reabrir reemprega", async () => {
    freezeTime(T0)
    const buildings = [...familyTownBuildings({ occupied: true, withUtilities: false })]
    const { authorization } = seedCity("u1", { buildings, citizens: [citizen("w1", "fx_house_5_11", { employed: true, workplaceBuildingId: "fx_shop_6_11" })] })
    await postAction(authorization, { type: "CLOSE", x: 6, z: 11 })
    expect(readCity("u1")!.citizens[0]).toMatchObject({ employed: false })
    expect(readCity("u1")!.citizens[0].workplaceBuildingId).toBeUndefined()
    expect((await postAction(authorization, { type: "CLOSE", x: 6, z: 11 })).body.success).toBe(false)
    await postAction(authorization, { type: "OPEN", x: 6, z: 11 })
    expect(readCity("u1")!.citizens[0]).toMatchObject({ employed: true, workplaceBuildingId: "fx_shop_6_11" })
    expect((await postAction(authorization, { type: "OPEN", x: 6, z: 11 })).body.success).toBe(false)
    expect(fakeDb.read("cities/u1")).toBeDefined()
  })
})
