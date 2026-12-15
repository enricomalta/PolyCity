"use client"

import { useEffect, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import type { Building } from "@/types/city"
import {
  CAMERA_FOCUS_EVENT,
  CameraFocusAnimator,
  focusTargetAt,
  type CameraFocusDetail,
  type FocusTarget,
} from "@/lib/game/cameraFocus"

const PAN_KEYS = new Set([
  "w",
  "a",
  "s",
  "d",
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
])

function isTypingTarget(el: EventTarget | null): boolean {
  const node = el as HTMLElement | null
  if (!node) return false
  return (
    node.tagName === "INPUT" ||
    node.tagName === "TEXTAREA" ||
    node.isContentEditable === true
  )
}

/**
 * Keyboard-driven camera panning (WASD / arrow keys). This is intentionally
 * separate from mouse drag: the mouse rotates/orbits the camera, the keyboard
 * slides it across the city. Movement happens on the horizontal (XZ) plane
 * relative to where the camera is looking, and both the camera and the
 * OrbitControls target move together so the orbit pivot follows along.
 */
export function CameraController({ speed = 14, buildings = [] }: { speed?: number; buildings?: Building[] }) {
  const camera = useThree((s) => s.camera)
  // OrbitControls registers itself here via `makeDefault`.
  const controls = useThree((s) => s.controls) as
    | { target: THREE.Vector3; update: () => void }
    | null

  const keys = useRef<Set<string>>(new Set())

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTypingTarget(document.activeElement)) return
      const k = e.key.toLowerCase()
      if (PAN_KEYS.has(k)) {
        keys.current.add(k)
        // stop the page from scrolling on arrow keys
        if (k.startsWith("arrow")) e.preventDefault()
      }
    }
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.key.toLowerCase())
    }
    const blur = () => keys.current.clear()

    window.addEventListener("keydown", down)
    window.addEventListener("keyup", up)
    window.addEventListener("blur", blur)
    return () => {
      window.removeEventListener("keydown", down)
      window.removeEventListener("keyup", up)
      window.removeEventListener("blur", blur)
    }
  }, [])

  // DebugTools (02.1) "Focar câmera" / "Recentralizar" — somente visual.
  // Prompt 17: o foco enquadra a ENTIDADE do tile (centro, altura e distância
  // calculados em lib/game/cameraFocus.ts) com uma transição curta; a inércia
  // dos controles é descartada e a navegação normal volta ao final.
  const buildingsRef = useRef(buildings)
  useEffect(() => {
    buildingsRef.current = buildings
  }, [buildings])
  const animator = useRef<CameraFocusAnimator | null>(null)
  useEffect(() => {
    if (!controls?.target) return
    const instance = new CameraFocusAnimator(camera, controls)
    animator.current = instance
    const focus = (event: Event) => {
      const detail = (event as CustomEvent<CameraFocusDetail>).detail
      if (!detail) return
      if (detail.reset) {
        instance.reset(performance.now())
        return
      }
      if (Number.isInteger(detail.tileX) && Number.isInteger(detail.tileZ)) {
        instance.focus(focusTargetAt(buildingsRef.current, Number(detail.tileX), Number(detail.tileZ), detail.buildingId ?? null), performance.now())
        return
      }
      // Compatibilidade: só coordenadas de mundo (sem entidade conhecida).
      if (!Number.isFinite(detail.x) || !Number.isFinite(detail.z)) return
      const target: FocusTarget = { kind: "TILE", buildingId: null, tileX: -1, tileZ: -1, center: { x: Number(detail.x), y: 0, z: Number(detail.z) }, size: { w: 1, h: 0.1, d: 1 } }
      instance.focus(target, performance.now())
    }
    window.addEventListener(CAMERA_FOCUS_EVENT, focus)
    return () => {
      window.removeEventListener(CAMERA_FOCUS_EVENT, focus)
      instance.cancel()
      if (animator.current === instance) animator.current = null
    }
  }, [camera, controls])

  const forward = useRef(new THREE.Vector3())
  const right = useRef(new THREE.Vector3())
  const move = useRef(new THREE.Vector3())
  const up = useRef(new THREE.Vector3(0, 1, 0))

  useFrame((_, delta) => {
    const pressed = keys.current
    if (pressed.size > 0) animator.current?.cancel()
    else if (animator.current?.active) animator.current.update(performance.now())
    if (pressed.size === 0) return

    // Horizontal forward direction (where the camera looks, flattened to XZ).
    camera.getWorldDirection(forward.current)
    forward.current.y = 0
    if (forward.current.lengthSq() === 0) return
    forward.current.normalize()

    // Right vector, perpendicular to forward on the ground plane.
    right.current.crossVectors(forward.current, up.current).normalize()

    move.current.set(0, 0, 0)
    if (pressed.has("w") || pressed.has("arrowup")) move.current.add(forward.current)
    if (pressed.has("s") || pressed.has("arrowdown")) move.current.sub(forward.current)
    if (pressed.has("d") || pressed.has("arrowright")) move.current.add(right.current)
    if (pressed.has("a") || pressed.has("arrowleft")) move.current.sub(right.current)

    if (move.current.lengthSq() === 0) return
    move.current.normalize().multiplyScalar(speed * Math.min(delta, 0.05))

    camera.position.add(move.current)
    if (controls?.target) {
      controls.target.add(move.current)
      controls.update()
    }
  })

  return null
}
