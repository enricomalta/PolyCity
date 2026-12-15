// @vitest-environment jsdom
import { createRequire } from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import * as THREE from "three"
import {
  CameraFocusAnimator,
  FOCUS_MAX_DISTANCE,
  FOCUS_TRANSITION_MS,
  computeFocusPose,
  focusDistance,
  focusTargetAt,
} from "@/lib/game/cameraFocus"
import { getBuilding } from "@/lib/game/buildings"
import { CAMERA, tileToWorld } from "@/lib/game/constants"
import { building, roadLine } from "../../fixtures/cities"

// Sprint 02.1 (prompt 17) — foco/enquadramento da câmera com a câmera
// PerspectiveCamera e o OrbitControls REAIS (three-stdlib, o mesmo que o drei
// usa no jogo), incluindo a inércia do amortecimento (enableDamping = true,
// padrão do <OrbitControls> do drei). Só o WebGL não participa: o enquadramento
// é verificado projetando a caixa da entidade com a câmera real.

/** Parte usada do OrbitControls do three-stdlib (o pacote não é dependência direta). */
interface OrbitControlsType {
  target: THREE.Vector3
  enableDamping: boolean
  minDistance: number
  maxDistance: number
  minPolarAngle: number
  maxPolarAngle: number
  update(): boolean
  getDistance(): number
  getAzimuthalAngle(): number
  addEventListener(type: "start", listener: () => void): void
  removeEventListener(type: "start", listener: () => void): void
}
let OrbitControls: new (camera: THREE.PerspectiveCamera, domElement: HTMLElement) => OrbitControlsType

beforeAll(async () => {
  // three-stdlib é dependência do drei (pnpm não o expõe na raiz).
  const fromDrei = createRequire(createRequire(import.meta.url).resolve("@react-three/drei"))
  const esm = path.join(path.dirname(fromDrei.resolve("three-stdlib")), "index.js")
  ;({ OrbitControls } = (await import(pathToFileURL(esm).href)) as { OrbitControls: typeof OrbitControls })
})

function setup() {
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, 0.1, 500)
  camera.position.set(...CAMERA.initialPosition)
  const el = document.createElement("div")
  Object.assign(el, { setPointerCapture: () => {}, releasePointerCapture: () => {} })
  // jsdom não faz layout: tamanho do canvas para converter pixels em ângulo.
  Object.defineProperty(el, "clientWidth", { value: 1280 })
  Object.defineProperty(el, "clientHeight", { value: 720 })
  document.body.appendChild(el)
  const controls = new OrbitControls(camera, el)
  Object.assign(controls, {
    enableDamping: true,
    minDistance: CAMERA.minDistance,
    maxDistance: CAMERA.maxDistance,
    minPolarAngle: CAMERA.minPolarAngle,
    maxPolarAngle: CAMERA.maxPolarAngle,
  })
  controls.update()
  return { camera, controls, el }
}

function pointer(type: string, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 })
  Object.defineProperty(event, "pointerId", { value: 1 })
  Object.defineProperty(event, "pointerType", { value: "mouse" })
  return event
}

/** Arrasto real (pointerdown → pointermove → pointerup) = rotação com inércia. */
function drag(el: HTMLElement, dx: number, dy = 0) {
  el.dispatchEvent(pointer("pointerdown", 100, 100))
  el.ownerDocument.dispatchEvent(pointer("pointermove", 100 + dx, 100 + dy))
  el.ownerDocument.dispatchEvent(pointer("pointerup", 100 + dx, 100 + dy))
}

function settle(controls: OrbitControlsType, frames = 120) {
  for (let i = 0; i < frames; i++) controls.update()
}

function runTransition(animator: CameraFocusAnimator, start: number) {
  for (let t = start; t <= start + FOCUS_TRANSITION_MS + 16; t += 16) animator.update(t)
  animator.update(start + FOCUS_TRANSITION_MS + 100)
}

/** A caixa da entidade aparece inteira e ocupa uma fração razoável da tela? */
function screenFraction(camera: THREE.PerspectiveCamera, center: THREE.Vector3, size: { w: number; h: number; d: number }) {
  camera.updateMatrixWorld()
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.Vector3(center.x + (sx * size.w) / 2, center.y + (sy * size.h) / 2, center.z + (sz * size.d) / 2).project(camera)
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  const inside = minX > -1 && maxX < 1 && minY > -1 && maxY < 1
  return { inside, fraction: Math.max((maxX - minX) / 2, (maxY - minY) / 2), centerNdc: new THREE.Vector3(center.x, center.y, center.z).project(camera) }
}

const city = [
  building("HOUSE", 3, 4),
  building("POWER_PLANT", 26, 25), // edifício alto/grande em outra região
  building("HIGH_INCOME_APARTMENT", 28, 3),
  ...roadLine([10, 20], [14, 20]),
  building("ELECTRIC_GRID", 12, 20),
]

describe("UI-C — foco e enquadramento (câmera e OrbitControls reais)", () => {
  it("UI-C-01: casa — alvo no centro da casa (com altura), câmera perto e casa centralizada", () => {
    const { camera, controls } = setup()
    const target = focusTargetAt(city, 3, 4)
    expect(target).toMatchObject({ kind: "BUILDING", buildingId: "fx_house_3_4" })
    expect(target.center).toEqual({ x: tileToWorld(3), y: getBuilding("HOUSE").height / 2, z: tileToWorld(4) })
    const animator = new CameraFocusAnimator(camera, controls)
    animator.focus(target, 0)
    runTransition(animator, 0)
    expect(controls.target.distanceTo(new THREE.Vector3(target.center.x, target.center.y, target.center.z))).toBeLessThan(1e-6)
    // Vista inicial ≈ 39 de distância (casa minúscula); o foco aproxima até
    // perto do zoom máximo permitido.
    expect(controls.getDistance()).toBeGreaterThanOrEqual(CAMERA.minDistance)
    expect(controls.getDistance()).toBeLessThan(12)
    const view = screenFraction(camera, controls.target.clone(), target.size)
    expect(view.inside).toBe(true)
    expect(Math.abs(view.centerNdc.x)).toBeLessThan(1e-6)
    expect(Math.abs(view.centerNdc.y)).toBeLessThan(1e-6)
  })

  it("UI-C-02: prédio grande/alto — distância maior que a da casa e o prédio inteiro enquadrado", () => {
    const { camera, controls } = setup()
    const house = focusDistance(focusTargetAt(city, 3, 4))
    const tower = focusTargetAt(city, 28, 3)
    expect(focusDistance(tower)).toBeGreaterThanOrEqual(house)
    const animator = new CameraFocusAnimator(camera, controls)
    animator.focus(tower, 0)
    runTransition(animator, 0)
    const view = screenFraction(camera, new THREE.Vector3(tower.center.x, tower.center.y, tower.center.z), tower.size)
    expect(view.inside).toBe(true)
    expect(view.fraction).toBeGreaterThan(0.05)
    expect(controls.getDistance()).toBeLessThanOrEqual(FOCUS_MAX_DISTANCE + 1e-6)
  })

  it("UI-C-03: estrada — a via tem prioridade sobre a rede elétrica do mesmo tile e o alvo fica no chão", () => {
    const target = focusTargetAt(city, 12, 20)
    expect(target).toMatchObject({ kind: "ROAD", buildingId: "fx_road_12_20" })
    expect(target.center.y).toBe(0)
    const { camera, controls } = setup()
    const animator = new CameraFocusAnimator(camera, controls)
    animator.focus(target, 0)
    runTransition(animator, 0)
    expect(controls.target.x).toBeCloseTo(tileToWorld(12), 6)
    expect(controls.target.z).toBeCloseTo(tileToWorld(20), 6)
    expect(screenFraction(camera, controls.target.clone(), target.size).inside).toBe(true)
  })

  it("UI-C-04: entidades em regiões diferentes (cantos do mapa) — cada foco centraliza a sua entidade", () => {
    const { camera, controls } = setup()
    const animator = new CameraFocusAnimator(camera, controls)
    let now = 0
    for (const [x, z] of [[3, 4], [26, 25], [28, 3], [10, 20], [0, 31]] as const) {
      const target = focusTargetAt(city, x, z)
      animator.focus(target, now)
      runTransition(animator, now)
      now += 1000
      const view = screenFraction(camera, new THREE.Vector3(target.center.x, target.center.y, target.center.z), target.size)
      expect(view.inside).toBe(true)
      expect(Math.hypot(view.centerNdc.x, view.centerNdc.y)).toBeLessThan(1e-6)
      expect(controls.getDistance()).toBeGreaterThanOrEqual(CAMERA.minDistance - 1e-6)
      expect(controls.getDistance()).toBeLessThanOrEqual(CAMERA.maxDistance + 1e-6)
    }
  })

  it("UI-C-05: a inércia de um arrasto anterior NÃO desloca a câmera depois do foco", () => {
    const { camera, controls, el } = setup()
    drag(el, 300, 40)
    controls.update() // um quadro: ainda há inércia residual (amortecimento)
    const target = focusTargetAt(city, 26, 25)
    const animator = new CameraFocusAnimator(camera, controls)
    const pose = animator.focus(target, 0)
    runTransition(animator, 0)
    settle(controls) // 2 s de quadros com amortecimento ligado
    expect(controls.target.distanceTo(new THREE.Vector3(pose.target.x, pose.target.y, pose.target.z))).toBeLessThan(1e-6)
    expect(camera.position.distanceTo(new THREE.Vector3(pose.position.x, pose.position.y, pose.position.z))).toBeLessThan(1e-3)
    expect(controls.enableDamping).toBe(true) // amortecimento restaurado
  })

  it("UI-C-06: navegação normal após o foco (arrastar gira em torno da entidade; rolar aproxima)", () => {
    const { camera, controls, el } = setup()
    const target = focusTargetAt(city, 3, 4)
    const animator = new CameraFocusAnimator(camera, controls)
    animator.focus(target, 0)
    runTransition(animator, 0)
    const azimuth = controls.getAzimuthalAngle()
    drag(el, 200)
    settle(controls)
    expect(controls.getAzimuthalAngle()).not.toBeCloseTo(azimuth, 2)
    expect(controls.target.distanceTo(new THREE.Vector3(target.center.x, target.center.y, target.center.z))).toBeLessThan(1e-6)
    expect(animator.active).toBe(false)
  })

  it("UI-C-07: interação do usuário durante a transição cancela o foco (não briga com o jogador)", () => {
    const { camera, controls, el } = setup()
    const animator = new CameraFocusAnimator(camera, controls)
    animator.focus(focusTargetAt(city, 26, 25), 0)
    animator.update(100)
    expect(animator.active).toBe(true)
    el.dispatchEvent(pointer("pointerdown", 10, 10)) // OrbitControls emite "start"
    el.ownerDocument.dispatchEvent(pointer("pointerup", 10, 10))
    expect(animator.active).toBe(false)
    expect(controls.enableDamping).toBe(true)
  })

  it("UI-C-08: recentralizar volta à pose inicial (posição, alvo e distância)", () => {
    const { camera, controls } = setup()
    const animator = new CameraFocusAnimator(camera, controls)
    animator.focus(focusTargetAt(city, 26, 25), 0)
    runTransition(animator, 0)
    animator.reset(1000)
    runTransition(animator, 1000)
    expect(camera.position.distanceTo(new THREE.Vector3(...CAMERA.initialPosition))).toBeLessThan(1e-6)
    expect(controls.target.length()).toBeLessThan(1e-6)
  })

  it("UI-C-09: ângulo polar fora dos limites é corrigido; direção (azimute) atual preservada", () => {
    const pose = computeFocusPose({ x: 0, y: 50, z: 0.001 }, { x: 0, y: 0, z: 0 }, focusTargetAt(city, 3, 4))
    const dx = pose.position.x - pose.target.x, dy = pose.position.y - pose.target.y, dz = pose.position.z - pose.target.z
    const phi = Math.acos(dy / Math.hypot(dx, dy, dz))
    expect(phi).toBeCloseTo(CAMERA.minPolarAngle, 6)
    expect(Math.atan2(dx, dz)).toBeCloseTo(0, 6)
  })
})
