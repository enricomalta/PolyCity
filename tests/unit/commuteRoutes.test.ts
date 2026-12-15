import { describe, expect, it } from "vitest"
import type { Building, Citizen } from "@/types/city"
import { resolveCommuteStates, updateCitizenWorkStates, type CommuteRoutes } from "@/lib/game/citizens"
import { commuteInfrastructureSignature, createCommuteRoutes, findReturnTripRoutes, findWorkTripRoutes } from "@/lib/game/traffic"
import { TrafficController } from "@/lib/game/trafficController"
import { checkIntegrity } from "@/lib/debug/invariants"
import { building, citizen, roadLine } from "../fixtures/cities"

// Matriz: cidadãos sem rota (CID-R-xx) — Sprint 02.1, prompt 18 (decisão 2).
// Regras puras de lib/game/citizens.ts (resolveCommuteStates) e a verificação
// de rota de lib/game/traffic.ts (createCommuteRoutes), que é a MESMA usada
// pelo cliente para gerar veículos.

const DAY = 1
const NIGHT = 0

/** Casa (5,5), rua (5,6)→(8,6), loja (8,7): rota interna existe. */
function connectedTown(): Building[] {
  return [building("HOUSE", 5, 5, { occupied: true }), ...roadLine([5, 6], [8, 6]), building("SHOP", 8, 7)]
}

/** Mesma cidade sem o trecho (7,6): casa e loja em malhas separadas. */
function brokenTown(): Building[] {
  return connectedTown().filter((b) => !(b.type === "ROAD" && b.x === 7 && b.z === 6))
}

function worker(workState: Citizen["workState"], id = "c1"): Citizen {
  return citizen(id, "fx_house_5_5", { employed: true, workplaceBuildingId: "fx_shop_8_7", workState })
}

const never: CommuteRoutes = { canCommute: () => false }
const always: CommuteRoutes = { canCommute: () => true }

describe("CID-R — cidadãos sem rota", () => {
  it("CID-R-01: sem rota a viagem não começa e o cidadão fica na ORIGEM (sem chegada fictícia); emprego e lista preservados", () => {
    const citizens = [worker("TO_WORK", "a"), worker("TO_HOME", "b"), worker("WORK", "c"), worker("HOME", "d")]
    for (const stage of [DAY, NIGHT]) {
      const next = resolveCommuteStates(citizens, stage, never, { retry: true })
      expect(next.map((c) => c.workState)).toEqual(["HOME", "WORK", "WORK", "HOME"])
      expect(next).toHaveLength(citizens.length)
      for (const [i, c] of next.entries()) {
        expect(c.employed).toBe(true)
        expect(c.workplaceBuildingId).toBe(citizens[i].workplaceBuildingId)
        expect(c.homeBuildingId).toBe(citizens[i].homeBuildingId)
      }
    }
  })

  it("CID-R-02: com rota nada muda sem nova tentativa; com nova tentativa o estágio decide (dia: casa → trabalho; noite: trabalho → casa)", () => {
    const citizens = [worker("TO_WORK", "a"), worker("TO_HOME", "b"), worker("WORK", "c"), worker("HOME", "d")]
    // Sem mudança: devolve o MESMO array (o servidor não grava nada).
    expect(resolveCommuteStates(citizens, DAY, always, { retry: false })).toBe(citizens)
    expect(resolveCommuteStates(citizens, DAY, always, { retry: true }).map((c) => c.workState)).toEqual(["TO_WORK", "TO_HOME", "WORK", "TO_WORK"])
    expect(resolveCommuteStates(citizens, NIGHT, always, { retry: true }).map((c) => c.workState)).toEqual(["TO_WORK", "TO_HOME", "TO_HOME", "HOME"])
    // Desempregados, crianças e idosos não são tocados.
    const others = [citizen("u", "fx_house_5_5", { workState: "TO_WORK" }), citizen("k", "fx_house_5_5", { lifeStage: "CHILD", age: 8, workState: "TO_HOME" })]
    expect(resolveCommuteStates(others, DAY, never, { retry: true })).toBe(others)
  })

  it("CID-R-03: transição de estágio com rotas — de dia só sai quem tem rota; à noite TO_WORK sem rota volta a HOME e nunca fica em trânsito", () => {
    const routes = createCommuteRoutes(brokenTown())
    const ok = createCommuteRoutes(connectedTown())
    expect(updateCitizenWorkStates([worker("HOME")], DAY, routes)[0].workState).toBe("HOME")
    expect(updateCitizenWorkStates([worker("HOME")], DAY, ok)[0].workState).toBe("TO_WORK")
    expect(updateCitizenWorkStates([worker("TO_WORK")], NIGHT, routes)[0].workState).toBe("HOME")
    expect(updateCitizenWorkStates([worker("WORK")], NIGHT, routes)[0].workState).toBe("WORK")
    expect(updateCitizenWorkStates([worker("WORK")], NIGHT, ok)[0].workState).toBe("TO_HOME")
    // Sem `routes`: regra original intacta (compatibilidade).
    expect(updateCitizenWorkStates([worker("HOME")], DAY)[0].workState).toBe("TO_WORK")
    expect(updateCitizenWorkStates([worker("TO_WORK")], NIGHT)[0].workState).toBe("TO_WORK")
    // Vários dias seguidos sem rota: nunca TO_WORK / TO_HOME.
    let list = [worker("TO_WORK", "a"), worker("TO_HOME", "b"), worker("HOME", "c"), worker("WORK", "d")]
    for (let day = 0; day < 6; day++) {
      list = updateCitizenWorkStates(list, day % 2 === 0 ? NIGHT : DAY, routes)
      expect(list.some((c) => c.workState === "TO_WORK" || c.workState === "TO_HOME")).toBe(false)
    }
  })

  it("CID-R-04: o servidor e o cliente concordam — canCommute ⇔ existe veículo possível (findWorkTripRoutes / findReturnTripRoutes)", () => {
    const towns: Building[][] = [
      connectedTown(),
      brokenTown(),
      connectedTown().map((b) => (b.type === "SHOP" ? { ...b, closed: true } : b)),
      connectedTown().map((b) => (b.type === "HOUSE" ? { ...b, closed: true } : b)),
      connectedTown().map((b) => (b.type === "ROAD" && b.x === 6 ? { ...b, roadCondition: "CLOSED" as const } : b)),
      connectedTown().filter((b) => b.type !== "HOUSE"), // casa demolida (órfão)
    ]
    for (const town of towns) {
      const routes = createCommuteRoutes(town)
      const toWork = worker("TO_WORK")
      const toHome = worker("TO_HOME")
      expect(routes.canCommute(toWork, "TO_WORK")).toBe(findWorkTripRoutes(town, [toWork]).length === 1)
      expect(routes.canCommute(toHome, "TO_HOME")).toBe(findReturnTripRoutes(town, [toHome]).length === 1)
    }
    expect(createCommuteRoutes(connectedTown()).canCommute(worker("HOME"), "TO_WORK")).toBe(true)
    expect(createCommuteRoutes(brokenTown()).canCommute(worker("HOME"), "TO_WORK")).toBe(false)
  })

  it("CID-R-05: assinatura de infraestrutura muda com rua construída, demolida, fechada ou degradada — não com ocupação", () => {
    const base = commuteInfrastructureSignature(connectedTown())
    expect(commuteInfrastructureSignature(connectedTown())).toBe(base)
    expect(commuteInfrastructureSignature(brokenTown())).not.toBe(base)
    expect(commuteInfrastructureSignature([...connectedTown(), building("ROAD", 9, 6)])).not.toBe(base)
    expect(commuteInfrastructureSignature(connectedTown().map((b) => (b.type === "ROAD" && b.x === 6 ? { ...b, closed: true } : b)))).not.toBe(base)
    expect(commuteInfrastructureSignature(connectedTown().map((b) => (b.type === "ROAD" && b.x === 6 ? { ...b, roadCondition: "CLOSED" as const } : b)))).not.toBe(base)
    expect(commuteInfrastructureSignature(connectedTown().map((b) => (b.type === "HOUSE" ? { ...b, occupied: false } : b)))).toBe(base)
    expect(commuteInfrastructureSignature(undefined)).toBe("")
  })

  it("CID-R-06: sem rota nenhum veículo nasce (nem repetidamente); com a rota de volta, exatamente UM veículo por cidadão", () => {
    const ctrl = new TrafficController({ random: () => 0 })
    const stuck = [worker("TO_WORK")]
    ctrl.setInputs({ buildings: brokenTown(), citizens: stuck, timeStage: "DAY", paused: false, speed: 1 })
    for (let i = 0; i < 50; i++) expect(ctrl.trySpawn(1_000 + i * 1_000)).toBeNull()
    expect(ctrl.stats().spawned).toBe(0)
    ctrl.setInputs({ buildings: connectedTown(), citizens: stuck, timeStage: "DAY", paused: false, speed: 1 })
    expect(ctrl.trySpawn(100_000)?.key).toBe("work:c1")
    for (let i = 0; i < 20; i++) ctrl.trySpawn(101_000 + i * 1_000)
    expect(ctrl.stats().spawned).toBe(1)
  })

  it("CID-R-07: HOME não é prova de residência válida — órfão sem casa vai a HOME, mas a integridade continua acusando a moradia inexistente", () => {
    const town = connectedTown().filter((b) => b.type !== "HOUSE") // casa demolida (KD-22)
    const orphan = worker("TO_WORK", "orfao")
    const [resolved] = resolveCommuteStates([orphan], DAY, createCommuteRoutes(town), { retry: true })
    expect(resolved.workState).toBe("HOME")
    expect(resolved.homeBuildingId).toBe("fx_house_5_5") // nada é realojado
    // Com retry de dia, sem casa nunca há rota: não volta a TO_WORK.
    expect(resolveCommuteStates([resolved], DAY, createCommuteRoutes(town), { retry: true })[0].workState).toBe("HOME")
    for (const state of ["HOME", "TO_WORK", "WORK", "TO_HOME"] as const) {
      const report = checkIntegrity({ money: 0, buildings: town, citizens: [{ ...resolved, workState: state }] })
      expect(report.ok).toBe(false)
      expect(report.issues.some((i) => i.code === "referentialIntegrity" && i.entity === "orfao" && i.message.includes("inexistente"))).toBe(true)
    }
  })
})
