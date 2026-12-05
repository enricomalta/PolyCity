// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render } from "@testing-library/react"
import type { Building } from "@/types/city"
import { getBuilding } from "@/lib/game/buildings"
import { getRoadShape } from "@/lib/game/roadAutoTile"
import { bridgeMasksAt, createRoadRenderIndex, roadMaskAt } from "@/lib/game/roadRender"
import { BuildingMesh } from "@/components/game/Building"
import { Road } from "@/components/game/Road"
import { Bridge } from "@/components/game/Bridge"

// Matriz: Desempenho (PERF-xx). Sprint 00.2 / P4 — os componentes da cena
// recebem props primitivas e são `memo`: uma resposta da API que não muda o
// prédio/via NÃO pode re-renderizá-lo; uma mudança legítima SIM.
//
// Contagem de renders: `getBuilding` e `getRoadShape` (dependências de
// catálogo, não o objeto sob teste) são observados por espiões que repassam
// a chamada à implementação real. Cada render do componente chama uma delas.
// Os elementos three.js (<group>, <mesh>...) viram tags desconhecidas no DOM
// simulado; os avisos do React sobre isso são silenciados neste arquivo.

vi.mock("@/lib/game/buildings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/game/buildings")>()
  return { ...actual, getBuilding: vi.fn(actual.getBuilding) }
})
vi.mock("@/lib/game/roadAutoTile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/game/roadAutoTile")>()
  return { ...actual, getRoadShape: vi.fn(actual.getRoadShape) }
})

const getBuildingSpy = vi.mocked(getBuilding)
const getRoadShapeSpy = vi.mocked(getRoadShape)

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  getBuildingSpy.mockClear()
  getRoadShapeSpy.mockClear()
})
afterEach(() => cleanup())

function Scene({ buildings, night, money }: { buildings: Building[]; night: boolean; money: number }) {
  const index = createRoadRenderIndex(buildings)
  return (
    <div data-money={money}>
      {buildings.map((b) => {
        if (b.type === "ROAD") return <Road key={b.id} x={b.x} z={b.z} mask={roadMaskAt(index, b.x, b.z)} />
        if (b.type === "BRIDGE") {
          const masks = bridgeMasksAt(index, b.x, b.z)
          return <Bridge key={b.id} x={b.x} z={b.z} mask={masks.mask} bridgeMask={masks.bridgeMask} roadMask={masks.roadMask} />
        }
        return <BuildingMesh key={b.id} type={b.type} x={b.x} z={b.z} rotation={b.rotation} isNight={night} nightIntensity={night ? 1 : 0} occupied={b.occupied} />
      })}
    </div>
  )
}

const city = (): Building[] => [
  { id: "r1", type: "ROAD", x: 0, z: 5, rotation: 0, level: 1 },
  { id: "r2", type: "ROAD", x: 1, z: 5, rotation: 0, level: 1 },
  { id: "b1", type: "BRIDGE", x: 2, z: 5, rotation: 0, level: 1 },
  { id: "b2", type: "BRIDGE", x: 3, z: 5, rotation: 0, level: 1 },
  { id: "r3", type: "ROAD", x: 4, z: 5, rotation: 0, level: 1 },
  { id: "h1", type: "HOUSE", x: 1, z: 6, rotation: 0, level: 1, occupied: false },
  { id: "s1", type: "SHOP", x: 4, z: 6, rotation: 1, level: 1 },
]

describe("PERF — memo da cena (P4)", () => {
  it("PERF-10: nova resposta da API só com economia diferente não re-renderiza nada", () => {
    const { rerender } = render(<Scene buildings={city()} night={false} money={100} />)
    expect(getRoadShapeSpy).toHaveBeenCalled()
    expect(getBuildingSpy).toHaveBeenCalled()
    getBuildingSpy.mockClear()
    getRoadShapeSpy.mockClear()
    // Mesmo conteúdo, objetos NOVOS (como JSON.parse da resposta da API).
    rerender(<Scene buildings={city()} night={false} money={250} />)
    expect(getBuildingSpy).not.toHaveBeenCalled()
    expect(getRoadShapeSpy).not.toHaveBeenCalled()
  })

  it("PERF-11: ocupar uma casa re-renderiza só aquela casa", () => {
    const { rerender } = render(<Scene buildings={city()} night={false} money={100} />)
    getBuildingSpy.mockClear()
    getRoadShapeSpy.mockClear()
    const next = city().map((b) => (b.id === "h1" ? { ...b, occupied: true } : b))
    rerender(<Scene buildings={next} night={false} money={100} />)
    expect(getRoadShapeSpy).not.toHaveBeenCalled()
    expect(getBuildingSpy.mock.calls.map(([type]) => type)).toEqual(["HOUSE"])
  })

  it("PERF-12: construir/demolir via re-renderiza só as vias cuja máscara mudou", () => {
    const { rerender } = render(<Scene buildings={city()} night={false} money={100} />)
    getRoadShapeSpy.mockClear()
    getBuildingSpy.mockClear()
    // Nova rua em (0,4): muda apenas a máscara de r1 (vizinho ao sul).
    rerender(<Scene buildings={[...city(), { id: "r4", type: "ROAD" as const, x: 0, z: 4, rotation: 0, level: 1 }]} night={false} money={100} />)
    // r1 (máscara nova) + r4 (nova). Ruas/pontes inalteradas não re-renderizam.
    expect(getRoadShapeSpy).toHaveBeenCalledTimes(2)
    getRoadShapeSpy.mockClear()
    // Demolir r3 muda a ponte b2 (perde a ligação a leste).
    rerender(<Scene buildings={[...city(), { id: "r4", type: "ROAD" as const, x: 0, z: 4, rotation: 0, level: 1 }].filter((b) => b.id !== "r3")} night={false} money={100} />)
    expect(getRoadShapeSpy).toHaveBeenCalledTimes(1)
  })

  it("PERF-13: anoitecer re-renderiza os prédios (mudança legítima), não as vias", () => {
    const { rerender } = render(<Scene buildings={city()} night={false} money={100} />)
    getRoadShapeSpy.mockClear()
    getBuildingSpy.mockClear()
    rerender(<Scene buildings={city()} night money={100} />)
    expect(getRoadShapeSpy).not.toHaveBeenCalled()
    expect(getBuildingSpy.mock.calls.map(([type]) => type).sort()).toEqual(["HOUSE", "SHOP"])
  })

  it("PERF-14: máscaras da ponte idênticas à lógica anterior (Set + buscas lineares)", () => {
    // Lógica antiga de components/game/Bridge.tsx (1f78189), reescrita aqui
    // como referência independente.
    const isAt = (buildings: Building[], type: string, x: number, z: number) => buildings.some((b) => b.type === type && b.x === x && b.z === z)
    const oldRoads = (buildings: Building[]) => {
      const set = new Set<string>()
      for (const b of buildings) if ((b.type === "ROAD" || b.type === "BRIDGE") && !b.closed && b.roadCondition !== "CLOSED") set.add(`${b.x}:${b.z}`)
      return set
    }
    const dirs: Array<[number, number, number]> = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]
    const variants: Building[][] = [
      city(),
      city().map((b) => (b.id === "r3" ? { ...b, closed: true } : b)),
      city().map((b) => (b.id === "b1" ? { ...b, roadCondition: "CLOSED" as const } : b)),
      [...city(), { id: "b3", type: "BRIDGE" as const, x: 3, z: 4, rotation: 0, level: 1 }],
    ]
    for (const buildings of variants) {
      const index = createRoadRenderIndex(buildings)
      const roads = oldRoads(buildings)
      for (const b of buildings.filter((item) => item.type === "BRIDGE" || item.type === "ROAD")) {
        const masks = bridgeMasksAt(index, b.x, b.z)
        let mask = 0
        let bridgeMask = 0
        let roadMask = 0
        for (const [dx, dz, bit] of dirs) {
          if (roads.has(`${b.x + dx}:${b.z + dz}`)) mask |= bit
          if (isAt(buildings, "BRIDGE", b.x + dx, b.z + dz)) bridgeMask |= bit
          if (isAt(buildings, "ROAD", b.x + dx, b.z + dz)) roadMask |= bit
        }
        expect(masks).toEqual({ mask, bridgeMask, roadMask })
        expect(roadMaskAt(index, b.x, b.z)).toBe(mask)
      }
    }
  })
})
