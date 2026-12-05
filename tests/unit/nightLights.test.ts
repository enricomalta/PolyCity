import { describe, expect, it } from "vitest"
import { AmbientLight, DirectionalLight, HemisphereLight, type Light, PointLight } from "three"
import { WebGLLights } from "three/src/renderers/webgl/WebGLLights.js"
import type { WebGLExtensions } from "three/src/renderers/webgl/WebGLExtensions.js"
import type { Building } from "@/types/city"
import { tileToWorld } from "@/lib/game/constants"
import {
  HOUSE_LIGHT_POOL_SIZE,
  houseLightAnchors,
  isLitResidence,
  LIT_RESIDENTIAL_TYPES,
  materialSignature,
  selectNearestAnchors,
  windowGlow,
} from "@/lib/game/nightLights"

// Matriz: Desempenho (PERF-xx). Sprint 00.2 / P1 — iluminação noturna sem
// recompilar shaders.

const house = (id: string, x: number, z: number, extra: Partial<Building> = {}): Building => ({ id, type: "HOUSE", x, z, rotation: 0, level: 1, occupied: true, ...extra })

// Mesmo conjunto de luzes fixas da cena (LiveDayNightController).
function sceneLights(): Light[] {
  const directional = new DirectionalLight("#ffffff", 0.35)
  directional.castShadow = true
  return [new AmbientLight("#ffffff", 0.28), new HemisphereLight("#445b92", "#111827", 0.16), directional]
}

// O estado de luzes do renderizador real do three.js (sem GPU). Quando
// `state.version` muda, TODO material iluminado precisa de um programa novo
// (WebGLRenderer: needsLights && lightsStateVersion !== lights.state.version).
function lightsVersion(webglLights: WebGLLights, lights: Light[]) {
  webglLights.setup(lights)
  return webglLights.state.version
}

const extensions: Pick<WebGLExtensions, "has"> = { has: () => false }

describe("PERF — iluminação noturna (P1)", () => {
  it("PERF-15: âncoras só de residências ocupadas, no mesmo ponto da antiga luz por casa", () => {
    const buildings: Building[] = [
      house("a", 3, 4),
      house("b", 5, 6, { rotation: 1 }),
      house("c", 7, 8, { occupied: false }),
      { id: "s", type: "SHOP", x: 1, z: 1, rotation: 0, level: 1, occupied: true },
      { id: "ap", type: "HIGH_INCOME_APARTMENT", x: 9, z: 9, rotation: 2, level: 1, occupied: true },
    ]
    const anchors = houseLightAnchors(buildings)
    expect(anchors.map((a) => a.id)).toEqual(["a", "b", "ap"])
    // rotation 0: (0, 0.7, 0.25) local → +z; rotation 1 (90°): +x; rotation 2: -z.
    expect(anchors[0]).toMatchObject({ x: tileToWorld(3), y: 0.7, z: tileToWorld(4) + 0.25 })
    expect(anchors[1].x).toBeCloseTo(tileToWorld(5) + 0.25)
    expect(anchors[1].z).toBeCloseTo(tileToWorld(6))
    expect(anchors[2].z).toBeCloseTo(tileToWorld(9) - 0.25)
    expect([...LIT_RESIDENTIAL_TYPES].every((type) => isLitResidence({ type, occupied: true }))).toBe(true)
    expect(isLitResidence({ type: "HOUSE", occupied: false })).toBe(false)
  })

  it("PERF-16: pool escolhe as N casas mais próximas do foco, de forma estável", () => {
    const anchors = houseLightAnchors(Array.from({ length: 30 }, (_, i) => house(`h${String(i).padStart(2, "0")}`, i, 0)))
    const chosen = selectNearestAnchors(anchors, tileToWorld(10), tileToWorld(0), HOUSE_LIGHT_POOL_SIZE)
    expect(chosen).toHaveLength(HOUSE_LIGHT_POOL_SIZE)
    expect(chosen[0].id).toBe("h10")
    expect(new Set(chosen.map((a) => a.id))).toEqual(new Set(["h06", "h07", "h08", "h09", "h10", "h11", "h12", "h13"]))
    expect(selectNearestAnchors(anchors, tileToWorld(10), tileToWorld(0), HOUSE_LIGHT_POOL_SIZE)).toEqual(chosen)
    expect(selectNearestAnchors(anchors.slice(0, 3), 0, 0, HOUSE_LIGHT_POOL_SIZE)).toHaveLength(3)
    expect(selectNearestAnchors([], 0, 0, HOUSE_LIGHT_POOL_SIZE)).toEqual([])
  })

  it("PERF-17: janelas acesas só em residência ocupada à noite", () => {
    expect(windowGlow("HOUSE", true, true, 1)).toBe(1)
    expect(windowGlow("HOUSE", true, false, 0)).toBe(0)
    expect(windowGlow("HOUSE", false, true, 1)).toBe(0)
    expect(windowGlow("SHOP", true, true, 1)).toBe(0)
    expect(materialSignature([house("a", 1, 1), house("b", 2, 2), { id: "s", type: "SHOP", x: 0, z: 0, rotation: 0, level: 1 }])).toBe("HOUSE,SHOP")
  })

  it("PERF-18: ocupar casas à noite NÃO muda o estado de luzes (sem recompilação)", () => {
    const webglLights = new WebGLLights(extensions as WebGLExtensions)
    const base = sceneLights()
    const pool = Array.from({ length: HOUSE_LIGHT_POOL_SIZE }, () => new PointLight("#ffc46b", 0, 2.2, 2))
    const dayVersion = lightsVersion(webglLights, base)
    const nightVersion = lightsVersion(webglLights, [...base, ...pool])
    expect(nightVersion).not.toBe(dayVersion) // anoitecer: 1 troca (pré-compilada)
    // 40 casas ocupadas, uma a uma, durante a noite: o pool só é reposicionado.
    const occupied: Building[] = []
    for (let i = 0; i < 40; i += 1) {
      occupied.push(house(`n${i}`, i % 32, Math.floor(i / 32)))
      const chosen = selectNearestAnchors(houseLightAnchors(occupied), 0, 0, HOUSE_LIGHT_POOL_SIZE)
      pool.forEach((light, index) => {
        const anchor = chosen[index]
        if (anchor) {
          light.position.set(anchor.x, anchor.y, anchor.z)
          light.intensity = 0.7
        } else light.intensity = 0
      })
      expect(lightsVersion(webglLights, [...base, ...pool])).toBe(nightVersion)
    }
  })

  it("PERF-19: referência — a regra antiga (uma luz por casa) mudava o estado a cada ocupação", () => {
    const webglLights = new WebGLLights(extensions as WebGLExtensions)
    const base = sceneLights()
    const perHouse: Light[] = []
    const versions = new Set<number>([lightsVersion(webglLights, base)])
    for (let i = 0; i < 10; i += 1) {
      perHouse.push(new PointLight("#ffc46b", 0.7, 2.2, 2))
      versions.add(lightsVersion(webglLights, [...base, ...perHouse]))
    }
    // 11 estados distintos = 11 conjuntos de programas compilados.
    expect(versions.size).toBe(11)
  })
})
