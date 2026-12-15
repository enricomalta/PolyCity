import type { Building, Citizen } from "@/types/city"
import { getBuilding } from "./buildings"
import {
  createRoadSet,
  getRoadAutoTile,
  areRoadsConnected,
  ROAD_N,
  ROAD_E,
  ROAD_S,
  ROAD_W,
} from "./roadAutoTile"
import { GRID_SIZE } from "./constants"
import { createUtilityConnectivity } from "./utilityNetwork"

// ---------------------------------------------------------------------------
// Rede viária: pontos de entrada/saída da cidade (rodovias END que tocam a
// borda do mapa) e casas vagas alcançáveis a partir delas.
//
// Isomórfico: roda tanto no cliente (pra animar os carros do TrafficSystem)
// quanto no servidor (pra validar a ação OCCUPY antes de aceitar). A mesma
// regra de conectividade vale nos dois lados — igual economy.ts já faz para
// o dinheiro/população, aqui é o mesmo princípio aplicado à malha viária.
// ---------------------------------------------------------------------------

export interface Coord {
  x: number
  z: number
}

export interface SpawnPoint extends Coord {
  // Primeiro tile de rua para dentro da cidade a partir da rodovia de borda.
  intoX: number
  intoZ: number
}

export interface VacantHouse extends Coord {
  buildingId: string
  // Tile de rua adjacente por onde o carro chega até a casa.
  roadX: number
  roadZ: number
}

function tileKey(x: number, z: number): string {
  return `${x}:${z}`
}

function isRoadLike(building: Building) {
  return building.type === "ROAD" || building.type === "BRIDGE"
}

function neighbors4(
  x: number,
  z: number,
): Coord[] {
  return [
    { x, z: z - 1 },
    { x: x + 1, z },
    { x, z: z + 1 },
    { x: x - 1, z },
  ]
}

function openNeighbor(
  x: number,
  z: number,
  mask: number,
): Coord | null {
  if (mask === ROAD_N) return { x, z: z - 1 }
  if (mask === ROAD_E) return { x: x + 1, z }
  if (mask === ROAD_S) return { x, z: z + 1 }
  if (mask === ROAD_W) return { x: x - 1, z }
  return null
}

function isMapEdge(x: number, z: number) {
  return x === 0 || x === GRID_SIZE - 1 || z === 0 || z === GRID_SIZE - 1
}

// ---------------------------------------------------------------------------
// Cache da rede viária (Sprint 00.2 / P5).
//
// Tudo o que é derivado da malha — conjunto de ruas abertas, pontos de
// entrada, tiles alcançáveis e os menores caminhos já calculados — depende
// SOMENTE de:
//   1. o conjunto de tiles de rua abertos (createRoadSet: ROAD/BRIDGE não
//      fechadas), e
//   2. a lista, em ordem, das ROADs que tocam a borda (inclusive fechadas),
//      que é de onde findSpawnPoints parte.
// A assinatura abaixo codifica exatamente esses dois itens. Construir,
// demolir, fechar ou reabrir uma via muda a assinatura e descarta o cache
// inteiro, então nenhuma rota obsoleta sobrevive. Ocupação, cidadãos e
// prédios não viários não fazem parte da malha: mudam sem invalidar as rotas,
// e os destinos continuam sendo resolvidos a cada chamada.
// ---------------------------------------------------------------------------

interface RoadNetwork {
  signature: string
  roads: Set<string>
  spawns: SpawnPoint[] | null
  reachable: Set<string> | null
  paths: Map<string, Coord[] | null>
}

// Limite de caminhos memorizados por malha (memória limitada mesmo em
// cidades grandes com muitos pares origem/destino).
const MAX_CACHED_PATHS = 4096

let cachedNetwork: RoadNetwork | null = null

function roadNetworkSignature(buildings: Building[], roads: Set<string>) {
  const edgeRoads: string[] = []
  for (const b of buildings) {
    if (b.type === "ROAD" && isMapEdge(b.x, b.z)) edgeRoads.push(tileKey(b.x, b.z))
  }
  return `${[...roads].sort().join(",")}|${edgeRoads.join(",")}`
}

function getRoadNetwork(buildings: Building[]): RoadNetwork {
  const roads = createRoadSet(buildings)
  const signature = roadNetworkSignature(buildings, roads)
  if (cachedNetwork?.signature === signature) return cachedNetwork
  cachedNetwork = { signature, roads, spawns: null, reachable: null, paths: new Map() }
  return cachedNetwork
}

function networkSpawns(network: RoadNetwork, buildings: Building[]) {
  network.spawns ??= computeSpawnPoints(buildings, network.roads)
  return network.spawns
}

function networkReachable(network: RoadNetwork, buildings: Building[]) {
  network.reachable ??= computeReachable(network.roads, networkSpawns(network, buildings))
  return network.reachable
}

function copyPath(path: Coord[] | null): Coord[] | null {
  return path ? path.map(({ x, z }) => ({ x, z })) : null
}

function networkPath(network: RoadNetwork, fromX: number, fromZ: number, toX: number, toZ: number): Coord[] | null {
  const cacheKey = `${fromX}:${fromZ}>${toX}:${toZ}`
  let path = network.paths.get(cacheKey)
  if (path === undefined) {
    path = computeRoadPath(network.roads, fromX, fromZ, toX, toZ)
    if (network.paths.size >= MAX_CACHED_PATHS) network.paths.clear()
    network.paths.set(cacheKey, path)
  }
  // Cópia: quem chama pode guardar/alterar o caminho sem contaminar o cache.
  return copyPath(path)
}

// Apenas para testes: força o recálculo completo da malha.
export function clearRoadNetworkCache() {
  cachedNetwork = null
}

// Toda rodovia (shape END, edgeExit) que toca a borda do mapa — é por ali
// que os NPCs vão "entrar dirigindo" na cidade.
export function findSpawnPoints(
  buildings: Building[],
): SpawnPoint[] {
  return networkSpawns(getRoadNetwork(buildings), buildings).map((point) => ({ ...point }))
}

function computeSpawnPoints(
  buildings: Building[],
  roads: Set<string>,
): SpawnPoint[] {
  const points: SpawnPoint[] = []

  for (const b of buildings) {
    if (b.type !== "ROAD") continue

    const autoTile = getRoadAutoTile(
      b.x,
      b.z,
      roads,
    )

    if (autoTile.shape !== "END") {
      continue
    }

    if (!isMapEdge(b.x, b.z)) {
      continue
    }

    const into = openNeighbor(
      b.x,
      b.z,
      autoTile.mask,
    )

    if (into) {
      points.push({
        x: b.x,
        z: b.z,
        intoX: into.x,
        intoZ: into.z,
      })
    }
  }

  return points
}

// BFS a partir de todos os pontos de entrada, andando só por tiles de rua.
// Retorna o conjunto de tiles de rua alcançáveis a partir da borda do mapa.
export function reachableRoadTiles(
  buildings: Building[],
): Set<string> {
  return new Set(networkReachable(getRoadNetwork(buildings), buildings))
}

function computeReachable(
  roads: Set<string>,
  spawns: SpawnPoint[],
): Set<string> {
  const visited = new Set<string>()
  const queue: Coord[] = []

  for (const s of spawns) {
    const k = tileKey(s.intoX, s.intoZ)
    if (roads.has(k) && !visited.has(k)) {
      visited.add(k)
      queue.push({ x: s.intoX, z: s.intoZ })
    }
  }

  let head = 0
  while (head < queue.length) {
    const cur = queue[head]
    head += 1

    for (const n of neighbors4(cur.x, cur.z)) {
      const k = tileKey(n.x, n.z)
      if (
        areRoadsConnected(cur.x, cur.z, n.x, n.z, roads) &&
        !visited.has(k)
      ) {
        visited.add(k)
        queue.push(n)
      }
    }
  }

  return visited
}

// Casas RESIDENTIAL vagas que têm pelo menos um vizinho de rua alcançável a
// partir da borda do mapa — ou seja, um carro consegue chegar até elas.
export function findVacantConnectedHouses(
  buildings: Building[],
): VacantHouse[] {
  const reachable = networkReachable(getRoadNetwork(buildings), buildings)
  const result: VacantHouse[] = []

  for (const b of buildings) {
    // Casas ocupadas ou fechadas não podem receber novos moradores.
    if (b.occupied) continue
    if (b.closed) continue

    const def = getBuilding(b.type)
    if (def.category !== "RESIDENTIAL") continue

    for (const n of neighbors4(b.x, b.z)) {
      if (reachable.has(tileKey(n.x, n.z))) {
        result.push({
          x: b.x,
          z: b.z,
          buildingId: b.id,
          roadX: n.x,
          roadZ: n.z,
        })
        break
      }
    }
  }

  return result
}

// Usado pelo servidor para validar um pedido de OCCUPY: precisa existir uma
// casa residencial vaga em (x,z) alcançável pela rede viária a partir de
// alguma rodovia que toque a borda do mapa. Nunca confia na palavra do
// cliente de que "o carro chegou".
export function isHouseReachable(
  x: number,
  z: number,
  buildings: Building[],
): boolean {
  return findVacantConnectedHouses(
    buildings,
  ).some((h) => h.x === x && h.z === z)
}

// BFS de menor caminho entre dois tiles de rua — usado pelo cliente pra
// animar o carro andando pela malha viária até a casa de destino.
export function findRoadPath(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  buildings: Building[],
): Coord[] | null {
  return networkPath(getRoadNetwork(buildings), fromX, fromZ, toX, toZ)
}

function computeRoadPath(
  roads: Set<string>,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): Coord[] | null {
  const startKey = tileKey(fromX, fromZ)
  const goalKey = tileKey(toX, toZ)

  if (
    !roads.has(startKey) ||
    !roads.has(goalKey)
  ) {
    return null
  }

  if (startKey === goalKey) {
    return [{ x: fromX, z: fromZ }]
  }

  const cameFrom = new Map<string, string>()
  const visited = new Set<string>([startKey])
  const queue: Coord[] = [
    { x: fromX, z: fromZ },
  ]

  let head = 0
  let found = false

  while (head < queue.length) {
    const cur = queue[head]
    head += 1

    const curKey = tileKey(cur.x, cur.z)
    if (curKey === goalKey) {
      found = true
      break
    }

    for (const n of neighbors4(cur.x, cur.z)) {
      const k = tileKey(n.x, n.z)
      if (
        areRoadsConnected(cur.x, cur.z, n.x, n.z, roads) &&
        !visited.has(k)
      ) {
        visited.add(k)
        cameFrom.set(k, curKey)
        queue.push(n)
      }
    }
  }

  if (!found) return null

  const path: Coord[] = []
  let cur = goalKey

  while (cur !== startKey) {
    const [x, z] = cur
      .split(":")
      .map(Number) as [number, number]

    path.push({ x, z })

    const prev = cameFrom.get(cur)
    if (!prev) return null

    cur = prev
  }

  path.push({ x: fromX, z: fromZ })
  path.reverse()

  return path
}

export interface WorkTripRoute {
  citizenId: string
  buildingId: string
  workplaceId: string
  homeRoadX: number
  homeRoadZ: number
  workplaceRoadX: number
  workplaceRoadZ: number
  path: Coord[]
}

// Índices montados uma vez por chamada (antes: `buildings.find` e
// `buildings.some` por cidadão, O(cidadãos × construções)).
interface TripIndex {
  network: RoadNetwork
  reachable: Set<string>
  // Primeira construção com cada id — mesmo resultado de `buildings.find`.
  byId: Map<string, Building>
  // Tiles com ROAD/BRIDGE, inclusive fechadas — mesmo critério do antigo
  // `buildings.some(isRoadLike)` usado para escolher a rua do trabalho.
  roadLike: Set<string>
}

function createTripIndex(buildings: Building[]): TripIndex {
  const network = getRoadNetwork(buildings)
  const byId = new Map<string, Building>()
  const roadLike = new Set<string>()
  for (const b of buildings) {
    if (!byId.has(b.id)) byId.set(b.id, b)
    if (isRoadLike(b)) roadLike.add(tileKey(b.x, b.z))
  }
  return { network, reachable: networkReachable(network, buildings), byId, roadLike }
}

// ---------------------------------------------------------------------------
// Deslocamentos INTERNOS (casa ↔ trabalho) — prompt 17.
//
// Antes, a rua da casa precisava ser alcançável a partir da BORDA do mapa
// (`reachable`): uma malha interna, sem rodovia de borda, nunca gerava idas ao
// trabalho nem retornos, mesmo com casa e trabalho ligados pela mesma rua.
// Somente a ENTRADA de novos moradores (findVacantConnectedHouses /
// isHouseReachable, validação do OCCUPY no servidor) depende da borda — é por
// ela que as famílias chegam. Ida e volta do trabalho exigem apenas um caminho
// por ruas ABERTAS entre uma rua vizinha da casa e uma rua vizinha do
// trabalho; malhas desconectadas continuam sem rota (BFS devolve null).
//
// Compatibilidade: primeiro tenta exatamente o par de ruas do algoritmo
// anterior (rua da casa alcançável pela borda + primeira rua/ponte vizinha do
// trabalho). Se ele tiver caminho, a rota é IDÊNTICA à de antes; só quando ele
// não existe procura outro par de ruas abertas conectadas.
// ---------------------------------------------------------------------------

function firstNeighborIn(building: Building, tiles: Set<string>): Coord | null {
  for (const n of neighbors4(building.x, building.z)) {
    if (tiles.has(tileKey(n.x, n.z))) return n
  }
  return null
}

interface RoadPair {
  homeRoad: Coord
  workplaceRoad: Coord
  path: Coord[]
}

function findRoadPair(index: TripIndex, home: Building, workplace: Building, direction: "TO_WORK" | "TO_HOME"): RoadPair | null {
  const pathBetween = (homeRoad: Coord, workplaceRoad: Coord) =>
    direction === "TO_WORK"
      ? networkPath(index.network, homeRoad.x, homeRoad.z, workplaceRoad.x, workplaceRoad.z)
      : networkPath(index.network, workplaceRoad.x, workplaceRoad.z, homeRoad.x, homeRoad.z)

  // 1) Par do algoritmo anterior (resultado idêntico quando existe).
  const legacyHomeRoad = firstNeighborIn(home, index.reachable)
  const legacyWorkplaceRoad = firstNeighborIn(workplace, index.roadLike)
  if (legacyHomeRoad && legacyWorkplaceRoad) {
    const path = pathBetween(legacyHomeRoad, legacyWorkplaceRoad)
    if (path) return { homeRoad: legacyHomeRoad, workplaceRoad: legacyWorkplaceRoad, path }
  }

  // 2) Malha interna: qualquer par de ruas ABERTAS vizinhas, ligadas entre si.
  const roads = index.network.roads
  for (const homeRoad of neighbors4(home.x, home.z)) {
    if (!roads.has(tileKey(homeRoad.x, homeRoad.z))) continue
    for (const workplaceRoad of neighbors4(workplace.x, workplace.z)) {
      if (!roads.has(tileKey(workplaceRoad.x, workplaceRoad.z))) continue
      const path = pathBetween(homeRoad, workplaceRoad)
      if (path) return { homeRoad, workplaceRoad, path }
    }
  }
  return null
}

function toRoute(citizen: Citizen, home: Building, workplace: Building, pair: RoadPair): WorkTripRoute {
  return {
    citizenId: citizen.id,
    buildingId: home.id,
    workplaceId: workplace.id,
    homeRoadX: pair.homeRoad.x,
    homeRoadZ: pair.homeRoad.z,
    workplaceRoadX: pair.workplaceRoad.x,
    workplaceRoadZ: pair.workplaceRoad.z,
    path: pair.path,
  }
}

/**
 * Casa, trabalho e par de ruas de UM deslocamento casa↔trabalho, com as
 * mesmas condições de antes (cidadão empregado, prédios existentes e abertos,
 * trabalho que oferece vagas). null = não há deslocamento possível agora.
 * Fonte única para o cliente (findWorkTripRoutes / findReturnTripRoutes) e
 * para o servidor (createCommuteRoutes) — prompt 18.
 */
function commuteLeg(index: TripIndex, citizen: Citizen, direction: "TO_WORK" | "TO_HOME"): { home: Building; workplace: Building; pair: RoadPair } | null {
  if (!citizen.employed) return null
  if (!citizen.workplaceBuildingId) return null
  const home = index.byId.get(citizen.homeBuildingId)
  const workplace = index.byId.get(citizen.workplaceBuildingId)
  if (!home || !workplace) return null
  if (direction === "TO_WORK") {
    if (home.closed || workplace.closed) return null
    const workplaceDef = getBuilding(workplace.type)
    if (workplaceDef.category === "RESIDENTIAL") return null
    if (workplaceDef.jobs <= 0) return null
  } else if (home.closed) {
    return null
  }
  const pair = findRoadPair(index, home, workplace, direction)
  return pair ? { home, workplace, pair } : null
}

export function findWorkTripRoutes(
  buildings: Building[],
  citizens: Citizen[],
): WorkTripRoute[] {
  const index = createTripIndex(buildings)
  const result: WorkTripRoute[] = []

  for (const citizen of citizens) {
    if (citizen.workState !== "TO_WORK") continue
    const leg = commuteLeg(index, citizen, "TO_WORK")
    if (!leg) continue
    result.push(toRoute(citizen, leg.home, leg.workplace, leg.pair))
  }

  return result
}

export function findReturnTripRoutes(
  buildings: Building[],
  citizens: Citizen[],
): WorkTripRoute[] {
  const index = createTripIndex(buildings)
  const result: WorkTripRoute[] = []

  for (const citizen of citizens) {
    if (citizen.workState !== "TO_HOME") continue
    const leg = commuteLeg(index, citizen, "TO_HOME")
    if (!leg) continue
    result.push(toRoute(citizen, leg.home, leg.workplace, leg.pair))
  }

  return result
}

// ---------------------------------------------------------------------------
// Rota disponível? (prompt 18 — cidadãos sem rota)
//
// O servidor só coloca um cidadão em TO_WORK / TO_HOME se existir o MESMO
// deslocamento que o cliente consegue desenhar (commuteLeg). Sem rota, a
// viagem não começa e o cidadão fica onde está (lib/game/citizens.ts,
// resolveCommuteStates). Cache por (sentido, casa, trabalho): famílias inteiras
// compartilham a mesma resposta.
// ---------------------------------------------------------------------------
export interface CommuteRouteChecker {
  canCommute(citizen: Citizen, direction: "TO_WORK" | "TO_HOME"): boolean
}

export function createCommuteRoutes(buildings: Building[]): CommuteRouteChecker {
  let index: TripIndex | null = null
  const cache = new Map<string, boolean>()
  return {
    canCommute(citizen, direction) {
      const key = `${direction}|${citizen.homeBuildingId}|${citizen.workplaceBuildingId ?? ""}|${citizen.employed ? 1 : 0}`
      let ok = cache.get(key)
      if (ok === undefined) {
        index ??= createTripIndex(buildings)
        ok = commuteLeg(index, citizen, direction) !== null
        cache.set(key, ok)
      }
      return ok
    },
  }
}

/**
 * Assinatura do que decide se um deslocamento existe (ruas abertas, prédios,
 * posições, fechamentos). Mudou = a infraestrutura mudou → o servidor tenta de
 * novo as viagens que não puderam começar.
 */
export function commuteInfrastructureSignature(buildings: unknown): string {
  if (!Array.isArray(buildings)) return ""
  const parts: string[] = []
  for (const b of buildings as Partial<Building>[]) {
    if (!b || typeof b !== "object") continue
    parts.push(`${b.id}:${b.type}:${b.x}:${b.z}:${b.closed ? 1 : 0}:${b.roadCondition ?? ""}`)
  }
  return parts.join("|")
}

// ---------------------------------------------------------------------------
// Destinos de MUDANÇA (prompt 17): casas vagas alcançáveis pela borda E com
// energia e água — exatamente o que o servidor exige no OCCUPY. Antes, o
// cliente mandava caminhões de mudança para casas sem redes; o servidor
// recusava, a casa continuava vaga e um novo caminhão saía a cada 1–2 s
// (veículos infinitos). A validação do servidor continua sendo a autoridade.
// ---------------------------------------------------------------------------
export function findImmigrationTargets(
  buildings: Building[],
): VacantHouse[] {
  const vacant = findVacantConnectedHouses(buildings)
  if (vacant.length === 0) return vacant
  const byId = new Map(buildings.map((b) => [b.id, b]))
  const power = createUtilityConnectivity(buildings, "ELECTRIC_GRID")
  const water = createUtilityConnectivity(buildings, "SEWER_NETWORK")
  return vacant.filter((house) => {
    const building = byId.get(house.buildingId)
    return Boolean(building && power.hasUtility(building) && water.hasUtility(building))
  })
}
