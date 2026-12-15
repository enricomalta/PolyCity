import type { Building, Citizen } from "@/types/city"
import { createRoadSet } from "./roadAutoTile"
import {
  findImmigrationTargets,
  findReturnTripRoutes,
  findRoadPath,
  findSpawnPoints,
  findWorkTripRoutes,
  type Coord,
  type SpawnPoint,
  type VacantHouse,
  type WorkTripRoute,
} from "./traffic"

// ---------------------------------------------------------------------------
// Ciclo de vida dos deslocamentos (Sprint 02.1, prompt 17).
//
// Fonte única do que o TrafficSystem desenha e de quando uma chegada é
// informada ao servidor. Isomórfico e sem React/Three: o componente só chama
// `setInputs` (estado autoritativo), `trySpawn` (agendador), `step` (quadro) e
// envia em lote o que `drainCompletions` devolve, confirmando com `confirm`.
//
// Ciclo de cada deslocamento (uma CHAVE por cidadão + finalidade, ou por casa
// no caso da mudança):
//   1. necessidade (cidadão TO_WORK / TO_HOME, casa vaga com redes);
//   2. origem e destino válidos (rotas de lib/game/traffic.ts);
//   3. rota calculada (BFS em ruas abertas);
//   4. veículo gerado — no máximo UM por chave;
//   5. deslocamento (`step`; parado enquanto a simulação está pausada);
//   6. chegada → fila de confirmação (a chave continua ocupada);
//   7. o servidor valida e atualiza o estado do cidadão/casa;
//   8. confirmação pelo ESTADO devolvido: concluído → chave liberada;
//      recusado → espera crescente antes de nova tentativa (nunca um carro novo
//      a cada 1–2 s para uma chegada que não foi registrada).
// Mudanças no estado que eliminam a necessidade (casa ocupada/demolida,
// cidadão que já não está em trânsito, rua interrompida) cancelam o veículo.
// ---------------------------------------------------------------------------

export type TripPurpose = "OCCUPY" | "WORK" | "HOME"

export interface TrafficCar {
  id: string
  key: string
  purpose: TripPurpose
  path: Coord[]
  /** Índice do trecho atual (path[segment] → path[segment + 1]). */
  segment: number
  /** 0..1 dentro do trecho atual. */
  progress: number
  citizenId: string | null
  homeBuildingId: string | null
  workplaceId: string | null
  /** Casa de destino da mudança (OCCUPY). */
  houseX: number | null
  houseZ: number | null
}

/** Chegada a ser registrada pelo servidor (uma por chave). */
export interface TripCompletion {
  key: string
  purpose: TripPurpose
  citizenId?: string
  x?: number
  z?: number
}

export interface TrafficInputs {
  buildings: Building[]
  citizens: Citizen[]
  timeStage: "DAY" | "NIGHT"
  /** Simulação pausada: nada nasce, nada anda, nada é enviado. */
  paused: boolean
  /** Multiplicador da simulação (cenário); cidade oficial = 1. */
  speed: number
}

/** Resultado do envio de um lote, por chave. */
export interface TripDelivery {
  /** Chaves que o servidor efetivamente processou (aceitas OU recusadas). */
  delivered: string[]
  /** Estado autoritativo após o lote (null se nada foi entregue). */
  buildings: Building[] | null
  citizens: Citizen[] | null
}

export interface TrafficStats {
  cars: number
  queued: number
  inFlight: number
  coolingDown: number
  spawned: number
  completed: number
  rejected: number
  cancelled: number
}

export const TRAFFIC_LIMITS = {
  MAX_CARS: 20,
  /** Tiles por segundo real na velocidade 1×. */
  BASE_TILES_PER_SECOND: 2.4,
  MIN_SPEED_FACTOR: 0.5,
  MAX_SPEED_FACTOR: 10,
  /** Itens por lote enviado ao servidor. */
  MAX_BATCH: 20,
  /** Espera após a 1ª recusa; dobra a cada nova recusa da mesma chave. */
  RETRY_BASE_MS: 10_000,
  RETRY_MAX_MS: 10 * 60_000,
  /** Falhas de ENTREGA seguidas (rede, limite) antes de tratar como recusa. */
  MAX_DELIVERY_FAILURES: 3,
} as const

export function tripKey(purpose: TripPurpose, id: string): string {
  return purpose === "OCCUPY" ? `occupy:${id}` : purpose === "WORK" ? `work:${id}` : `home:${id}`
}

/** Velocidade dos veículos acompanha a da simulação, com limites visuais. */
export function speedFactor(speed: number): number {
  if (!Number.isFinite(speed) || speed <= 0) return 1
  return Math.min(TRAFFIC_LIMITS.MAX_SPEED_FACTOR, Math.max(TRAFFIC_LIMITS.MIN_SPEED_FACTOR, speed))
}

/**
 * Avança um veículo `distance` tiles ao longo do caminho (pode atravessar
 * vários trechos num único quadro). Puro: devolve o novo estado.
 */
export function advanceAlongPath(
  car: Pick<TrafficCar, "path" | "segment" | "progress">,
  distance: number,
): { segment: number; progress: number; arrived: boolean } {
  const last = car.path.length - 1
  if (last <= 0) return { segment: 0, progress: 0, arrived: true }
  let segment = car.segment
  let progress = car.progress
  let remaining = Math.max(0, distance)
  while (segment < last) {
    const from = car.path[segment]
    const to = car.path[segment + 1]
    const length = Math.hypot(to.x - from.x, to.z - from.z) || 1
    const left = (1 - progress) * length
    if (remaining < left) {
      progress += remaining / length
      return { segment, progress, arrived: false }
    }
    remaining -= left
    segment += 1
    progress = 0
  }
  return { segment: last, progress: 0, arrived: true }
}

/** Posição (em tiles, interpolada) e direção do veículo. */
export function carPose(car: Pick<TrafficCar, "path" | "segment" | "progress">): { x: number; z: number; heading: number; from: Coord; to: Coord } {
  const last = car.path.length - 1
  const from = car.path[Math.min(car.segment, last)] ?? { x: 0, z: 0 }
  const to = car.path[Math.min(car.segment + 1, last)] ?? from
  return {
    x: from.x + (to.x - from.x) * car.progress,
    z: from.z + (to.z - from.z) * car.progress,
    heading: Math.atan2(to.x - from.x, to.z - from.z),
    from,
    to,
  }
}

interface Candidates {
  spawns: SpawnPoint[]
  houses: Map<string, VacantHouse>
  work: Map<string, WorkTripRoute>
  home: Map<string, WorkTripRoute>
  roads: Set<string>
}

const EMPTY_INPUTS: TrafficInputs = { buildings: [], citizens: [], timeStage: "DAY", paused: true, speed: 1 }

export class TrafficController {
  private inputs: TrafficInputs = EMPTY_INPUTS
  private candidates: Candidates = { spawns: [], houses: new Map(), work: new Map(), home: new Map(), roads: new Set() }
  private readonly cars = new Map<string, TrafficCar>()
  private readonly activeKeys = new Map<string, string>()
  private queued: TripCompletion[] = []
  private readonly inFlight = new Map<string, TripCompletion>()
  private readonly cooldown = new Map<string, { until: number; attempts: number }>()
  private readonly deliveryFailures = new Map<string, number>()
  private seq = 0
  private counters = { spawned: 0, completed: 0, rejected: 0, cancelled: 0 }
  /** Incrementa sempre que a lista de veículos muda (para re-renderizar). */
  version = 0

  constructor(private readonly options: { random?: () => number; maxCars?: number } = {}) {}

  private random() {
    return (this.options.random ?? Math.random)()
  }

  get maxCars() {
    return this.options.maxCars ?? TRAFFIC_LIMITS.MAX_CARS
  }

  get paused() {
    return this.inputs.paused
  }

  get tilesPerSecond() {
    return TRAFFIC_LIMITS.BASE_TILES_PER_SECOND * speedFactor(this.inputs.speed)
  }

  listCars(): TrafficCar[] {
    return [...this.cars.values()]
  }

  getCar(id: string): TrafficCar | undefined {
    return this.cars.get(id)
  }

  stats(now: number = Date.now()): TrafficStats {
    let coolingDown = 0
    for (const entry of this.cooldown.values()) if (entry.until > now) coolingDown += 1
    return { cars: this.cars.size, queued: this.queued.length, inFlight: this.inFlight.size, coolingDown, ...this.counters }
  }

  /** A chave tem veículo ativo, chegada pendente ou espera após recusa? */
  isBusy(key: string, now: number = Date.now()): boolean {
    if (this.activeKeys.has(key) || this.inFlight.has(key)) return true
    if (this.queued.some((item) => item.key === key)) return true
    const wait = this.cooldown.get(key)
    return Boolean(wait && wait.until > now)
  }

  // -------------------------------------------------------------------------
  // Estado autoritativo
  // -------------------------------------------------------------------------
  setInputs(next: TrafficInputs): void {
    const previous = this.inputs
    this.inputs = next
    if (previous.buildings !== next.buildings || previous.citizens !== next.citizens) {
      this.candidates = {
        spawns: findSpawnPoints(next.buildings),
        houses: new Map(findImmigrationTargets(next.buildings).map((h) => [h.buildingId, h])),
        work: new Map(findWorkTripRoutes(next.buildings, next.citizens).map((r) => [r.citizenId, r])),
        home: new Map(findReturnTripRoutes(next.buildings, next.citizens).map((r) => [r.citizenId, r])),
        roads: createRoadSet(next.buildings),
      }
      this.reconcile(next)
    }
  }

  /** A necessidade que originou a chave ainda existe no estado informado? */
  private needStillExists(item: { purpose: TripPurpose; key: string }, buildings: Building[], citizens: Citizen[]): boolean {
    const id = item.key.slice(item.key.indexOf(":") + 1)
    if (item.purpose === "OCCUPY") {
      const building = buildings.find((b) => b.id === id)
      return Boolean(building && !building.occupied && !building.closed)
    }
    const citizen = citizens.find((c) => c.id === id)
    if (!citizen) return false
    return item.purpose === "WORK" ? citizen.workState === "TO_WORK" : citizen.workState === "TO_HOME"
  }

  private reconcile(next: TrafficInputs) {
    const { buildings, citizens } = next
    // Chegadas já refletidas no estado (ou cuja necessidade sumiu) saem da fila.
    this.queued = this.queued.filter((item) => {
      if (this.needStillExists(item, buildings, citizens)) return true
      this.counters.completed += 1
      return false
    })
    // Veículos cuja necessidade/rota deixou de existir são cancelados.
    for (const car of [...this.cars.values()]) {
      const routeId = car.key.slice(car.key.indexOf(":") + 1)
      const stillWanted =
        car.purpose === "OCCUPY" ? this.candidates.houses.has(routeId)
          : car.purpose === "WORK" ? this.candidates.work.has(routeId)
            : this.candidates.home.has(routeId)
      const pathOpen = car.path.every((p) => this.candidates.roads.has(`${p.x}:${p.z}`))
      if (!stillWanted || !pathOpen) this.removeCar(car, "cancelled")
    }
    // Contadores de falha de entrega só existem para chaves ainda pendentes.
    for (const key of [...this.deliveryFailures.keys()]) {
      if (!this.inFlight.has(key) && !this.queued.some((item) => item.key === key)) this.deliveryFailures.delete(key)
    }
    // Esperas de chaves que não existem mais não ficam acumuladas.
    for (const key of [...this.cooldown.keys()]) {
      const purpose: TripPurpose = key.startsWith("occupy:") ? "OCCUPY" : key.startsWith("work:") ? "WORK" : "HOME"
      if (!this.needStillExists({ purpose, key }, buildings, citizens)) this.cooldown.delete(key)
    }
  }

  private removeCar(car: TrafficCar, reason: "arrived" | "cancelled") {
    this.cars.delete(car.id)
    if (this.activeKeys.get(car.key) === car.id) this.activeKeys.delete(car.key)
    if (reason === "cancelled") this.counters.cancelled += 1
    this.version += 1
  }

  // -------------------------------------------------------------------------
  // Geração (no máximo um veículo por chave)
  // -------------------------------------------------------------------------
  trySpawn(now: number = Date.now()): TrafficCar | null {
    if (this.inputs.paused) return null
    if (this.cars.size >= this.maxCars) return null

    // 1) Novo morador chegando pela borda (só onde há rodovia de borda).
    const occupy = this.spawnImmigrant(now)
    if (occupy) return occupy

    // 2) Deslocamentos casa↔trabalho. O estágio do dia só define a ORDEM: o
    // motor mantém quem ainda está TO_WORK após as 18:00 (e TO_HOME após as
    // 06:00) terminando a viagem atual (updateCitizenWorkStates), então todo
    // cidadão em trânsito precisa de veículo — antes, só a finalidade do
    // estágio era atendida e essas viagens nunca terminavam.
    const order: Array<"WORK" | "HOME"> = this.inputs.timeStage === "NIGHT" ? ["HOME", "WORK"] : ["WORK", "HOME"]
    for (const purpose of order) {
      const car = this.spawnCommute(purpose, now)
      if (car) return car
    }
    return null
  }

  private spawnCommute(purpose: "WORK" | "HOME", now: number): TrafficCar | null {
    const routes = purpose === "HOME" ? this.candidates.home : this.candidates.work
    const available = [...routes.values()].filter((route) => !this.isBusy(tripKey(purpose, route.citizenId), now))
    if (available.length === 0) return null
    const route = available[Math.floor(this.random() * available.length)]
    return this.addCar({
      key: tripKey(purpose, route.citizenId),
      purpose,
      path: route.path.map(({ x, z }) => ({ x, z })),
      citizenId: route.citizenId,
      homeBuildingId: route.buildingId,
      workplaceId: route.workplaceId,
      houseX: null,
      houseZ: null,
    })
  }

  private spawnImmigrant(now: number): TrafficCar | null {
    const spawns = this.candidates.spawns
    if (spawns.length === 0) return null
    const houses = [...this.candidates.houses.values()].filter((house) => !this.isBusy(tripKey("OCCUPY", house.buildingId), now))
    if (houses.length === 0) return null
    const house = houses[Math.floor(this.random() * houses.length)]
    const start = Math.floor(this.random() * spawns.length)
    for (let i = 0; i < spawns.length; i += 1) {
      const spawn = spawns[(start + i) % spawns.length]
      const path = findRoadPath(spawn.intoX, spawn.intoZ, house.roadX, house.roadZ, this.inputs.buildings)
      if (!path || path.length === 0) continue
      return this.addCar({
        key: tripKey("OCCUPY", house.buildingId),
        purpose: "OCCUPY",
        path: [{ x: spawn.x, z: spawn.z }, ...path],
        citizenId: null,
        homeBuildingId: house.buildingId,
        workplaceId: null,
        houseX: house.x,
        houseZ: house.z,
      })
    }
    return null
  }

  private addCar(input: Omit<TrafficCar, "id" | "segment" | "progress">): TrafficCar {
    this.seq += 1
    const car: TrafficCar = { ...input, id: `car_${this.seq}`, segment: 0, progress: 0 }
    this.cars.set(car.id, car)
    this.activeKeys.set(car.key, car.id)
    this.counters.spawned += 1
    this.version += 1
    return car
  }

  // -------------------------------------------------------------------------
  // Movimento
  // -------------------------------------------------------------------------
  /** Avança todos os veículos; devolve as chegadas deste passo. */
  step(deltaSeconds: number): TripCompletion[] {
    if (this.inputs.paused || deltaSeconds <= 0) return []
    const distance = this.tilesPerSecond * deltaSeconds
    const arrivals: TripCompletion[] = []
    for (const car of [...this.cars.values()]) {
      const next = advanceAlongPath(car, distance)
      car.segment = next.segment
      car.progress = next.progress
      if (!next.arrived) continue
      this.removeCar(car, "arrived")
      const completion: TripCompletion =
        car.purpose === "OCCUPY"
          ? { key: car.key, purpose: car.purpose, x: car.houseX ?? undefined, z: car.houseZ ?? undefined }
          : { key: car.key, purpose: car.purpose, citizenId: car.citizenId ?? undefined }
      this.queued.push(completion)
      arrivals.push(completion)
    }
    return arrivals
  }

  // -------------------------------------------------------------------------
  // Confirmação (lote)
  // -------------------------------------------------------------------------
  /** Próximo lote a enviar; pausado = nada sai. */
  drainCompletions(max: number = TRAFFIC_LIMITS.MAX_BATCH): TripCompletion[] {
    if (this.inputs.paused || this.queued.length === 0) return []
    const batch = this.queued.slice(0, max)
    this.queued = this.queued.slice(batch.length)
    for (const item of batch) this.inFlight.set(item.key, item)
    return batch
  }

  /**
   * Resultado do envio. Itens não entregues (rede, limite, pausa) voltam para
   * a fila. Itens entregues são conferidos no ESTADO devolvido: necessidade
   * atendida = concluído; ainda pendente = recusado → espera crescente.
   */
  confirm(batch: TripCompletion[], delivery: TripDelivery, now: number = Date.now()): { completed: string[]; rejected: string[]; requeued: string[] } {
    const delivered = new Set(delivery.delivered)
    const out = { completed: [] as string[], rejected: [] as string[], requeued: [] as string[] }
    for (const item of batch) {
      this.inFlight.delete(item.key)
      if (!delivered.has(item.key) || !delivery.buildings || !delivery.citizens) {
        const failures = (this.deliveryFailures.get(item.key) ?? 0) + 1
        if (failures < TRAFFIC_LIMITS.MAX_DELIVERY_FAILURES) {
          this.deliveryFailures.set(item.key, failures)
          this.queued.push(item)
          out.requeued.push(item.key)
          continue
        }
        // Falha persistente de entrega: mesma espera de uma recusa.
        this.deliveryFailures.delete(item.key)
        this.applyCooldown(item.key, now)
        out.rejected.push(item.key)
        continue
      }
      this.deliveryFailures.delete(item.key)
      if (!this.needStillExists(item, delivery.buildings, delivery.citizens)) {
        this.cooldown.delete(item.key)
        this.counters.completed += 1
        out.completed.push(item.key)
        continue
      }
      this.applyCooldown(item.key, now)
      out.rejected.push(item.key)
    }
    return out
  }

  private applyCooldown(key: string, now: number) {
    const attempts = (this.cooldown.get(key)?.attempts ?? 0) + 1
    const wait = Math.min(TRAFFIC_LIMITS.RETRY_MAX_MS, TRAFFIC_LIMITS.RETRY_BASE_MS * 2 ** (attempts - 1))
    this.cooldown.set(key, { until: now + wait, attempts })
    this.counters.rejected += 1
  }

  /** Espera atual de uma chave (para diagnóstico e testes). */
  cooldownOf(key: string): { until: number; attempts: number } | null {
    return this.cooldown.get(key) ?? null
  }

  /** Descarta tudo (troca de fonte: cidade oficial ↔ cenário). */
  reset() {
    this.cars.clear()
    this.activeKeys.clear()
    this.queued = []
    this.inFlight.clear()
    this.cooldown.clear()
    this.deliveryFailures.clear()
    this.version += 1
  }
}
