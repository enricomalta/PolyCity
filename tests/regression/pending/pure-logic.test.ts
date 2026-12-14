import { describe, expect, it } from "vitest"
import { calculateCitizenOpinion, deriveServiceIndices, DEFAULT_POLICY } from "@/lib/game/economy"
import { findVacantConnectedHouses } from "@/lib/game/traffic"
import { hasBuildingUtility } from "@/lib/game/utilityNetwork"
import { citizen, familyTownBuildings } from "../../fixtures/cities"

// Defeitos conhecidos em lógica pura. Ver tests/regression/pending/README.md.
// KD-01 foi corrigido na Sprint 02 e promovido para tests/unit/clock.test.ts (CLK-14).

describe("KD-03 — spawn de moradores ignora energia/água; o servidor rejeita OCCUPY · Sprint 03", () => {
  const buildings = familyTownBuildings({ withUtilities: false })
  const house = buildings.find((item) => item.type === "HOUSE")!

  it("KD-03 evidência: casa sem utilidades é listada como destino de spawn", () => {
    expect(hasBuildingUtility(buildings, house, "ELECTRIC_GRID")).toBe(false)
    expect(findVacantConnectedHouses(buildings).map((item) => item.buildingId)).toEqual([house.id])
  })

  it.fails("KD-03 regra desejada: spawn só escolhe casas que o servidor aceitaria (energia e água ativas)", () => {
    expect(findVacantConnectedHouses(buildings)).toEqual([])
  })
})

describe("KD-04 — calculateCitizenOpinion não devolve todas as dimensões de CitizenOpinion · Sprint 13", () => {
  const all = ["economy", "education", "government", "health", "housing", "prevention", "score", "security", "services", "taxes", "transit", "waste"]
  const opinion = () => calculateCitizenOpinion(citizen("c1", "h1"), DEFAULT_POLICY, deriveServiceIndices(DEFAULT_POLICY, 4))

  it("KD-04 evidência: apenas 6 de 12 dimensões são devolvidas (também é erro TS2740 no typecheck)", () => {
    expect(Object.keys(opinion()).sort()).toEqual(["economy", "government", "housing", "score", "services", "taxes"])
  })

  it.fails("KD-04 regra desejada: todas as dimensões declaradas em CitizenOpinion existem e são numéricas", () => {
    const result = opinion() as unknown as Record<string, unknown>
    for (const key of all) expect(typeof result[key]).toBe("number")
  })
})
