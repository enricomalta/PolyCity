import { describe, expect, it } from "vitest"
import type { Building, Citizen } from "@/types/city"
import {
  TRAFFIC_LIMITS,
  TrafficController,
  advanceAlongPath,
  speedFactor,
  tripKey,
  type TrafficInputs,
  type TripCompletion,
} from "@/lib/game/trafficController"
import { findImmigrationTargets, findReturnTripRoutes, findWorkTripRoutes } from "@/lib/game/traffic"
import { DISCONNECTED_ROAD, building, citizen, familyTownBuildings, roadLine } from "../fixtures/cities"

// Sprint 02.1 (prompt 17) — ciclo de vida dos deslocamentos. Estes testes usam
// o controlador REAL (o mesmo do TrafficSystem) com as rotas reais de
// lib/game/traffic.ts; nada é simulado além do relógio passado por parâmetro.

const T = 1_000_000

/** Rede interna: casa (5,5), rua (5,6)→(8,6), loja (8,7). Nenhum contato com a borda. */
function internalTown(): Building[] {
  return [building("HOUSE", 5, 5, { occupied: true }), ...roadLine([5, 6], [8, 6]), building("SHOP", 8, 7)]
}

function worker(workState: Citizen["workState"], id = "c1", home = "fx_house_5_5", work = "fx_shop_8_7"): Citizen {
  return citizen(id, home, { employed: true, workplaceBuildingId: work, workState })
}

function inputs(over: Partial<TrafficInputs>): TrafficInputs {
  return { buildings: internalTown(), citizens: [], timeStage: "DAY", paused: false, speed: 1, ...over }
}

/** Avança até todos os carros chegarem (passos de 0,1 s). */
function runUntilArrived(ctrl: TrafficController, maxSeconds = 60): TripCompletion[] {
  const arrivals: TripCompletion[] = []
  for (let t = 0; t < maxSeconds * 10 && ctrl.listCars().length > 0; t++) arrivals.push(...ctrl.step(0.1))
  return arrivals
}

describe("CID-T — rotas internas e redes desconexas", () => {
  it("CID-T-01: casa↔trabalho numa rede interna SEM ligação com a borda gera rota de ida e de volta", () => {
    const buildings = internalTown()
    const work = findWorkTripRoutes(buildings, [worker("TO_WORK")])
    const home = findReturnTripRoutes(buildings, [worker("TO_HOME")])
    expect(work).toHaveLength(1)
    expect(home).toHaveLength(1)
    expect(work[0].path[0]).toEqual({ x: 5, z: 6 })
    expect(work[0].path.at(-1)).toEqual({ x: 8, z: 6 })
    expect(home[0].path[0]).toEqual({ x: 8, z: 6 })
    // Imigração continua exigindo borda: a casa vaga interna não recebe mudança.
    const vacant = [building("HOUSE", 6, 5), ...buildings]
    expect(findImmigrationTargets(vacant)).toHaveLength(0)
  })

  it("CID-T-02: nenhuma viagem entre redes desconectadas", () => {
    // Casa na rede (5,6)-(8,6); trabalho ao lado da rede isolada (20,20)-(22,20).
    const buildings = [building("HOUSE", 5, 5, { occupied: true }), ...roadLine([5, 6], [8, 6]), ...DISCONNECTED_ROAD(), building("SHOP", 21, 21)]
    const c = worker("TO_WORK", "c1", "fx_house_5_5", "fx_shop_21_21")
    expect(findWorkTripRoutes(buildings, [c])).toHaveLength(0)
    expect(findReturnTripRoutes(buildings, [{ ...c, workState: "TO_HOME" }])).toHaveLength(0)
    const ctrl = new TrafficController({ random: () => 0 })
    ctrl.setInputs(inputs({ buildings, citizens: [c] }))
    expect(ctrl.trySpawn(T)).toBeNull()
  })

  it("CID-T-03: imigração exige borda E redes de energia/esgoto (não manda caminhão a casa sem infraestrutura)", () => {
    expect(findImmigrationTargets(familyTownBuildings())).toHaveLength(1)
    expect(findImmigrationTargets(familyTownBuildings({ withUtilities: false }))).toHaveLength(0)
  })
})

describe("CID-T — ciclo de vida (sem duplicação, sem respawn infinito)", () => {
  it("CID-T-04: um único veículo por cidadão+finalidade, mesmo com muitas tentativas", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")] }))
    expect(ctrl.trySpawn(T)?.key).toBe(tripKey("WORK", "c1"))
    for (let i = 0; i < 50; i++) expect(ctrl.trySpawn(T + i * 1000)).toBeNull()
    expect(ctrl.listCars()).toHaveLength(1)
  })

  it("CID-T-05: ida concluída → chave liberada; o cidadão em WORK não gera novo carro", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    const citizens = [worker("TO_WORK")]
    ctrl.setInputs(inputs({ citizens }))
    ctrl.trySpawn(T)
    const arrivals = runUntilArrived(ctrl)
    expect(arrivals).toEqual([{ key: "work:c1", purpose: "WORK", citizenId: "c1" }])
    // Chegou mas ainda não confirmou: a chave continua ocupada (sem carro novo).
    expect(ctrl.trySpawn(T)).toBeNull()
    const batch = ctrl.drainCompletions()
    expect(batch).toHaveLength(1)
    const after = [worker("WORK")]
    const res = ctrl.confirm(batch, { delivered: ["work:c1"], buildings: internalTown(), citizens: after }, T)
    expect(res.completed).toEqual(["work:c1"])
    ctrl.setInputs(inputs({ citizens: after }))
    expect(ctrl.trySpawn(T + 1)).toBeNull()
    expect(ctrl.stats(T)).toMatchObject({ cars: 0, queued: 0, inFlight: 0, coolingDown: 0, spawned: 1, completed: 1, rejected: 0 })
  })

  it("CID-T-06: chegada RECUSADA não vira respawn a cada 1–2 s — espera crescente até o teto", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    const citizens = [worker("TO_WORK")]
    ctrl.setInputs(inputs({ citizens }))
    let now = T
    const waits: number[] = []
    for (let attempt = 0; attempt < 8; attempt++) {
      expect(ctrl.trySpawn(now)).not.toBeNull()
      runUntilArrived(ctrl)
      const batch = ctrl.drainCompletions()
      ctrl.confirm(batch, { delivered: batch.map((b) => b.key), buildings: internalTown(), citizens }, now)
      const wait = ctrl.cooldownOf("work:c1")!
      waits.push(wait.until - now)
      // Durante a espera, nenhuma tentativa (simula o agendador a cada 1 s).
      for (let s = 1; s < wait.until - now; s += 1000) expect(ctrl.trySpawn(now + s)).toBeNull()
      now = wait.until
    }
    expect(waits).toEqual([10_000, 20_000, 40_000, 80_000, 160_000, 320_000, 600_000, 600_000])
    expect(ctrl.stats(now).spawned).toBe(8)
  })

  it("CID-T-07: falha de ENTREGA (rede/limite) recoloca na fila até 3 vezes, depois vira espera", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")] }))
    ctrl.trySpawn(T)
    runUntilArrived(ctrl)
    for (let i = 0; i < TRAFFIC_LIMITS.MAX_DELIVERY_FAILURES - 1; i++) {
      const batch = ctrl.drainCompletions()
      expect(ctrl.confirm(batch, { delivered: [], buildings: null, citizens: null }, T).requeued).toEqual(["work:c1"])
    }
    const batch = ctrl.drainCompletions()
    expect(ctrl.confirm(batch, { delivered: [], buildings: null, citizens: null }, T).rejected).toEqual(["work:c1"])
    expect(ctrl.stats(T)).toMatchObject({ queued: 0, inFlight: 0, coolingDown: 1 })
  })

  it("CID-T-08: mudança de estado que elimina a necessidade cancela o carro (sem vazamento)", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")] }))
    ctrl.trySpawn(T)
    ctrl.step(0.2)
    // O servidor já registrou a chegada (ex.: sincronização de estágio).
    ctrl.setInputs(inputs({ citizens: [worker("WORK")] }))
    expect(ctrl.listCars()).toHaveLength(0)
    expect(ctrl.stats(T).cancelled).toBe(1)
  })

  it("CID-T-09: rua interrompida no meio do trajeto cancela o carro; destino demolido idem", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")] }))
    ctrl.trySpawn(T)
    const closed = internalTown().map((b) => (b.x === 6 && b.z === 6 ? { ...b, closed: true } : b))
    ctrl.setInputs(inputs({ buildings: closed, citizens: [worker("TO_WORK")] }))
    expect(ctrl.listCars()).toHaveLength(0)
    expect(ctrl.trySpawn(T)).toBeNull() // sem rota → sem carro

    const ctrl2 = new TrafficController({ random: () => 0 })
    ctrl2.setInputs(inputs({ citizens: [worker("TO_WORK")] }))
    ctrl2.trySpawn(T)
    ctrl2.setInputs(inputs({ buildings: internalTown().filter((b) => b.type !== "SHOP"), citizens: [worker("TO_WORK")] }))
    expect(ctrl2.listCars()).toHaveLength(0)
  })

  it("CID-T-10: mudança — casa ocupada após a chegada encerra o ciclo; casa ainda vaga entra em espera", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    const town = familyTownBuildings()
    ctrl.setInputs(inputs({ buildings: town }))
    const car = ctrl.trySpawn(T)!
    expect(car.purpose).toBe("OCCUPY")
    expect(car.path[0]).toEqual({ x: 0, z: 10 })
    runUntilArrived(ctrl)
    const batch = ctrl.drainCompletions()
    expect(batch).toEqual([{ key: "occupy:fx_house_5_11", purpose: "OCCUPY", x: 5, z: 11 }])
    // Recusa (casa continua vaga): espera, sem novo caminhão imediato.
    ctrl.confirm(batch, { delivered: [batch[0].key], buildings: town, citizens: [] }, T)
    expect(ctrl.trySpawn(T + 1500)).toBeNull()
    // Depois da espera, nova tentativa; desta vez o servidor ocupa a casa.
    expect(ctrl.trySpawn(T + 10_000)).not.toBeNull()
    runUntilArrived(ctrl)
    const second = ctrl.drainCompletions()
    const occupied = town.map((b) => (b.id === "fx_house_5_11" ? { ...b, occupied: true } : b))
    expect(ctrl.confirm(second, { delivered: [second[0].key], buildings: occupied, citizens: [] }, T + 20_000).completed).toHaveLength(1)
    ctrl.setInputs(inputs({ buildings: occupied }))
    for (let i = 0; i < 20; i++) expect(ctrl.trySpawn(T + 30_000 + i * 1000)).toBeNull()
  })

  it("CID-T-17: quem ainda está TO_WORK após as 18:00 (ou TO_HOME após as 06:00) também recebe veículo", () => {
    const night = new TrafficController({ random: () => 0 })
    night.setInputs(inputs({ citizens: [worker("TO_WORK")], timeStage: "NIGHT" }))
    expect(night.trySpawn(T)?.key).toBe("work:c1")
    const day = new TrafficController({ random: () => 0 })
    day.setInputs(inputs({ citizens: [worker("TO_HOME")], timeStage: "DAY" }))
    expect(day.trySpawn(T)?.key).toBe("home:c1")
    // Estágio define a prioridade: à noite, retorno antes da ida atrasada.
    const both = new TrafficController({ random: () => 0 })
    both.setInputs(inputs({ citizens: [worker("TO_WORK", "late"), worker("TO_HOME", "back")], timeStage: "NIGHT" }))
    expect(both.trySpawn(T)?.key).toBe("home:back")
    expect(both.trySpawn(T)?.key).toBe("work:late")
  })

  it("CID-T-11: limite global de veículos e nenhuma entidade acumulada após 1000 ciclos", () => {
    const town = internalTown()
    const houses = Array.from({ length: 30 }, (_, i) => building("HOUSE", 10 + (i % 15), i < 15 ? 3 : 5, { occupied: true }))
    const roads = roadLine([10, 4], [24, 4])
    const buildings = [...town, ...houses, ...roads, building("FACTORY", 9, 4)]
    const workers = houses.map((h, i) => worker("TO_WORK", `w${i}`, h.id, "fx_factory_9_4"))
    const ctrl = new TrafficController({ random: () => 0.5 })
    let state = workers
    ctrl.setInputs(inputs({ buildings, citizens: state }))
    for (let i = 0; i < 100; i++) ctrl.trySpawn(T)
    expect(ctrl.listCars().length).toBe(TRAFFIC_LIMITS.MAX_CARS)
    let now = T
    for (let cycle = 0; cycle < 1000 && ctrl.stats(now).completed < workers.length; cycle++) {
      ctrl.trySpawn(now)
      ctrl.step(0.5)
      const batch = ctrl.drainCompletions()
      if (batch.length) {
        const done = new Set(batch.map((b) => b.citizenId))
        state = state.map((c) => (done.has(c.id) ? { ...c, workState: "WORK" as const } : c))
        ctrl.confirm(batch, { delivered: batch.map((b) => b.key), buildings, citizens: state }, now)
        ctrl.setInputs(inputs({ buildings, citizens: state }))
      }
      now += 500
    }
    expect(ctrl.stats(now)).toMatchObject({ cars: 0, queued: 0, inFlight: 0, coolingDown: 0, completed: 30, spawned: 30, rejected: 0 })
  })
})

describe("CID-T — pausa e velocidade", () => {
  it("CID-T-12: pausado — nada nasce, carros em movimento congelam, nada é enviado; retomar continua do mesmo ponto", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")] }))
    const car = ctrl.trySpawn(T)!
    ctrl.step(0.5)
    const frozen = { segment: car.segment, progress: car.progress }
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")], paused: true }))
    expect(ctrl.listCars()).toHaveLength(1) // pausa não apaga o carro
    for (let i = 0; i < 100; i++) expect(ctrl.step(0.1)).toEqual([])
    expect({ segment: car.segment, progress: car.progress }).toEqual(frozen)
    expect(ctrl.trySpawn(T + 5000)).toBeNull()
    runUntilArrived(ctrl, 1) // nada anda
    expect(ctrl.drainCompletions()).toEqual([])
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")], paused: false }))
    expect(runUntilArrived(ctrl)).toHaveLength(1)
    expect(ctrl.drainCompletions()).toHaveLength(1)
  })

  it("CID-T-13: chegadas na fila durante a pausa só saem após retomar", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")] }))
    ctrl.trySpawn(T)
    runUntilArrived(ctrl)
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")], paused: true }))
    expect(ctrl.drainCompletions()).toEqual([])
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")], paused: false }))
    expect(ctrl.drainCompletions()).toHaveLength(1)
  })

  it("CID-T-14: velocidade dos veículos acompanha a simulação (limitada a 0,5×–10×)", () => {
    expect(speedFactor(0.5)).toBe(0.5)
    expect(speedFactor(2)).toBe(2)
    expect(speedFactor(60)).toBe(10)
    expect(speedFactor(Number.NaN)).toBe(1)
    const timeToArrive = (speed: number) => {
      const ctrl = new TrafficController({ random: () => 0 })
      ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")], speed }))
      ctrl.trySpawn(T)
      let steps = 0
      while (ctrl.listCars().length && steps < 10_000) {
        ctrl.step(0.01)
        steps++
      }
      return steps
    }
    const slow = timeToArrive(1)
    const fast = timeToArrive(5)
    expect(slow / fast).toBeGreaterThan(4.5)
    expect(slow / fast).toBeLessThan(5.5)
  })

  it("CID-T-15: advanceAlongPath atravessa vários trechos num quadro e para no fim", () => {
    const path = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 2, z: 0 }, { x: 3, z: 0 }]
    expect(advanceAlongPath({ path, segment: 0, progress: 0 }, 1.5)).toEqual({ segment: 1, progress: 0.5, arrived: false })
    expect(advanceAlongPath({ path, segment: 0, progress: 0 }, 99)).toEqual({ segment: 3, progress: 0, arrived: true })
  })

  it("CID-T-16: reset descarta carros, filas e esperas (troca oficial ↔ cenário)", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    ctrl.setInputs(inputs({ citizens: [worker("TO_WORK")] }))
    ctrl.trySpawn(T)
    ctrl.reset()
    expect(ctrl.stats(T)).toMatchObject({ cars: 0, queued: 0, inFlight: 0, coolingDown: 0 })
  })
})
