import { afterEach, describe, expect, it } from "vitest"
import type { Building, Citizen } from "@/types/city"
import type { BuildingType } from "@/types/game"
import { GRID_SIZE } from "@/lib/game/constants"
import {
  clearRoadNetworkCache,
  findReturnTripRoutes,
  findRoadPath,
  findSpawnPoints,
  findVacantConnectedHouses,
  findWorkTripRoutes,
  isHouseReachable,
  reachableRoadTiles,
} from "@/lib/game/traffic"
import { buildScenario } from "../perf/scenario"
import { citizen, familyTownBuildings, road } from "../fixtures/cities"
import { mulberry32 } from "../support/rng"
import {
  legacyFindReturnTripRoutes,
  legacyFindRoadPath,
  legacyFindSpawnPoints,
  legacyFindVacantConnectedHouses,
  legacyFindWorkTripRoutes,
  legacyIsHouseReachable,
  legacyReachableRoadTiles,
} from "../support/legacyTraffic"

// Matriz: Desempenho (PERF-xx). Sprint 00.2 / P5 — o cache de rede viária
// deve devolver EXATAMENTE o que o algoritmo anterior (sem cache, copiado em
// tests/support/legacyTraffic.ts) devolve, inclusive depois de construir,
// demolir, fechar e reabrir vias, e de mudar ocupação e cidadãos.

const HOMES: BuildingType[] = ["HOUSE", "LOW_INCOME_HOUSE", "SMALL_APARTMENT", "MIDDLE_INCOME_APARTMENT"]
const WORK: BuildingType[] = ["SHOP", "FACTORY", "COMMERCIAL_BUILDING", "TECH_FACTORY", "PARK", "HOSPITAL"]
const WORK_STATES = ["TO_WORK", "TO_WORK", "TO_HOME", "TO_HOME", "HOME", "WORK"]

interface City {
  buildings: Building[]
  citizens: Citizen[]
}

// Malha aleatória por passeios a partir da borda (garante pontos de entrada),
// com pontes e vias fechadas; casas e locais de trabalho encostados nas ruas.
function randomCity(seed: number): City {
  const random = mulberry32(seed)
  const pick = <T,>(values: readonly T[]) => values[Math.floor(random() * values.length)]
  const buildings: Building[] = []
  const used = new Set<string>()
  let seq = 0
  const add = (type: BuildingType, x: number, z: number, extra: Partial<Building> = {}) => {
    if (x < 0 || z < 0 || x >= GRID_SIZE || z >= GRID_SIZE || used.has(`${x}:${z}`)) return null
    used.add(`${x}:${z}`)
    const b: Building = { id: `tc_${seed}_${seq++}`, type, x, z, rotation: 0, level: 1, ...extra }
    buildings.push(b)
    return b
  }
  const walks = 2 + Math.floor(random() * 4)
  for (let w = 0; w < walks; w += 1) {
    let x = random() < 0.5 ? 0 : Math.floor(random() * GRID_SIZE)
    let z = x === 0 ? Math.floor(random() * GRID_SIZE) : 0
    let dir = x === 0 ? [1, 0] : [0, 1]
    for (let step = 0; step < 60; step += 1) {
      const roll = random()
      const extra: Partial<Building> = roll < 0.03 ? { closed: true } : roll < 0.05 ? { roadCondition: "CLOSED" } : {}
      add(random() < 0.08 ? "BRIDGE" : "ROAD", x, z, extra)
      if (random() < 0.25) dir = pick([[1, 0], [-1, 0], [0, 1], [0, -1]])
      x = Math.min(GRID_SIZE - 1, Math.max(0, x + dir[0]))
      z = Math.min(GRID_SIZE - 1, Math.max(0, z + dir[1]))
    }
  }
  const roads = buildings.slice()
  const homes: Building[] = []
  const works: Building[] = []
  for (const r of roads) {
    for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const roll = random()
      if (roll < 0.18) {
        const home = add(pick(HOMES), r.x + dx, r.z + dz, { occupied: random() < 0.5, closed: random() < 0.05 })
        if (home) homes.push(home)
      } else if (roll < 0.3) {
        const work = add(pick(WORK), r.x + dx, r.z + dz, { closed: random() < 0.05 })
        if (work) works.push(work)
      }
    }
  }
  const citizens: Citizen[] = []
  for (let i = 0; i < homes.length * 2; i += 1) {
    const employed = random() < 0.85
    citizens.push(
      citizen(`tc_c_${seed}_${i}`, random() < 0.95 ? pick(homes).id : "missing-home", {
        employed,
        workplaceBuildingId: employed && works.length > 0 ? (random() < 0.95 ? pick(works).id : "missing-work") : undefined,
        workState: pick(WORK_STATES),
      }),
    )
  }
  return { buildings, citizens }
}

// Prompt 17 — ida/volta do trabalho deixaram de exigir conexão com a BORDA.
// Toda rota que o algoritmo anterior encontrava continua IDÊNTICA; as rotas
// novas (malha interna) precisam ser caminhos válidos por ruas abertas entre
// uma rua vizinha da casa e uma rua vizinha do trabalho.
let internalRoutes = 0

function expectRoutesExtendLegacy(buildings: Building[], current: ReturnType<typeof findWorkTripRoutes>, legacy: ReturnType<typeof findWorkTripRoutes>, label: string) {
  const legacyIds = new Set(legacy.map((r) => r.citizenId))
  expect(current.filter((r) => legacyIds.has(r.citizenId)), label).toEqual(legacy)
  const open = new Set(
    buildings.filter((b) => (b.type === "ROAD" || b.type === "BRIDGE") && !b.closed && b.roadCondition !== "CLOSED").map((b) => `${b.x}:${b.z}`),
  )
  const byId = new Map(buildings.map((b) => [b.id, b]))
  const adjacent = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) === 1
  const extras = current.filter((r) => !legacyIds.has(r.citizenId))
  for (const route of extras) {
    for (const p of route.path) expect(open.has(`${p.x}:${p.z}`), `${label}: ${route.citizenId} passa por rua fechada`).toBe(true)
    for (let i = 1; i < route.path.length; i += 1) expect(adjacent(route.path[i - 1], route.path[i]), label).toBe(true)
    const home = byId.get(route.buildingId)
    const work = byId.get(route.workplaceId)
    expect(home && work, label).toBeTruthy()
    if (!home || !work) continue
    expect(adjacent(home, { x: route.homeRoadX, z: route.homeRoadZ }), label).toBe(true)
    expect(adjacent(work, { x: route.workplaceRoadX, z: route.workplaceRoadZ }), label).toBe(true)
  }
  return extras.length
}

function expectSameAsLegacy({ buildings, citizens }: City, label: string) {
  expect(findSpawnPoints(buildings), label).toEqual(legacyFindSpawnPoints(buildings))
  expect([...reachableRoadTiles(buildings)].sort(), label).toEqual([...legacyReachableRoadTiles(buildings)].sort())
  const vacant = findVacantConnectedHouses(buildings)
  expect(vacant, label).toEqual(legacyFindVacantConnectedHouses(buildings))
  internalRoutes += expectRoutesExtendLegacy(buildings, findWorkTripRoutes(buildings, citizens), legacyFindWorkTripRoutes(buildings, citizens), label)
  internalRoutes += expectRoutesExtendLegacy(buildings, findReturnTripRoutes(buildings, citizens), legacyFindReturnTripRoutes(buildings, citizens), label)
  const spawns = legacyFindSpawnPoints(buildings)
  for (const house of vacant.slice(0, 6)) {
    expect(isHouseReachable(house.x, house.z, buildings)).toBe(legacyIsHouseReachable(house.x, house.z, buildings))
    for (const spawn of spawns.slice(0, 3)) {
      expect(findRoadPath(spawn.intoX, spawn.intoZ, house.roadX, house.roadZ, buildings), label).toEqual(
        legacyFindRoadPath(spawn.intoX, spawn.intoZ, house.roadX, house.roadZ, buildings),
      )
    }
  }
}

afterEach(() => clearRoadNetworkCache())

describe("PERF — cache de rotas e malha viária (P5)", () => {
  it("PERF-05: resultados idênticos ao algoritmo sem cache em cidades fixas e aleatórias", () => {
    let routes = 0
    const cities: Array<[string, City]> = [
      ["familia", { buildings: familyTownBuildings({ occupied: false }), citizens: [] }],
      ["perf-S", { buildings: buildScenario("S").buildings, citizens: [] }],
    ]
    for (let seed = 1; seed <= 30; seed += 1) cities.push([`aleatoria-${seed}`, randomCity(seed)])
    for (const [label, city] of cities) {
      // Duas passagens: a segunda é servida pelo cache e deve ser igual.
      expectSameAsLegacy(city, `${label}/frio`)
      expectSameAsLegacy(city, `${label}/cache`)
      routes += legacyFindWorkTripRoutes(city.buildings, city.citizens).length
      routes += legacyFindReturnTripRoutes(city.buildings, city.citizens).length
    }
    // O corpus precisa exercitar rotas de verdade (inclusive internas).
    expect(routes).toBeGreaterThan(200)
    expect(internalRoutes).toBeGreaterThan(0)
  }, 60_000)

  it("PERF-06: construir, demolir, fechar e reabrir vias invalida o cache (sem rota obsoleta)", () => {
    // Estrada reta da borda (0,10) até (12,10); casa em (12,11).
    const line = Array.from({ length: 13 }, (_, x) => road(x, 10))
    const house: Building = { id: "h", type: "HOUSE", x: 12, z: 11, rotation: 0, level: 1 }
    const base = [...line, house]
    expect(findRoadPath(1, 10, 12, 10, base)?.length).toBe(12)
    expect(isHouseReachable(12, 11, base)).toBe(true)

    // Demolir um tile no meio corta a rota e a casa fica inalcançável.
    const demolished = base.filter((b) => !(b.x === 6 && b.z === 10))
    expect(findRoadPath(1, 10, 12, 10, demolished)).toBeNull()
    expect(isHouseReachable(12, 11, demolished)).toBe(false)

    // Fechar (closed e roadCondition) tem o mesmo efeito; reabrir restaura.
    const closed = base.map((b) => (b.x === 6 && b.z === 10 ? { ...b, closed: true } : b))
    expect(findRoadPath(1, 10, 12, 10, closed)).toBeNull()
    const closedByCondition = base.map((b) => (b.x === 6 && b.z === 10 ? { ...b, roadCondition: "CLOSED" as const } : b))
    expect(isHouseReachable(12, 11, closedByCondition)).toBe(false)
    expect(findRoadPath(1, 10, 12, 10, base)?.length).toBe(12)

    // Construir um desvio por z=9 gera um caminho NOVO, não o antigo.
    const detour = [...demolished, road(5, 9), road(6, 9), road(7, 9)]
    const path = findRoadPath(1, 10, 12, 10, detour)
    expect(path).toEqual(legacyFindRoadPath(1, 10, 12, 10, detour))
    expect(path?.some((c) => c.z === 9)).toBe(true)

    // Mutação no MESMO array (sem trocar a referência) também invalida.
    const mutable = base.slice()
    expect(isHouseReachable(12, 11, mutable)).toBe(true)
    mutable[6] = { ...mutable[6], closed: true }
    expect(isHouseReachable(12, 11, mutable)).toBe(false)
    expect(findRoadPath(1, 10, 12, 10, mutable)).toBeNull()
  })

  it("PERF-07: ocupação e cidadãos mudam sem invalidar a malha, e o resultado acompanha", () => {
    const city = randomCity(7)
    expectSameAsLegacy(city, "inicio")
    // Ocupa metade das vagas (não muda a malha): vagas e rotas acompanham.
    const vacant = new Set(findVacantConnectedHouses(city.buildings).map((h) => h.buildingId))
    let flip = false
    const occupied = city.buildings.map((b) => (vacant.has(b.id) && (flip = !flip) ? { ...b, occupied: true } : b))
    expectSameAsLegacy({ buildings: occupied, citizens: city.citizens }, "ocupacao")
    // Cidadãos trocam de estado (manhã/noite).
    const flipped = city.citizens.map((c) => ({ ...c, workState: c.workState === "TO_WORK" ? "TO_HOME" : "TO_WORK" }))
    expectSameAsLegacy({ buildings: occupied, citizens: flipped }, "estados")
    // Demolir o local de trabalho e a casa de alguém remove as rotas deles.
    const trip = findWorkTripRoutes(occupied, flipped)[0]
    expect(trip).toBeDefined()
    const withoutWork = occupied.filter((b) => b.id !== trip.workplaceId && b.id !== trip.buildingId)
    expectSameAsLegacy({ buildings: withoutWork, citizens: flipped }, "demolicao")
    expect(findWorkTripRoutes(withoutWork, flipped).some((t) => t.citizenId === trip.citizenId)).toBe(false)
  })

  it("PERF-08: alterar um caminho devolvido não contamina o cache", () => {
    const line = Array.from({ length: 8 }, (_, x) => road(x, 4))
    const first = findRoadPath(1, 4, 7, 4, line)
    expect(first).not.toBeNull()
    first?.reverse()
    first?.push({ x: 99, z: 99 })
    if (first) first[0].x = -1
    expect(findRoadPath(1, 4, 7, 4, line)).toEqual(legacyFindRoadPath(1, 4, 7, 4, line))
    const spawns = findSpawnPoints(line)
    spawns.push({ x: 1, z: 1, intoX: 1, intoZ: 1 })
    expect(findSpawnPoints(line)).toEqual(legacyFindSpawnPoints(line))
  })

  it("PERF-09: cenário L — rotas de trabalho idênticas e mais rápidas que sem cache", () => {
    const { buildings, residentialIds } = buildScenario("L")
    const works = buildings.filter((b) => WORK.includes(b.type) || b.type === "GROCERY_STORE" || b.type === "CLOTHING_STORE")
    const citizens = residentialIds.flatMap((homeId, index) => [
      citizen(`l_${index}_a`, homeId, { employed: true, workplaceBuildingId: works[index % works.length].id, workState: "TO_WORK" }),
      citizen(`l_${index}_b`, homeId, { employed: true, workplaceBuildingId: works[(index * 7) % works.length].id, workState: "TO_HOME" }),
    ])
    const t0 = performance.now()
    const legacyWork = legacyFindWorkTripRoutes(buildings, citizens)
    const legacyMs = performance.now() - t0
    findWorkTripRoutes(buildings, citizens)
    const t1 = performance.now()
    const cachedWork = findWorkTripRoutes(buildings, citizens)
    const cachedMs = performance.now() - t1
    expect(cachedWork).toEqual(legacyWork)
    expect(cachedWork.length).toBeGreaterThan(100)
    expect(findReturnTripRoutes(buildings, citizens)).toEqual(legacyFindReturnTripRoutes(buildings, citizens))
    expect(cachedMs).toBeLessThan(legacyMs)
  }, 60_000)
})
