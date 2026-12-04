import { describe, expect, it } from "vitest"
import {
  ROAD_E,
  ROAD_N,
  ROAD_S,
  ROAD_W,
  areRoadsConnected,
  createRoadSet,
  getRoadAutoTile,
  getRoadShape,
} from "@/lib/game/roadAutoTile"
import { findRoadPath, findSpawnPoints, reachableRoadTiles } from "@/lib/game/traffic"
import { DISCONNECTED_ROAD, EDGE_ROAD, building, road, roadLine } from "../fixtures/cities"

// Matriz: Vias e pontes (VIA-xx). Lógica pura de conectividade.

describe("roadAutoTile", () => {
  it("VIA-01: formas por máscara (isolada, ponta, reta, curva, T, cruz)", () => {
    expect(getRoadShape(0)).toBe("ISOLATED")
    expect(getRoadShape(ROAD_N)).toBe("END")
    expect(getRoadShape(ROAD_N | ROAD_S)).toBe("STRAIGHT")
    expect(getRoadShape(ROAD_E | ROAD_W)).toBe("STRAIGHT")
    expect(getRoadShape(ROAD_N | ROAD_E)).toBe("CURVE")
    expect(getRoadShape(ROAD_N | ROAD_E | ROAD_S)).toBe("T")
    expect(getRoadShape(ROAD_N | ROAD_E | ROAD_S | ROAD_W)).toBe("CROSS")
  })

  it("VIA-02: createRoadSet inclui estradas e pontes abertas, exclui fechadas", () => {
    const set = createRoadSet([
      road(1, 1),
      building("BRIDGE", 2, 1),
      road(3, 1, { closed: true }),
      road(4, 1, { roadCondition: "CLOSED" }),
      building("HOUSE", 5, 1),
    ])
    expect([...set].sort()).toEqual(["1:1", "2:1"])
  })

  it("VIA-03: getRoadAutoTile calcula máscara a partir dos vizinhos", () => {
    const roads = createRoadSet(roadLine([0, 5], [2, 5]))
    expect(getRoadAutoTile(0, 5, roads)).toMatchObject({ mask: ROAD_E, shape: "END" })
    expect(getRoadAutoTile(1, 5, roads)).toMatchObject({ mask: ROAD_E | ROAD_W, shape: "STRAIGHT" })
  })

  it("VIA-04: areRoadsConnected só conecta vizinhos ortogonais existentes", () => {
    const roads = createRoadSet([road(1, 1), road(2, 1), road(2, 2)])
    expect(areRoadsConnected(1, 1, 2, 1, roads)).toBe(true)
    expect(areRoadsConnected(1, 1, 2, 2, roads)).toBe(false) // diagonal
    expect(areRoadsConnected(1, 1, 1, 2, roads)).toBe(false) // destino sem estrada
  })
})

describe("traffic — entrada pela borda e BFS", () => {
  it("VIA-05: ponta de estrada na borda vira ponto de entrada", () => {
    expect(findSpawnPoints(EDGE_ROAD())).toEqual([{ x: 0, z: 10, intoX: 1, intoZ: 10 }])
  })

  it("VIA-06: estrada que não toca a borda não gera entrada nem tiles alcançáveis", () => {
    expect(findSpawnPoints(DISCONNECTED_ROAD())).toEqual([])
    expect(reachableRoadTiles(DISCONNECTED_ROAD()).size).toBe(0)
  })

  it("VIA-07: [atual] ponte não é ponto de entrada, mesmo na borda", () => {
    expect(findSpawnPoints([building("BRIDGE", 0, 3), road(1, 3)])).toEqual([])
  })

  it("VIA-08: BFS alcança toda a malha conectada e ignora segmentos isolados", () => {
    const reachable = reachableRoadTiles([...EDGE_ROAD(), ...DISCONNECTED_ROAD()])
    // A partir do tile de entrada (1,10) até (10,10); o próprio tile de borda
    // (0,10) também é alcançado pelo BFS de volta.
    for (let x = 0; x <= 10; x++) expect(reachable.has(`${x}:10`)).toBe(true)
    expect(reachable.has("20:20")).toBe(false)
  })

  it("VIA-09: trecho fechado interrompe a alcançabilidade", () => {
    const roads = EDGE_ROAD().map((item) => (item.x === 4 ? { ...item, closed: true } : item))
    const reachable = reachableRoadTiles(roads)
    expect(reachable.has("3:10")).toBe(true)
    expect(reachable.has("5:10")).toBe(false)
  })

  it("VIA-10: findRoadPath devolve o menor caminho válido entre tiles de estrada", () => {
    const path = findRoadPath(0, 10, 10, 10, EDGE_ROAD())
    expect(path).not.toBeNull()
    expect(path).toHaveLength(11)
    expect(path?.[0]).toEqual({ x: 0, z: 10 })
    expect(path?.at(-1)).toEqual({ x: 10, z: 10 })
    for (let i = 1; i < (path?.length ?? 0); i++) {
      const a = path![i - 1]
      const b = path![i]
      expect(Math.abs(a.x - b.x) + Math.abs(a.z - b.z)).toBe(1)
    }
  })

  it("VIA-11: findRoadPath devolve null para caminho inexistente ou tile sem estrada", () => {
    const roads = [...EDGE_ROAD(), ...DISCONNECTED_ROAD()]
    expect(findRoadPath(0, 10, 20, 20, roads)).toBeNull()
    expect(findRoadPath(0, 10, 15, 15, roads)).toBeNull()
  })

  it("VIA-12: origem igual ao destino devolve caminho unitário", () => {
    expect(findRoadPath(3, 10, 3, 10, EDGE_ROAD())).toEqual([{ x: 3, z: 10 }])
  })
})
