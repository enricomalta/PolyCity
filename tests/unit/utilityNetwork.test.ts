import { describe, expect, it } from "vitest"
import {
  getUtilityFlow,
  hasBuildingUtility,
  hasBuildingUtilityToEdge,
  isUtilityConnected,
} from "@/lib/game/utilityNetwork"
import { deriveState, DEFAULT_POLICY } from "@/lib/game/economy"
import { building, familyTownBuildings, road } from "../fixtures/cities"
import { T0 } from "../support/clock"

// Matriz: Água/energia (UTL-xx). Conectividade de rede, NÃO capacidade.

const house = () => building("HOUSE", 5, 11, { occupied: true })

describe("utilityNetwork — conectividade", () => {
  it("UTL-01: rede isolada (sem fonte e sem borda) não alimenta ninguém", () => {
    const buildings = [road(5, 10), building("ELECTRIC_GRID", 5, 10), house()]
    expect(getUtilityFlow(buildings, "ELECTRIC_GRID").tiles.size).toBe(0)
    expect(hasBuildingUtility(buildings, house(), "ELECTRIC_GRID")).toBe(false)
  })

  it("UTL-02: fonte local adjacente ativa a componente da rede", () => {
    const buildings = [road(5, 10), building("ELECTRIC_GRID", 5, 10), building("POWER_PLANT", 5, 9), house()]
    expect(isUtilityConnected(buildings, 5, 10, "ELECTRIC_GRID")).toBe(true)
    expect(hasBuildingUtility(buildings, house(), "ELECTRIC_GRID")).toBe(true)
  })

  it("UTL-03: rede que toca a borda é considerada ativa (importação) sem fonte local", () => {
    const buildings = [road(0, 10), road(1, 10), building("ELECTRIC_GRID", 0, 10), building("ELECTRIC_GRID", 1, 10), building("HOUSE", 1, 11)]
    expect(getUtilityFlow(buildings, "ELECTRIC_GRID").edgeTiles.has("0:10")).toBe(true)
    expect(hasBuildingUtility(buildings, building("HOUSE", 1, 11), "ELECTRIC_GRID")).toBe(true)
  })

  it("UTL-04: redes separadas não se misturam (componente com fonte vs. sem fonte)", () => {
    const buildings = [
      building("ELECTRIC_GRID", 5, 10), building("POWER_PLANT", 5, 9),
      building("ELECTRIC_GRID", 20, 20), building("HOUSE", 20, 21),
    ]
    expect(hasBuildingUtility(buildings, building("HOUSE", 20, 21), "ELECTRIC_GRID")).toBe(false)
  })

  it("UTL-05: remover um trecho desconecta o restante da rede", () => {
    const line = [5, 6, 7, 8].map((x) => building("ELECTRIC_GRID", x, 10))
    const consumer = building("HOUSE", 8, 11)
    const full = [...line, building("POWER_PLANT", 5, 9), consumer]
    expect(hasBuildingUtility(full, consumer, "ELECTRIC_GRID")).toBe(true)
    const cut = full.filter((item) => !(item.type === "ELECTRIC_GRID" && item.x === 6))
    expect(hasBuildingUtility(cut, consumer, "ELECTRIC_GRID")).toBe(false)
  })

  it("UTL-06: saneamento tem duas fontes válidas (caixa d'água e estação de tratamento)", () => {
    const sewer = building("SEWER_NETWORK", 5, 10)
    expect(hasBuildingUtility([sewer, building("WATER_TOWER", 5, 9), house()], house(), "SEWER_NETWORK")).toBe(true)
    expect(hasBuildingUtility([sewer, building("SEWAGE_TREATMENT_PLANT", 5, 9), house()], house(), "SEWER_NETWORK")).toBe(true)
    expect(hasBuildingUtility([sewer, building("POWER_PLANT", 5, 9), house()], house(), "SEWER_NETWORK")).toBe(false)
  })

  it("UTL-07: excedente exportável só existe quando a rede da fonte chega à borda", () => {
    const toEdge = [0, 1, 2, 3, 4, 5].map((x) => building("ELECTRIC_GRID", x, 10))
    const plant = building("POWER_PLANT", 5, 9)
    expect(hasBuildingUtilityToEdge([...toEdge, plant], plant, "ELECTRIC_GRID")).toBe(true)
    const state = deriveState([...toEdge, plant], 0, DEFAULT_POLICY, T0, T0)
    expect(state.energyExport).toBe(100)
  })

  it("UTL-08: [atual] conectividade ≠ capacidade — consumidor conectado conta mesmo com déficit", () => {
    // Uma usina (100) e consumo maior que a produção: a casa continua
    // "conectada". A regra de capacidade não existe hoje (ver docs/SIMULACAO.md).
    // Rede na linha z=10; casas encostadas nas linhas z=9 (x=1..29) e z=11
    // (x=0..29): 59 casas × 2 de consumo = 118 > 100 de produção.
    const north = Array.from({ length: 29 }, (_, i) => building("HOUSE", i + 1, 9, { occupied: true }))
    const south = Array.from({ length: 30 }, (_, x) => building("HOUSE", x, 11, { occupied: true }))
    const many = [...south, ...north]
    const grid = Array.from({ length: 30 }, (_, x) => building("ELECTRIC_GRID", x, 10))
    const buildings = [...grid, building("POWER_PLANT", 0, 9), ...many]
    const state = deriveState(buildings, 0, DEFAULT_POLICY, T0, T0)
    expect(state.energy).toBeLessThan(0)
    expect(hasBuildingUtility(buildings, many[0], "ELECTRIC_GRID")).toBe(true)
  })

  it("UTL-09: fixture família conectada tem energia e saneamento na casa", () => {
    const buildings = familyTownBuildings()
    const home = buildings.find((item) => item.type === "HOUSE")!
    expect(hasBuildingUtility(buildings, home, "ELECTRIC_GRID")).toBe(true)
    expect(hasBuildingUtility(buildings, home, "SEWER_NETWORK")).toBe(true)
  })
})
