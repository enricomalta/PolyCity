import type { Building } from "@/types/city"
import { getBuilding } from "./buildings"
import { CAMERA, TILE_SIZE, tileToWorld } from "./constants"

// ---------------------------------------------------------------------------
// Foco e enquadramento da câmera (Sprint 02.1, prompt 17).
//
// Antes, "Focar câmera" apenas deslocava câmera e alvo no plano XZ: a
// distância (zoom) continuava a que estivesse — longe demais (entidade
// minúscula) ou perto demais (prédio alto cortado) —, o alvo ficava no chão
// (prédios altos apareciam deslocados para cima) e a inércia dos controles
// (amortecimento do OrbitControls) continuava movendo o alvo depois do salto.
//
// Agora: o alvo é o CENTRO da entidade (inclusive a altura), a distância é
// calculada para enquadrar a entidade (esfera envolvente × margem de
// contexto, nos limites da câmera), a direção atual de visão é preservada
// (dentro dos ângulos permitidos) e há uma transição curta. A inércia é
// descartada antes da transição e o amortecimento volta ao final, então a
// navegação normal continua igual depois do foco.
// ---------------------------------------------------------------------------

export type FocusKind = "BUILDING" | "ROAD" | "TILE"

export interface FocusTarget {
  kind: FocusKind
  /** Construção focada (null = tile vazio). */
  buildingId: string | null
  tileX: number
  tileZ: number
  /** Centro da entidade no mundo. */
  center: { x: number; y: number; z: number }
  /** Caixa envolvente (largura × altura × profundidade) em unidades de mundo. */
  size: { w: number; h: number; d: number }
}

export interface Vec3Like {
  x: number
  y: number
  z: number
}

export interface CameraLimits {
  fov: number
  minDistance: number
  maxDistance: number
  minPolarAngle: number
  maxPolarAngle: number
}

export const DEFAULT_CAMERA_LIMITS: CameraLimits = {
  fov: CAMERA.fov,
  minDistance: CAMERA.minDistance,
  maxDistance: CAMERA.maxDistance,
  minPolarAngle: CAMERA.minPolarAngle,
  maxPolarAngle: CAMERA.maxPolarAngle,
}

/** Quanto do entorno aparece além da entidade (× distância de enquadramento). */
export const FOCUS_CONTEXT_MARGIN = 3.5
/** Distância máxima de um foco (mesmo para entidades grandes). */
export const FOCUS_MAX_DISTANCE = 30
export const FOCUS_TRANSITION_MS = 450

/** Evento de janela usado pelo DebugTools para pedir um foco. */
export const CAMERA_FOCUS_EVENT = "polycity:camera-focus"

export interface CameraFocusDetail {
  /** Tile da entidade (preferencial). */
  tileX?: number
  tileZ?: number
  buildingId?: string | null
  /** Coordenadas de mundo (compatibilidade). */
  x?: number
  z?: number
  /** Volta à vista inicial (centro do mapa). */
  reset?: boolean
}

const OVERLAY_TYPES = new Set(["ELECTRIC_GRID", "SEWER_NETWORK"])
const ROAD_HEIGHT = 0.1

/**
 * Entidade a focar no tile. Uma estrada pode dividir o tile com redes
 * (energia/esgoto): o prédio "de verdade" tem prioridade, depois a via, depois
 * as redes; sem construção, o próprio tile.
 */
export function focusTargetAt(buildings: Building[], tileX: number, tileZ: number, preferredId?: string | null): FocusTarget {
  const here = buildings.filter((b) => b.x === tileX && b.z === tileZ)
  const preferred = preferredId ? here.find((b) => b.id === preferredId) : undefined
  const rank = (b: Building) => (b.type === "ROAD" || b.type === "BRIDGE" ? 1 : OVERLAY_TYPES.has(b.type) ? 2 : 0)
  const building = preferred ?? [...here].sort((a, b) => rank(a) - rank(b))[0]
  if (!building) {
    return { kind: "TILE", buildingId: null, tileX, tileZ, center: { x: tileToWorld(tileX), y: 0, z: tileToWorld(tileZ) }, size: { w: TILE_SIZE, h: ROAD_HEIGHT, d: TILE_SIZE } }
  }
  const def = getBuilding(building.type)
  const isRoad = building.type === "ROAD" || building.type === "BRIDGE"
  const w = (def.size?.w ?? 1) * TILE_SIZE
  const d = (def.size?.d ?? 1) * TILE_SIZE
  const h = isRoad || OVERLAY_TYPES.has(building.type) ? ROAD_HEIGHT : Math.max(ROAD_HEIGHT, def.height)
  // Construções maiores que 1×1 se estendem a partir do tile de origem.
  const cx = tileToWorld(building.x) + (w - TILE_SIZE) / 2
  const cz = tileToWorld(building.z) + (d - TILE_SIZE) / 2
  return {
    kind: isRoad ? "ROAD" : "BUILDING",
    buildingId: building.id,
    tileX,
    tileZ,
    center: { x: cx, y: isRoad ? 0 : h / 2, z: cz },
    size: { w, h, d },
  }
}

/** Distância que enquadra a entidade (com entorno), nos limites da câmera. */
export function focusDistance(target: FocusTarget, limits: CameraLimits = DEFAULT_CAMERA_LIMITS): number {
  const radius = 0.5 * Math.hypot(target.size.w, target.size.h, target.size.d)
  const halfFov = ((limits.fov / 2) * Math.PI) / 180
  const fit = radius / Math.sin(halfFov)
  const max = Math.min(limits.maxDistance, FOCUS_MAX_DISTANCE)
  return Math.min(max, Math.max(limits.minDistance, fit * FOCUS_CONTEXT_MARGIN))
}

/**
 * Pose final: alvo no centro da entidade; câmera na distância de
 * enquadramento, mantendo o azimute atual e o ângulo polar dentro dos limites.
 */
export function computeFocusPose(
  camera: Vec3Like,
  currentTarget: Vec3Like,
  target: FocusTarget,
  limits: CameraLimits = DEFAULT_CAMERA_LIMITS,
): { position: Vec3Like; target: Vec3Like; distance: number } {
  let dx = camera.x - currentTarget.x
  let dy = camera.y - currentTarget.y
  let dz = camera.z - currentTarget.z
  if (Math.hypot(dx, dy, dz) < 1e-6) {
    ;[dx, dy, dz] = CAMERA.initialPosition
  }
  const radius = Math.hypot(dx, dy, dz)
  const theta = Math.atan2(dx, dz)
  const phi = Math.min(limits.maxPolarAngle, Math.max(limits.minPolarAngle, Math.acos(Math.min(1, Math.max(-1, dy / radius)))))
  const distance = focusDistance(target, limits)
  const position = {
    x: target.center.x + distance * Math.sin(phi) * Math.sin(theta),
    y: target.center.y + distance * Math.cos(phi),
    z: target.center.z + distance * Math.sin(phi) * Math.cos(theta),
  }
  return { position, target: { ...target.center }, distance }
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

interface MutableVec3 extends Vec3Like {
  set(x: number, y: number, z: number): unknown
}

/** O que a transição precisa dos controles (OrbitControls de three-stdlib). */
export interface FocusControls {
  target: MutableVec3
  enableDamping?: boolean
  update(): unknown
  addEventListener?(type: "start", listener: () => void): void
  removeEventListener?(type: "start", listener: () => void): void
}

/**
 * Transição de foco. Usada pelo CameraController a cada quadro; testada com a
 * câmera e os controles reais do three.js.
 */
export class CameraFocusAnimator {
  private from: { position: Vec3Like; target: Vec3Like } | null = null
  private to: { position: Vec3Like; target: Vec3Like } | null = null
  private startedAt = 0
  private dampingBefore: boolean | undefined
  private readonly cancelOnUser = () => this.finish(false)

  constructor(
    private readonly camera: { position: MutableVec3 },
    private readonly controls: FocusControls,
    private readonly durationMs: number = FOCUS_TRANSITION_MS,
  ) {}

  get active() {
    return this.to !== null
  }

  focus(target: FocusTarget, now: number, limits: CameraLimits = DEFAULT_CAMERA_LIMITS) {
    this.prepare()
    const pose = computeFocusPose(this.camera.position, this.controls.target, target, limits)
    this.start({ position: pose.position, target: pose.target }, now)
    return pose
  }

  /** Volta à vista inicial (centro do mapa, distância e ângulo iniciais). */
  reset(now: number) {
    this.prepare()
    const [x, y, z] = CAMERA.initialPosition
    this.start({ position: { x, y, z }, target: { x: 0, y: 0, z: 0 } }, now)
  }

  private prepare() {
    if (this.active) this.finish(false)
    // Descarta a inércia anterior (rotação/arrasto): com amortecimento
    // desligado, um update aplica o resíduo de uma vez e zera os deltas.
    this.dampingBefore = this.controls.enableDamping
    if (this.controls.enableDamping !== undefined) this.controls.enableDamping = false
    this.controls.update()
  }

  private start(to: { position: Vec3Like; target: Vec3Like }, now: number) {
    this.from = {
      position: { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z },
      target: { x: this.controls.target.x, y: this.controls.target.y, z: this.controls.target.z },
    }
    this.to = to
    this.startedAt = now
    this.controls.addEventListener?.("start", this.cancelOnUser)
    if (this.durationMs <= 0) this.update(now)
  }

  /** Avança a transição; devolve true enquanto ainda está animando. */
  update(now: number): boolean {
    if (!this.from || !this.to) return false
    const t = this.durationMs <= 0 ? 1 : Math.min(1, Math.max(0, (now - this.startedAt) / this.durationMs))
    const k = easeInOutCubic(t)
    const lerp = (a: number, b: number) => a + (b - a) * k
    const { from, to } = this
    this.controls.target.set(lerp(from.target.x, to.target.x), lerp(from.target.y, to.target.y), lerp(from.target.z, to.target.z))
    this.camera.position.set(lerp(from.position.x, to.position.x), lerp(from.position.y, to.position.y), lerp(from.position.z, to.position.z))
    this.controls.update()
    if (t >= 1) {
      this.finish(true)
      return false
    }
    return true
  }

  /** Interação do usuário (arrastar, rolar, teclado) cancela a transição. */
  cancel() {
    this.finish(false)
  }

  private finish(_completed: boolean) {
    if (!this.to) return
    this.controls.removeEventListener?.("start", this.cancelOnUser)
    this.from = null
    this.to = null
    if (this.dampingBefore !== undefined) this.controls.enableDamping = this.dampingBefore
    this.dampingBefore = undefined
  }
}
