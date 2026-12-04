import { describe, expect, it } from "vitest"
import {
  canCitizenWork,
  createCitizen,
  getCitizenEducation,
  getCitizenLifeStage,
  updateCitizenWorkStates,
} from "@/lib/game/citizens"
import { findReturnTripRoutes, findVacantConnectedHouses, findWorkTripRoutes, isHouseReachable } from "@/lib/game/traffic"
import { DISCONNECTED_ROAD, EDGE_ROAD, building, citizen, familyTownBuildings } from "../fixtures/cities"

// Matriz: Cidadãos e tráfego (CID-xx). Lógica pura e isomórfica.

describe("citizens", () => {
  it.each([
    [0, "BABY"], [3, "BABY"], [4, "CHILD"], [11, "CHILD"], [12, "TEEN"],
    [17, "TEEN"], [18, "ADULT"], [64, "ADULT"], [65, "ELDERLY"],
  ] as const)("CID-01: idade %i → %s", (age, stage) => {
    expect(getCitizenLifeStage(age)).toBe(stage)
  })

  it("CID-02: só adultos podem trabalhar", () => {
    expect(canCitizenWork(citizen("a", "h"))).toBe(true)
    expect(canCitizenWork(citizen("b", "h", { lifeStage: "ELDERLY" }))).toBe(false)
    expect(canCitizenWork(citizen("c", "h", { lifeStage: "TEEN" }))).toBe(false)
  })

  it("CID-03: createCitizen preenche todos os campos obrigatórios com defaults", () => {
    const c = createCitizen("c1", "Ana", 30, "h1")
    expect(c).toMatchObject({ id: "c1", homeBuildingId: "h1", employed: false, workState: "HOME", lifeStage: "ADULT" })
    expect(Object.keys(c.opinion).sort()).toEqual(
      ["economy", "education", "government", "health", "housing", "prevention", "score", "security", "services", "taxes", "transit", "waste"],
    )
    expect(getCitizenEducation(30)).toBe("NONE")
  })

  it("CID-04: dia — quem está em casa sai para o trabalho; quem volta continua voltando", () => {
    const list = [
      citizen("a", "h", { employed: true, workplaceBuildingId: "w", workState: "HOME" }),
      citizen("b", "h", { employed: true, workplaceBuildingId: "w", workState: "TO_HOME" }),
      citizen("c", "h", { employed: false, workState: "TO_WORK" }),
    ]
    const result = updateCitizenWorkStates(list, 1)
    expect(result.map((item) => item.workState)).toEqual(["TO_WORK", "TO_HOME", "HOME"])
  })

  it("CID-05: noite — quem está no trabalho volta; quem ainda vai termina a ida", () => {
    const list = [
      citizen("a", "h", { employed: true, workplaceBuildingId: "w", workState: "WORK" }),
      citizen("b", "h", { employed: true, workplaceBuildingId: "w", workState: "TO_WORK" }),
    ]
    expect(updateCitizenWorkStates(list, 0).map((item) => item.workState)).toEqual(["TO_HOME", "TO_WORK"])
  })
})

describe("traffic — casas vagas alcançáveis", () => {
  it("CID-06: casa vaga junto a estrada ligada à borda é destino válido", () => {
    expect(findVacantConnectedHouses(familyTownBuildings())).toEqual([
      { x: 5, z: 11, buildingId: "fx_house_5_11", roadX: 5, roadZ: 10 },
    ])
    expect(isHouseReachable(5, 11, familyTownBuildings())).toBe(true)
  })

  it("CID-07: casa ocupada, fechada ou não residencial não é destino", () => {
    expect(findVacantConnectedHouses(familyTownBuildings({ occupied: true }))).toEqual([])
    const closed = familyTownBuildings().map((item) => (item.type === "HOUSE" ? { ...item, closed: true } : item))
    expect(findVacantConnectedHouses(closed)).toEqual([])
  })

  it("CID-08: casa junto a estrada desconectada da borda não é destino", () => {
    expect(findVacantConnectedHouses([...DISCONNECTED_ROAD(), building("HOUSE", 21, 21)])).toEqual([])
  })

  it("CID-09: rota casa→trabalho e trabalho→casa para cidadão empregado", () => {
    const buildings = [...EDGE_ROAD(), building("HOUSE", 2, 11, { occupied: true }), building("SHOP", 8, 11)]
    const worker = citizen("w1", "fx_house_2_11", { employed: true, workplaceBuildingId: "fx_shop_8_11", workState: "TO_WORK" })
    const [toWork] = findWorkTripRoutes(buildings, [worker])
    expect(toWork).toMatchObject({ citizenId: "w1", homeRoadX: 2, homeRoadZ: 10, workplaceRoadX: 8, workplaceRoadZ: 10 })
    expect(toWork.path).toHaveLength(7)
    const [toHome] = findReturnTripRoutes(buildings, [{ ...worker, workState: "TO_HOME" }])
    expect(toHome.path[0]).toEqual({ x: 8, z: 10 })
    expect(toHome.path.at(-1)).toEqual({ x: 2, z: 10 })
  })

  it("CID-10: sem rota quando o trabalho está fechado ou o cidadão não está em trânsito", () => {
    const buildings = [...EDGE_ROAD(), building("HOUSE", 2, 11), building("SHOP", 8, 11, { closed: true })]
    const worker = citizen("w1", "fx_house_2_11", { employed: true, workplaceBuildingId: "fx_shop_8_11", workState: "TO_WORK" })
    expect(findWorkTripRoutes(buildings, [worker])).toEqual([])
    expect(findWorkTripRoutes(buildings, [{ ...worker, workState: "HOME" }])).toEqual([])
  })
})
