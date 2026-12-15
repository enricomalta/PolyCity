"use client"

import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { Canvas, useFrame } from "@react-three/fiber"
import { DAY_NIGHT_PALETTE, getDayNightState, normalizeClockStart } from "@/lib/game/dayNight"
import { visualClockNow } from "@/lib/debug/visualClock"
import { useDayNightVisual } from "@/hooks/useDayNightVisual"
import { getUtilityNetwork, utilityKey } from "@/lib/game/utilityNetwork"

import {
  OrbitControls,
  ContactShadows,
} from "@react-three/drei"

import {
  Color,
  PCFShadowMap,
  MOUSE,
  type AmbientLight,
  type DirectionalLight,
  type HemisphereLight,
  Fog,
  type Group,
  type InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
} from "three"

import {
  CAMERA,
  GRID_SIZE,
  TILE_SIZE,
  tileToWorld,
} from "@/lib/game/constants"

import { canPlace } from "@/lib/game/grid"
import { useGame } from "@/hooks/useGame"
import { BuildingMesh } from "./Building"
import { Road } from "./Road"
import { Bridge } from "./Bridge"
import { GroundTiles } from "./GroundTiles"
import { SelectionIndicator } from "./SelectionIndicator"
import { CameraController } from "./CameraController"
import { PerformanceMonitor } from "./PerformanceMonitor"
import { recordCityStateUpdate } from "@/lib/game/performance/performance"
import { TrafficSystem } from "./TrafficSystem"
import { HouseLightPool } from "./HouseLightPool"

import { bridgeMasksAt, createRoadRenderIndex, roadMaskAt, roadStatus } from "@/lib/game/roadRender"

import type {
  Building,
  CityRegion,
  CityState,
} from "@/types/city"

import type {
  SelectionIndicatorHandle,
} from "./SelectionIndicator"

// Sprint 02: controlador ÚNICO do céu, da neblina e das luzes fixas da cena.
// O fator de luz é uma função pura do relógio (lib/game/dayNight.ts), recalculada
// a cada quadro a partir de `clockStartedAt` + Date.now(), sem estado acumulado.
// Antes, a suavização usava `clock.getDelta()` dentro do useFrame; o R3F já
// consome o delta do relógio antes de chamar os callbacks, então o valor era
// praticamente zero e o céu ficava congelado no valor do carregamento (o
// "escurecimento incompleto às 19h" que só um F5 corrigia). A curva já é
// contínua (fração de minuto), então nenhuma suavização é necessária.
function LiveDayNightController({ clockStartedAt }: { clockStartedAt?: number | null }) {
  const ambient = useRef<AmbientLight | null>(null)
  const hemisphere = useRef<HemisphereLight | null>(null)
  const directional = useRef<DirectionalLight | null>(null)
  const daySky = useMemo(() => new Color(DAY_NIGHT_PALETTE.skyDay), [])
  const nightSky = useMemo(() => new Color(DAY_NIGHT_PALETTE.skyNight), [])
  const dayGround = useMemo(() => new Color(DAY_NIGHT_PALETTE.groundDay), [])
  const nightGround = useMemo(() => new Color(DAY_NIGHT_PALETTE.groundNight), [])
  const dayHemisphere = useMemo(() => new Color(DAY_NIGHT_PALETTE.hemisphereDay), [])
  const nightHemisphere = useMemo(() => new Color(DAY_NIGHT_PALETTE.hemisphereNight), [])
  const currentSky = useMemo(() => new Color(), [])
  const currentGround = useMemo(() => new Color(), [])
  const start = normalizeClockStart(clockStartedAt)

  useFrame(({ scene }) => {
    if (start === null) return
    // DebugTools (02.1): relógio visual opcional; em "real" é exatamente Date.now().
    const frame = getDayNightState(start, visualClockNow(start, Date.now()))
    const light = frame.daylight
    currentSky.copy(nightSky).lerp(daySky, light)
    currentGround.copy(nightGround).lerp(dayGround, light)
    scene.background = currentSky
    if (scene.fog instanceof Fog) scene.fog.color.copy(currentSky)
    if (ambient.current) ambient.current.intensity = frame.ambientIntensity
    if (hemisphere.current) {
      hemisphere.current.color.copy(nightHemisphere).lerp(dayHemisphere, light)
      hemisphere.current.groundColor.copy(currentGround)
      hemisphere.current.intensity = frame.hemisphereIntensity
    }
    if (directional.current) directional.current.intensity = frame.directionalIntensity
  })

  return <><ambientLight ref={ambient} intensity={DAY_NIGHT_PALETTE.ambient.night} /><hemisphereLight ref={hemisphere} args={[DAY_NIGHT_PALETTE.hemisphereNight, DAY_NIGHT_PALETTE.groundNight, DAY_NIGHT_PALETTE.hemisphere.night]} /><directionalLight ref={directional} position={[18, 28, 12]} intensity={DAY_NIGHT_PALETTE.directional.night} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={24} shadow-camera-bottom={-24} shadow-bias={-0.0004} /></>
}

function regionColor(region: { zone: string; citizenClass?: string } | null) {
  // `null` = seleção limpa (polycity:clear-selection); usa a cor residencial padrão.
  if (!region) return "#4ade80"
  if (region.zone === "COMMERCIAL") return "#2563eb"
  if (region.zone === "INDUSTRIAL") return "#eab308"
  if (region.citizenClass === "LOW") return "#166534"
  if (region.citizenClass === "HIGH") return "#bbf7d0"
  return "#4ade80"
}

function heatColor(value: number) {
  if (value < 0) return "#9ca3af"
  if (value < 50) return "#ef4444"
  if (value < 70) return "#eab308"
  return "#22c55e"
}

type HeatMetric = "happiness" | "employment" | "services" | "roads" | "energy" | "sewer"

function HeatmapOverlay({ state, metric }: { state: CityState | null; metric: HeatMetric }) {
  const dummy = useMemo(() => new Object3D(), [])
  const geometry = useMemo(() => new PlaneGeometry(TILE_SIZE * 0.94, TILE_SIZE * 0.94), [])
  const colors = useMemo(() => {
    const buildings = state?.buildings ?? []
    const regions = state?.regions ?? []
    const citizens = state?.citizens ?? []
    const buildingById = new Map<string, Building>(buildings.map((building) => [building.id, building]))
    const regionByTile = new Map<string, CityRegion>()

    for (const region of regions) {
      for (const tile of region.tiles) regionByTile.set(`${tile.x}:${tile.z}`, region)
    }

    const citizensByRegion = new Map<string, { happiness: number; employed: number; count: number }>()
    for (const citizen of citizens) {
      const home = buildingById.get(citizen.homeBuildingId)
      if (!home) continue
      const region = regionByTile.get(`${home.x}:${home.z}`)
      if (!region) continue
      const stats = citizensByRegion.get(region.id) ?? { happiness: 0, employed: 0, count: 0 }
      stats.happiness += Number(citizen.opinion?.score ?? state?.happiness ?? 0)
      stats.employed += citizen.employed ? 1 : 0
      stats.count += 1
      citizensByRegion.set(region.id, stats)
    }

    const roadsByTile = new Map<string, Building>()
    const electricNetworkTiles = new Set<string>()
    const sewerNetworkTiles = new Set<string>()
    for (const building of buildings) {
      const tileKey = `${building.x}:${building.z}`
      if (building.type === "ROAD") roadsByTile.set(tileKey, building)
      if (building.type === "ELECTRIC_GRID") electricNetworkTiles.add(tileKey)
      if (building.type === "SEWER_NETWORK") sewerNetworkTiles.add(tileKey)
    }

    const serviceValues: number[] = Object.values(state?.services ?? {})
    const serviceValue = Math.round(serviceValues.reduce((sum, value) => sum + Number(value), 0) / Math.max(1, serviceValues.length))

    return Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, index) => {
      const x = index % GRID_SIZE
      const z = Math.floor(index / GRID_SIZE)
      const tileKey = `${x}:${z}`
      const road = roadsByTile.get(tileKey)
      const region = regionByTile.get(tileKey)
      const stats = region ? citizensByRegion.get(region.id) : undefined
      let value = -1

      if (metric === "energy" || metric === "sewer") {
        value = (metric === "energy" ? electricNetworkTiles : sewerNetworkTiles).has(tileKey) ? 100 : -1
      } else if (metric === "roads") {
        const status = road ? roadStatus(road) : null
        value = status === "CLOSED" ? 25 : status === "IRREGULAR" ? 58 : status === "REGULAR" ? 86 : -1
      } else if (stats?.count) {
        if (metric === "happiness") value = Math.round(stats.happiness / stats.count)
        if (metric === "employment") value = Math.round((stats.employed / stats.count) * 100)
        if (metric === "services") value = serviceValue
      }

      return heatColor(value)
    })
  }, [metric, state])
  const layers = useMemo(() => {
    const layerColors = ["#9ca3af", "#ef4444", "#eab308", "#22c55e"]
    return layerColors.map((layerColor) => ({
      color: layerColor,
      positions: colors.flatMap((color, index) => color === layerColor ? [index] : []),
    }))
  }, [colors])
  const materials = useMemo(() => layers.map((layer) => new MeshBasicMaterial({
    color: layer.color,
    transparent: true,
    opacity: metric === "roads" ? 0.9 : 0.62,
    depthWrite: false,
  })), [layers, metric])
  const meshes = useRef<Array<InstancedMesh | null>>([])

  useLayoutEffect(() => {
    for (let layerIndex = 0; layerIndex < layers.length; layerIndex += 1) {
      const mesh = meshes.current[layerIndex]
      const layer = layers[layerIndex]
      if (!mesh) continue

      for (let index = 0; index < layer.positions.length; index += 1) {
        const tileIndex = layer.positions[index]
        const x = tileIndex % GRID_SIZE
        const z = Math.floor(tileIndex / GRID_SIZE)
        dummy.position.set(tileToWorld(x), 0.16, tileToWorld(z))
        dummy.rotation.set(-Math.PI / 2, 0, 0)
        dummy.updateMatrix()
        mesh.setMatrixAt(index, dummy.matrix)
      }

      mesh.instanceMatrix.needsUpdate = true
    }
  }, [dummy, layers])

  return (
    <>
      {layers.map((layer, index) => (
        <instancedMesh
          key={`${layer.color}-${layer.positions.length}`}
          ref={(mesh) => { meshes.current[index] = mesh }}
          args={[geometry, materials[index], layer.positions.length]}
          frustumCulled={false}
          dispose={null}
        />
      ))}
    </>
  )
}

function UtilityPipes({ buildings, type }: { buildings: Array<{ x: number; z: number; type: string }>; type: "ELECTRIC_GRID" | "SEWER_NETWORK" }) {
  const group = useRef<Group>(null)
  const color = type === "ELECTRIC_GRID" ? "#facc15" : "#60a5fa"
  const utilityBuildings = buildings as Building[]
  const connected = getUtilityNetwork(utilityBuildings, type)
  useFrame(({ clock }) => { if (group.current) group.current.children.forEach((child, index) => { child.position.y = 0.15 + Math.sin(clock.elapsedTime * 4 + index * 0.7) * 0.015 }) })
  const networkTiles = utilityBuildings.filter((building) => building.type === type)
  const tileSet = new Set(networkTiles.map((building) => utilityKey(building.x, building.z)))
  const offset = type === "ELECTRIC_GRID" ? -0.22 : 0.22
  const pipeMaterial = (active: boolean) => <meshBasicMaterial color={color} transparent={!active} opacity={active ? 1 : 0.45} />
  const segment = (x: number, z: number, dx: number, dz: number, id: string, active: boolean) => {
    const horizontal = dx !== 0
    const centerX = tileToWorld(x) + offset + (dx * TILE_SIZE) / 4
    const centerZ = tileToWorld(z) + (dz * TILE_SIZE) / 4
    return <mesh key={`${type}-${id}`} position={[centerX, 0.15, centerZ]} rotation={horizontal ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.035, 0.035, TILE_SIZE / 2, 8]} />{pipeMaterial(active)}</mesh>
  }
  return <group ref={group}>{networkTiles.flatMap((network) => {
    const active = connected.has(utilityKey(network.x, network.z))
    const neighbors = [
      [1, 0, "e"],
      [0, 1, "s"],
      [-1, 0, "w"],
      [0, -1, "n"],
    ] as const
    const segments = neighbors.filter(([dx, dz]) => tileSet.has(utilityKey(network.x + dx, network.z + dz))).map(([dx, dz, direction]) => segment(network.x, network.z, dx, dz, `${network.x}-${network.z}-${direction}`, active && connected.has(utilityKey(network.x + dx, network.z + dz))))
    return [
      <mesh key={`${type}-${network.x}-${network.z}-node`} position={[tileToWorld(network.x) + offset, 0.15, tileToWorld(network.z)]}><sphereGeometry args={[0.055, 8, 6]} />{pipeMaterial(active)}</mesh>,
      ...segments,
    ]
  })}</group>
}

/**
 * The full 3D city. It reads authoritative state from the game store and
 * turns pointer interactions into INTENTIONS (build/demolish/select) that the
 * store forwards to the service. The scene never mutates game state directly.
 *
 * Rendering is intentionally dependency-free (no remote HDR environment maps)
 * so the canvas can never blank out waiting on a network fetch.
 */
export function CityScene() {
  // Nota: hoveredTile/selectedTile NÃO são lidos aqui de propósito. Eles
  // vivem no SelectionContext (useSelection) e mudam a cada
  // pointermove/clique. Se este componente os consumisse, o CityScene (e
  // toda a árvore do Canvas: GroundTiles, buildings, etc.) reconciliaria a
  // cada hover/seleção — foi essa a causa das Long Tasks. Quem precisa do
  // valor atual (SelectionIndicator) lê o SelectionContext diretamente.
  const {
    tiles,
    city,
    state,

    tool,
    selectedBuilding,

    buildRotation,

    selectTile,

    build,
    demolish,

    source,
    completeTrips,

    rotateBuilding,
    moveBuilding,
  } = useGame()

  const [zoningStart, setZoningStart] = useState<[number, number] | null>(null)
  const [zoningEnd, setZoningEnd] = useState<[number, number] | null>(null)
  const [zoningSelectionComplete, setZoningSelectionComplete] = useState(false)
  const [previewZone, setPreviewZone] = useState<{ zone: string; citizenClass: string } | null>({ zone: "RESIDENTIAL", citizenClass: "MIDDLE" })
  const [previewTiles, setPreviewTiles] = useState<Array<{ x: number; z: number }>>([])
  const [terrainSelection, setTerrainSelection] = useState<Array<{ x: number; z: number }>>([])
  const [terrainStart, setTerrainStart] = useState<[number, number] | null>(null)
  const [terrainEnd, setTerrainEnd] = useState<[number, number] | null>(null)
  const [terrainPreview, setTerrainPreview] = useState<"SAND" | "GRASS" | "WATER" | "ROCK" | "FOREST">("GRASS")

  const getTerrainRectangle = (from: [number, number], to: [number, number]) => {
    const minX = Math.min(from[0], to[0])
    const maxX = Math.max(from[0], to[0])
    const minZ = Math.min(from[1], to[1])
    const maxZ = Math.max(from[1], to[1])
    return Array.from({ length: maxX - minX + 1 }, (_, x) =>
      Array.from({ length: maxZ - minZ + 1 }, (_, z) => ({ x: minX + x, z: minZ + z })),
    ).flat()
  }

  useEffect(() => {
    const handleTerrainSelection = (event: Event) => {
      const detail = (event as CustomEvent<{ tiles: Array<{ x: number; z: number }>; terrain: typeof terrainPreview }>).detail
      setTerrainSelection(detail.tiles)
      setTerrainPreview(detail.terrain)
    }
    const handleClearTerrain = () => {
      setTerrainSelection([])
      setTerrainStart(null)
      setTerrainEnd(null)
    }
    window.addEventListener("polycity:terrain-selection", handleTerrainSelection)
    window.addEventListener("polycity:clear-terrain-selection", handleClearTerrain)
    return () => { window.removeEventListener("polycity:terrain-selection", handleTerrainSelection); window.removeEventListener("polycity:clear-terrain-selection", handleClearTerrain) }
  }, [])

  useEffect(() => {
    const handleZone = (event: Event) => {
      const detail = (event as CustomEvent<{ zone: string; citizenClass: string; tiles?: Array<{ x: number; z: number }> }>).detail
      setPreviewZone(detail)
      if (detail.tiles) setPreviewTiles(detail.tiles)
    }
    window.addEventListener("polycity:zone-preview", handleZone)
    return () => window.removeEventListener("polycity:zone-preview", handleZone)
  }, [])

  useEffect(() => {
    const handleClear = () => {
      setPreviewZone(null)
      setZoningStart(null)
      setZoningEnd(null)
      setZoningSelectionComplete(false)
      setPreviewTiles([])
    }
    window.addEventListener("polycity:clear-selection", handleClear)
    window.addEventListener("polycity:zoning-saved", handleClear)
    return () => {
      window.removeEventListener("polycity:clear-selection", handleClear)
      window.removeEventListener("polycity:zoning-saved", handleClear)
    }
  }, [])

  const publishZoningRange = (from: [number, number], to: [number, number]) => {
    const minX = Math.min(from[0], to[0])
    const maxX = Math.max(from[0], to[0])
    const minZ = Math.min(from[1], to[1])
    const maxZ = Math.max(from[1], to[1])
    const tiles = Array.from({ length: maxX - minX + 1 }, (_, x) =>
      Array.from({ length: maxZ - minZ + 1 }, (_, z) => ({ x: minX + x, z: minZ + z })),
    ).flat()
    window.dispatchEvent(new CustomEvent("polycity:zoning-range", { detail: { from, to, tiles } }))
  }
  const [heatMetric, setHeatMetric] = useState<"happiness" | "employment" | "services" | "roads" | "energy" | "sewer">("happiness")

  useEffect(() => {
    const handleHeatmap = (event: Event) => setHeatMetric((event as CustomEvent<typeof heatMetric>).detail)
    window.addEventListener("polycity:heatmap", handleHeatmap)
    return () => window.removeEventListener("polycity:heatmap", handleHeatmap)
  }, [])

  const buildings = useMemo(() => state?.buildings ?? [], [state?.buildings])

  // DevTools (F3): registra cada novo estado da cidade para correlacionar
  // congelamentos com respostas da API (Sprint 00.2).
  useEffect(() => {
    if (!state) return
    let occupied = 0
    for (const building of state.buildings) if (building.occupied) occupied += 1
    recordCityStateUpdate({
      buildings: state.buildings.length,
      occupied,
      citizens: state.citizens?.length ?? 0,
      timeStage: state.timeStage ?? "DAY",
      money: state.money,
    })
  }, [state])
  // Sprint 02: a aparência dos prédios (janelas e luzes das residências) usa o
  // mesmo relógio e a mesma curva do céu, sem depender da resposta do servidor.
  // O tráfego continua seguindo o estágio AUTORITATIVO do servidor
  // (`state.timeStage`), que governa o estado de trabalho dos moradores.
  const dayNight = useDayNightVisual(city?.clockStartedAt ?? null)
  const visualNight = dayNight.isNight
  const nightIntensity = dayNight.nightIntensity
  const workStage = state?.timeStage === "NIGHT" ? "NIGHT" : "DAY"

  const citizens =
    state?.citizens ?? []

  const [
    editingBuilding,
    setEditingBuilding,
  ] = useState<Building | null>(null)

  const [
    editingRotation,
    setEditingRotation,
  ] = useState(0)

  const hoverControllerRef =
    useRef<SelectionIndicatorHandle | null>(
      null,
    )

  const roadIndex = useMemo(
    () => createRoadRenderIndex(buildings),
    [buildings],
  )
  // ---------------------------------------------------------------------------
  // R = rotate current building preview
  // ---------------------------------------------------------------------------

  useEffect(() => {
    function handleKeyDown(
      event: KeyboardEvent,
    ) {
      if (
        event.key.toLowerCase() !== "r"
      ) {
        return
      }

      if (
        tool !== "BUILD" &&
        tool !== "ROAD" &&
        tool !== "EDIT"
      ) {
        return
      }

      if (
        tool === "EDIT" &&
        !editingBuilding
      ) {
        return
      }

      if (
        tool !== "EDIT" &&
        !selectedBuilding
      ) {
        return
      }

      const target =
        event.target as HTMLElement | null

      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable
      ) {
        return
      }

      event.preventDefault()

      if (tool === "EDIT") {
        setEditingRotation(
          (current) =>
            (current + 1) % 4,
        )

        return
      }

      rotateBuilding()
    }

    window.addEventListener(
      "keydown",
      handleKeyDown,
    )

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown,
      )
    }
  }, [
    selectedBuilding,
    editingBuilding,
    tool,
    rotateBuilding,
    setEditingRotation,
  ])

  // ---------------------------------------------------------------------------
  // Tile interaction
  //
  // Memoizados com useCallback para que GroundTiles não receba novas
  // referências de handler a cada render de CityScene (ex.: quando `state`
  // muda após um build/demolish).
  // ---------------------------------------------------------------------------


  const handleSelect = useCallback(
    (x: number, z: number) => {
      const tile =
        tiles[x]?.[z]

      if (tool === "TERRAIN_EDIT") {
        if (!tile) return
        if (!terrainStart || terrainEnd) {
          const start: [number, number] = [x, z]
          setTerrainStart(start)
          setTerrainEnd(null)
          const singleTile = [{ x, z }]
          setTerrainSelection(singleTile)
          window.dispatchEvent(new CustomEvent("polycity:terrain-selection", { detail: { tiles: singleTile, terrain: terrainPreview } }))
        } else {
          const end: [number, number] = [x, z]
          const selectedTiles = getTerrainRectangle(terrainStart, end)
          setTerrainEnd(end)
          setTerrainSelection(selectedTiles)
          window.dispatchEvent(new CustomEvent("polycity:terrain-selection", { detail: { tiles: selectedTiles, terrain: terrainPreview } }))
        }
        selectTile({ x, z })
        return
      }

      if (tool === "EDIT") {
        // Primeiro clique:
        // seleciona a construção que será editada.
        if (!editingBuilding) {
          const buildingId =
            tile?.occupiedBy

          if (!buildingId) {
            return
          }

          const building =
            buildings.find(
              (b) =>
                b.id ===
                buildingId,
            )

          if (!building) {
            return
          }

          setEditingBuilding(
            building,
          )

          setEditingRotation(
            building.rotation,
          )

          selectTile({
            x,
            z,
          })

          return
        }

        // Segundo clique:
        // move a construção para o tile escolhido.

        const isSameBuilding =
          tile?.occupiedBy === editingBuilding.id

        // Se estamos clicando no próprio tile da
        // construção em edição, permitimos.
        // Isso permite alterar somente a rotação.
        if (
          !isSameBuilding &&
          !canPlace(tile)
        ) {
          return
        }

        void moveBuilding(
          editingBuilding.x,
          editingBuilding.z,
          x,
          z,
          editingRotation,
        )

        setEditingBuilding(null)
        setEditingRotation(0)
        return
      }

      if (tool === "ZONING") {
        if (!zoningStart || zoningSelectionComplete) {
          setZoningStart([x, z])
          setZoningEnd([x, z])
          setZoningSelectionComplete(false)
        } else {
          setZoningEnd([x, z])
          publishZoningRange(zoningStart, [x, z])
          setZoningSelectionComplete(true)
        }
        selectTile({ x, z })
        return
      }

      if (tool === "DEMOLISH") {
        const roadAtTile = buildings.some((building) => building.x === x && building.z === z && building.type === "ROAD")
        if (roadAtTile) {
          void demolish(x, z, "ROAD")
          return
        }

        const selectedUtility = selectedBuilding === "ELECTRIC_GRID" || selectedBuilding === "SEWER_NETWORK" ? selectedBuilding : null
        const utilityAtTile = buildings.find((building) => building.x === x && building.z === z && (selectedUtility ? building.type === selectedUtility : building.type === "ELECTRIC_GRID" || building.type === "SEWER_NETWORK"))
        if (utilityAtTile) void demolish(x, z, utilityAtTile.type)
        else if (tile?.occupiedBy) void demolish(x, z)
        return
      }

      if (
        (tool === "BUILD" ||
          tool === "ROAD") &&
        selectedBuilding
      ) {
        const isBridge = selectedBuilding === "BRIDGE"
        const isUtilityNetwork = selectedBuilding === "ELECTRIC_GRID" || selectedBuilding === "SEWER_NETWORK"
        const networkOnRoad = isUtilityNetwork && buildings.some((building) => building.x === x && building.z === z && (building.type === "ROAD" || building.type === "BRIDGE"))
        const duplicateNetwork = buildings.some((building) => building.x === x && building.z === z && building.type === selectedBuilding)
        const adjacentRoad = buildings.some((building) =>
          (building.type === "ROAD" || building.type === "BRIDGE") &&
          Math.abs(building.x - x) + Math.abs(building.z - z) === 1,
        )
        const adjacentWater = [
          [x, z - 1], [x + 1, z], [x, z + 1], [x - 1, z],
        ].some(([neighborX, neighborZ]) => tiles[neighborX]?.[neighborZ]?.terrain === "WATER")
        const canPlaceBridge = isBridge && !tile?.occupiedBy && adjacentRoad && (tile?.terrain === "WATER" || adjacentWater)
        if ((canPlaceBridge || canPlace(tile) || networkOnRoad) && (!isUtilityNetwork || networkOnRoad) && !duplicateNetwork) {
          void build(x, z, selectedBuilding, buildRotation)
        }

        return
      }

      // SELECT mode
      selectTile({ x, z })
    },
    [
      tiles,
      tool,
      zoningStart,
      zoningSelectionComplete,
      selectedBuilding,
      buildRotation,
      buildings,
      editingBuilding,
      editingRotation,
      moveBuilding,
      setEditingBuilding,
      setEditingRotation,
      build,
      demolish,
      selectTile,
      terrainStart,
      terrainEnd,
      terrainPreview,
    ],
  )

  return (
    <Canvas
      shadows={{
        type: PCFShadowMap,
      }}
      camera={{
        position:
          CAMERA.initialPosition,
        fov: CAMERA.fov,
      }}
      dpr={[1, 2]}
      gl={{
        antialias: true,
        powerPreference:
          "high-performance",
      }}
    >

      <PerformanceMonitor />
      {/* Valores iniciais CONSTANTES (o LiveDayNightController ajusta a cor
          antes do primeiro quadro desenhado). Antes, os args dependiam do
          estágio do servidor e o R3F recriava fundo e neblina a cada troca. */}
      <color
        attach="background"
        args={[DAY_NIGHT_PALETTE.skyDay]}
      />

      <fog
        attach="fog"
        args={[
          DAY_NIGHT_PALETTE.skyDay,
          55,
          120,
        ]}
      />

      <LiveDayNightController clockStartedAt={city?.clockStartedAt ?? null} />
      {tool === "BUILD" && selectedBuilding === "ELECTRIC_GRID" && <UtilityPipes buildings={state?.buildings ?? []} type="ELECTRIC_GRID" />}
      {tool === "BUILD" && selectedBuilding === "SEWER_NETWORK" && <UtilityPipes buildings={state?.buildings ?? []} type="SEWER_NETWORK" />}



      <Suspense fallback={null}>
        {tool === "TERRAIN_EDIT" && terrainSelection.map((tile) => <mesh key={`terrain-preview-${tile.x}-${tile.z}`} rotation={[-Math.PI / 2, 0, 0]} position={[tileToWorld(tile.x), 0.055, tileToWorld(tile.z)]}><planeGeometry args={[TILE_SIZE * 0.94, TILE_SIZE * 0.94]} /><meshBasicMaterial color={terrainPreview === "WATER" ? "#38bdf8" : terrainPreview === "SAND" ? "#facc15" : terrainPreview === "ROCK" ? "#78716c" : terrainPreview === "FOREST" ? "#16a34a" : "#4ade80"} transparent opacity={0.78} /></mesh>)}
        {tool === "ZONING" && state?.regions?.flatMap((region) => region.tiles.map((tile) => <mesh key={`region-${region.id}-${tile.x}-${tile.z}`} rotation={[-Math.PI / 2, 0, 0]} position={[tileToWorld(tile.x), 0.04, tileToWorld(tile.z)]}><planeGeometry args={[TILE_SIZE * 0.92, TILE_SIZE * 0.92]} /><meshBasicMaterial color={regionColor(region)} transparent opacity={0.68} /></mesh>))}
        {tool === "ZONING" && previewTiles.length > 0 && previewTiles.map((tile) => <mesh key={`selected-preview-${tile.x}-${tile.z}`} rotation={[-Math.PI / 2, 0, 0]} position={[tileToWorld(tile.x), 0.045, tileToWorld(tile.z)]}><planeGeometry args={[TILE_SIZE * 0.94, TILE_SIZE * 0.94]} /><meshBasicMaterial color={regionColor(previewZone)} transparent opacity={0.84} /></mesh>)}
        {tool === "ZONING" && previewTiles.length === 0 && zoningStart && zoningEnd && Array.from({ length: Math.abs(zoningEnd[0] - zoningStart[0]) + 1 }, (_, ix) => ix).flatMap(() => Array.from({ length: Math.abs(zoningEnd[1] - zoningStart[1]) + 1 }, (_, iz) => iz)).map((_, index) => {
          const minX = Math.min(zoningStart[0], zoningEnd[0])
          const minZ = Math.min(zoningStart[1], zoningEnd[1])
          const width = Math.abs(zoningEnd[1] - zoningStart[1]) + 1
          const x = minX + Math.floor(index / width)
          const z = minZ + index % width
          const previewRegion = previewZone
          return <mesh key={`zone-preview-${x}-${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[tileToWorld(x), 0.035, tileToWorld(z)]}><planeGeometry args={[TILE_SIZE * 0.92, TILE_SIZE * 0.92]} /><meshBasicMaterial color={regionColor(previewRegion)} transparent opacity={0.72} /></mesh>
        })}
        {tool === "HEATMAP" && <HeatmapOverlay state={state} metric={heatMetric} />}
        <GroundTiles
          tiles={tiles}
          onSelect={handleSelect}
          onCancelSelect={() => {
            setZoningStart(null)
            setZoningEnd(null)
            setZoningSelectionComplete(false)
            window.dispatchEvent(new Event("polycity:clear-selection"))
          }}
          allowDragSelect={false}
          hoverControllerRef={
            hoverControllerRef
          }
        />

        {/* Placed buildings */}

        {buildings.filter((b) => b.type !== "ELECTRIC_GRID" && b.type !== "SEWER_NETWORK").map((b) => {
          // Sprint 00.2 / P4: só props primitivas — os componentes são `memo`
          // e não re-renderizam quando a resposta da API muda apenas a
          // economia ou outras construções.
          if (b.type === "ROAD") {
            return (
              <Road
                key={b.id}
                x={b.x}
                z={b.z}
                mask={roadMaskAt(roadIndex, b.x, b.z)}
              />
            )
          }

          if (b.type === "BRIDGE") {
            const masks = bridgeMasksAt(roadIndex, b.x, b.z)
            return <Bridge key={b.id} x={b.x} z={b.z} mask={masks.mask} bridgeMask={masks.bridgeMask} roadMask={masks.roadMask} />
          }

          return (
            <BuildingMesh
              key={b.id}
              type={b.type}
              x={b.x}
              z={b.z}
              rotation={
                b.rotation
              }
              isNight={visualNight}
              nightIntensity={nightIntensity}
              occupied={b.occupied}
            />
          )
        })}

        <HouseLightPool buildings={buildings} isNight={visualNight} intensity={nightIntensity} />

        {/* Prompt 17: o tráfego segue a FONTE ATIVA — pausa e velocidade do
            cenário; a cidade oficial nunca pausa (1×). Remontado ao trocar
            de fonte: veículos de uma fonte nunca chegam na outra. */}
        <TrafficSystem
          key={source.kind === "scenario" ? `scenario:${source.id}` : "official"}
          buildings={buildings}
          citizens={citizens}
          timeStage={workStage}
          paused={source.kind === "scenario" ? source.paused : false}
          speed={source.kind === "scenario" ? source.speed : 1}
          sourceKind={source.kind}
          sourceKey={source.kind === "scenario" ? source.id : "official"}
          completeTrips={completeTrips}
        />

        <SelectionIndicator
          ref={hoverControllerRef}
          tiles={tiles}
          tool={tool}
          selectedBuilding={selectedBuilding}
          rotation={buildRotation}
  editingBuilding={editingBuilding}
  editingRotation={editingRotation}
  buildings={buildings}
  />

        <ContactShadows
          position={[
            0,
            0.01,
            0,
          ]}
          opacity={0.35}
          scale={
            TILE_SIZE * 40
          }
          blur={2}
          far={10}
        />
      </Suspense>
      <CameraController buildings={buildings} />

      <OrbitControls
        makeDefault
        enablePan
        panSpeed={
          CAMERA.panSpeed
        }
        minDistance={
          CAMERA.minDistance
        }
        maxDistance={
          CAMERA.maxDistance
        }
        minPolarAngle={
          CAMERA.minPolarAngle
        }
        maxPolarAngle={
          CAMERA.maxPolarAngle
        }
        target={[0, 0, 0]}
        mouseButtons={{
          LEFT: MOUSE.ROTATE,
          MIDDLE: MOUSE.DOLLY,
          RIGHT: MOUSE.PAN,
        }}
      />
    </Canvas>
  )
}
