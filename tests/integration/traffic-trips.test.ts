import { beforeEach, describe, expect, it, vi } from "vitest"
import { getCity, getDebug, postAction, postDebug } from "../support/api"
import { fakeDb } from "../support/firebaseAdminFake"
import { freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { building, citizen, roadLine } from "../fixtures/cities"
import { resetRateLimits } from "@/lib/debug/server/rateLimit"
import { MAX_TRIPS_PER_BATCH } from "@/lib/debug/server/engine"
import { TrafficController, type TripCompletion, type TripDelivery } from "@/lib/game/trafficController"
import { findImmigrationTargets, findSpawnPoints } from "@/lib/game/traffic"
import type { Building, CityState, Citizen } from "@/types/city"

// Matriz: deslocamentos (CID-V-xx) — Sprint 02.1, prompt 17.
//
// Integração REAL entre o controlador de tráfego do cliente
// (lib/game/trafficController.ts, o mesmo do TrafficSystem) e o servidor:
// rota /api/debug (comando `traffic.completeTrips`) e rota /api/cities
// (cidade oficial), com o motor real (lib/game/server.ts) e o Firestore em
// memória. O controlador recebe SEMPRE o estado devolvido pelo servidor.

const OWNER = "owner-traffic-1"

interface View {
  id: string
  revision: number
  state: CityState
  sim: { paused: boolean; speed: number; virtualNow: number }
  history: { command: string; result: string; message: string; newValue?: unknown }[]
  integrity: { ok: boolean; issues: unknown[] }
}

function enable() {
  vi.stubEnv("DEBUGTOOLS_ENABLED", "true")
  vi.stubEnv("DEBUGTOOLS_ALLOWED_UIDS", OWNER)
}

async function run(authorization: string, sb: { id: string }, command: string, args: Record<string, unknown> = {}) {
  resetRateLimits() // relógio congelado: a janela de limite nunca expira sozinha
  const res = await postDebug(authorization, { command, sandboxId: sb.id, args })
  return { status: res.status, body: res.body, view: res.body.sandbox as View }
}

async function ok(authorization: string, sb: { id: string }, command: string, args: Record<string, unknown> = {}) {
  const r = await run(authorization, sb, command, args)
  if (r.body.ok !== true) throw new Error(`${command} ${JSON.stringify(args)} → ${r.status} ${JSON.stringify(r.body.error)}`)
  return r.view
}

/** O mesmo envio que o useGame faz no cenário (um lote por chamada). */
async function deliverScenario(authorization: string, sb: { id: string }, batch: TripCompletion[]): Promise<{ delivery: TripDelivery; status: number; body: Record<string, unknown> }> {
  const trips = batch.map((item) =>
    item.purpose === "OCCUPY" ? { type: "OCCUPY", x: item.x, z: item.z } : { type: item.purpose === "WORK" ? "ARRIVE_WORK" : "ARRIVE_HOME", citizenId: item.citizenId },
  )
  const r = await run(authorization, sb, "traffic.completeTrips", { batch: { trips } })
  const view = r.view
  const processed = r.status === 200 && Boolean(view) && !view.sim.paused && (r.body.ok === true || (r.body.error as { code?: string } | undefined)?.code === "REJECTED")
  return {
    status: r.status,
    body: r.body,
    delivery: processed ? { delivered: batch.map((b) => b.key), buildings: view.state.buildings, citizens: view.state.citizens } : { delivered: [], buildings: null, citizens: null },
  }
}

function feed(ctrl: TrafficController, state: CityState, paused: boolean, speed = 1) {
  ctrl.setInputs({ buildings: state.buildings, citizens: state.citizens, timeStage: state.timeStage === "NIGHT" ? "NIGHT" : "DAY", paused, speed })
}

/** Gera e conduz veículos até todos chegarem (quadros de 0,1 s). */
function driveAll(ctrl: TrafficController, now: number) {
  for (let i = 0; i < 100 && ctrl.trySpawn(now); i++);
  const arrivals: TripCompletion[] = []
  for (let f = 0; f < 3000 && ctrl.listCars().length; f++) arrivals.push(...ctrl.step(0.1))
  return arrivals
}

function officialSnapshot() {
  return JSON.stringify(readCity(OWNER))
}

/**
 * Cenário em BRANCO (origem "blank") completado com infraestrutura real pela
 * DebugTools/ações do jogo: estrada até a borda oeste, usina, caixa d'água,
 * rede elétrica e esgoto ligando a primeira casa, e acesso viário à loja.
 */
async function blankScenarioWithInfrastructure(authorization: string) {
  resetRateLimits()
  const created = await postDebug(authorization, { command: "sandbox.create", args: { name: "Em branco", origin: "blank", seed: 4242 } })
  expect(created.status).toBe(201)
  const sb = created.body.sandbox as View
  expect(sb.sim.paused).toBe(true) // cenários nascem pausados (início determinístico)
  const houses = sb.state.buildings.filter((b) => b.type === "HOUSE").sort((a, b) => a.x - b.x)
  const roads = sb.state.buildings.filter((b) => b.type === "ROAD")
  const shop = sb.state.buildings.find((b) => b.type === "SHOP")!
  expect(houses).toHaveLength(2)
  const house = houses[0]
  const homeRoad = roads.find((r) => r.x === house.x && r.z === house.z + 1)!
  expect(homeRoad).toBeDefined()
  expect(findImmigrationTargets(sb.state.buildings)).toHaveLength(0) // sem borda nem redes

  const occupied = new Set(sb.state.buildings.map((b) => `${b.x}:${b.z}`))
  const z = homeRoad.z
  const roadTiles = Array.from({ length: homeRoad.x }, (_, x) => ({ x, z })).filter((t) => !occupied.has(`${t.x}:${t.z}`))
  const plantTiles = [{ x: homeRoad.x - 1, z: z + 1 }, { x: homeRoad.x - 2, z: z + 1 }]
  const shopRoad = { x: shop.x, z: shop.z + 1 }
  // Terreno nivelado (ferramenta de terreno do jogo) para a obra não depender do seed.
  await ok(authorization, sb, "game.action", { action: { type: "SET_TERRAIN_BATCH", terrain: "GRASS", tiles: [...roadTiles, ...plantTiles, shopRoad].filter((t) => !occupied.has(`${t.x}:${t.z}`)) } })
  await ok(authorization, sb, "economy.adjustBalance", { amount: 20_000 })
  for (const t of roadTiles) await ok(authorization, sb, "buildings.build", { buildingType: "ROAD", x: t.x, z: t.z })
  if (!occupied.has(`${shopRoad.x}:${shopRoad.z}`)) await ok(authorization, sb, "buildings.build", { buildingType: "ROAD", x: shopRoad.x, z: shopRoad.z })
  await ok(authorization, sb, "buildings.build", { buildingType: "POWER_PLANT", x: plantTiles[0].x, z: plantTiles[0].z })
  await ok(authorization, sb, "buildings.build", { buildingType: "WATER_TOWER", x: plantTiles[1].x, z: plantTiles[1].z })
  for (const x of [homeRoad.x - 1, homeRoad.x]) await ok(authorization, sb, "buildings.build", { buildingType: "ELECTRIC_GRID", x, z })
  let view: View | undefined
  for (const x of [homeRoad.x - 2, homeRoad.x - 1, homeRoad.x]) view = await ok(authorization, sb, "buildings.build", { buildingType: "SEWER_NETWORK", x, z })
  return { sb: view!, house, shop }
}

beforeEach(() => {
  resetRateLimits()
  seedMathRandom(7)
  enable()
  freezeTime(T0)
})

describe("CID-V — cenário em branco: jogo completo com a mesma mecânica da cidade oficial", () => {
  it("CID-V-01: imigração → ocupação real → cidadãos e população no estado do cenário; sem nova mudança depois", async () => {
    const seeded = seedCity(OWNER, { buildings: [building("HOUSE", 2, 2)], money: 5000 })
    const official = officialSnapshot()
    const officialWrites = fakeDb.writesTo(`cities/${OWNER}`).length
    const { sb: built, house } = await blankScenarioWithInfrastructure(seeded.authorization)
    expect(findSpawnPoints(built.state.buildings).length).toBeGreaterThan(0)
    expect(findImmigrationTargets(built.state.buildings).map((h) => h.buildingId)).toEqual([house.id])

    const sb = await ok(seeded.authorization, built, "time.resume")
    const ctrl = new TrafficController({ random: () => 0 })
    feed(ctrl, sb.state, false)
    const arrivals = driveAll(ctrl, T0)
    expect(arrivals).toEqual([{ key: `occupy:${house.id}`, purpose: "OCCUPY", x: house.x, z: house.z }])
    const batch = ctrl.drainCompletions()
    const sent = await deliverScenario(seeded.authorization, sb, batch)
    expect(sent.status).toBe(200)
    expect(sent.body.ok).toBe(true)
    expect(ctrl.confirm(batch, sent.delivery, T0).completed).toEqual([`occupy:${house.id}`])
    const after = (sent.body.sandbox as View).state
    expect(after.buildings.find((b) => b.id === house.id)?.occupied).toBe(true)
    expect(after.citizens.filter((c) => c.homeBuildingId === house.id).length).toBeGreaterThan(0)
    expect(after.population).toBeGreaterThan(sb.state.population)

    // Sem nova tentativa de mudança: a casa saiu da lista de destinos.
    feed(ctrl, after, false)
    for (let i = 0; i < 30; i++) expect(ctrl.listCars().some((c) => c.purpose === "OCCUPY") || ctrl.trySpawn(T0 + i * 1000)?.purpose === "OCCUPY").toBe(false)
    // Uma chegada repetida (ex.: aba antiga) é recusada pelo motor, sem duplicar moradores.
    const repeat = await run(seeded.authorization, sb, "traffic.completeTrips", { batch: { trips: [{ type: "OCCUPY", x: house.x, z: house.z }] } })
    expect((repeat.body.error as { code: string }).code).toBe("REJECTED")
    const view = (await getDebug(seeded.authorization, `?sandboxId=${sb.id}`)).body.sandbox as View
    expect(view.state.citizens.length).toBe(after.citizens.length)
    expect(view.integrity.ok).toBe(true)
    // Cidade oficial intocada.
    expect(officialSnapshot()).toBe(official)
    expect(fakeDb.writesTo(`cities/${OWNER}`).length).toBe(officialWrites)
  })

  it("CID-V-02: ciclo completo HOME → TO_WORK → WORK → TO_HOME → HOME → TO_WORK com pausa, avanço manual e retomada", async () => {
    const seeded = seedCity(OWNER, { buildings: [building("HOUSE", 2, 2)], money: 5000 })
    const official = officialSnapshot()
    const { sb: built, shop } = await blankScenarioWithInfrastructure(seeded.authorization)
    let sb = await ok(seeded.authorization, built, "time.resume")
    const ctrl = new TrafficController({ random: () => 0 })
    feed(ctrl, sb.state, false)
    driveAll(ctrl, T0)
    const occupy = ctrl.drainCompletions()
    const occupied = await deliverScenario(seeded.authorization, sb, occupy)
    ctrl.confirm(occupy, occupied.delivery, T0)
    sb = occupied.body.sandbox as View
    const ids = sb.state.citizens.filter((c) => c.employed && c.workplaceBuildingId === shop.id).map((c) => c.id)
    expect(ids.length).toBeGreaterThan(0)
    const states = () => [...new Set(sb.state.citizens.filter((c) => ids.includes(c.id)).map((c) => c.workState))]
    // 07:00 (dia): a família recém-chegada já sai para o trabalho.
    expect(sb.state.timeStage).toBe("DAY")
    expect(states()).toEqual(["TO_WORK"])

    // PAUSADO: nenhum carro nasce e o servidor recusa chegadas.
    sb = await ok(seeded.authorization, sb, "time.pause")
    feed(ctrl, sb.state, true)
    expect(ctrl.trySpawn(T0 + 60_000)).toBeNull()
    const refused = await run(seeded.authorization, sb, "traffic.completeTrips", { batch: { trips: [{ type: "ARRIVE_WORK", citizenId: ids[0] }] } })
    expect((refused.body.error as { code: string }).code).toBe("REJECTED")
    expect(((await getDebug(seeded.authorization, `?sandboxId=${sb.id}`)).body.sandbox as View).state.citizens.find((c) => c.id === ids[0])?.workState).toBe("TO_WORK")

    // RETOMAR (velocidade 2×): o carro sai, chega e o lote confirma WORK.
    sb = await ok(seeded.authorization, sb, "time.resume")
    feed(ctrl, sb.state, false, 2)
    const toWork = driveAll(ctrl, T0 + 120_000)
    expect(toWork.map((a) => a.citizenId).sort()).toEqual([...ids].sort())
    const workBatch = ctrl.drainCompletions()
    const workSent = await deliverScenario(seeded.authorization, sb, workBatch)
    expect(workSent.body.ok).toBe(true)
    expect(ctrl.confirm(workBatch, workSent.delivery, T0).completed).toHaveLength(ids.length)
    sb = workSent.body.sandbox as View
    expect(states()).toEqual(["WORK"])

    // Avanço MANUAL pausado SEM processar cidadãos: opção respeitada (a
    // virada de estágio não é aplicada a eles; ver ROTEIRO §prompt 17).
    sb = await ok(seeded.authorization, sb, "time.pause")
    sb = await ok(seeded.authorization, sb, "time.setTimeOfDay", { hour: 17, minute: 0, processCitizens: false })
    expect(sb.sim.paused).toBe(true)
    expect(states()).toEqual(["WORK"])
    // Avanço manual processando cidadãos (18:00): TO_HOME, ainda pausado, nenhum carro.
    sb = await ok(seeded.authorization, sb, "time.setTimeOfDay", { hour: 18, minute: 0 })
    expect(sb.sim.paused).toBe(true)
    expect(sb.state.timeStage).toBe("NIGHT")
    expect(states()).toEqual(["TO_HOME"])
    feed(ctrl, sb.state, true)
    expect(ctrl.trySpawn(T0 + 200_000)).toBeNull()

    // Retomar (5×): retorno → HOME.
    sb = await ok(seeded.authorization, sb, "time.resume")
    feed(ctrl, sb.state, false, 5)
    const toHome = driveAll(ctrl, T0 + 240_000)
    expect(toHome.map((a) => a.purpose)).toEqual(ids.map(() => "HOME"))
    const homeBatch = ctrl.drainCompletions()
    const homeSent = await deliverScenario(seeded.authorization, sb, homeBatch)
    expect(ctrl.confirm(homeBatch, homeSent.delivery, T0).completed).toHaveLength(ids.length)
    sb = homeSent.body.sandbox as View
    expect(states()).toEqual(["HOME"])

    // Próxima manhã (avanço manual pausado até 06:00): nova ida ao trabalho.
    sb = await ok(seeded.authorization, sb, "time.pause")
    sb = await ok(seeded.authorization, sb, "time.setTimeOfDay", { hour: 6, minute: 0 })
    expect(sb.sim.paused).toBe(true)
    expect(states()).toEqual(["TO_WORK"])
    feed(ctrl, sb.state, true)
    expect(ctrl.trySpawn(T0 + 300_000)).toBeNull()

    expect(ctrl.stats(T0)).toMatchObject({ cars: 0, queued: 0, inFlight: 0, coolingDown: 0, rejected: 0, spawned: 1 + 2 * ids.length })
    expect(sb.integrity.ok).toBe(true)
    expect(officialSnapshot()).toBe(official)
  })

  it("CID-V-03: lotes consecutivos aceitos viram UMA entrada de histórico com contagens somadas", async () => {
    const seeded = seedCity(OWNER, { buildings: [building("HOUSE", 2, 2)], money: 5000 })
    const { sb: built, house } = await blankScenarioWithInfrastructure(seeded.authorization)
    let sb = await ok(seeded.authorization, built, "time.resume")
    const before = sb.history.length
    sb = await ok(seeded.authorization, sb, "traffic.completeTrips", { batch: { trips: [{ type: "OCCUPY", x: house.x, z: house.z }] } })
    const worker = sb.state.citizens.find((c) => c.workState === "TO_WORK")!
    sb = await ok(seeded.authorization, sb, "traffic.completeTrips", { batch: { trips: [{ type: "ARRIVE_WORK", citizenId: worker.id }] } })
    expect(sb.history.length).toBe(before + 1)
    const last = sb.history[0] // a visão lista do mais recente para o mais antigo
    expect(last.command).toBe("traffic.completeTrips")
    expect(last.newValue).toMatchObject({ occupy: 1, work: 1, home: 0, rejected: 0, batches: 2 })
    expect(last.message).toContain("2 lotes acumulados")
  })

  it("CID-V-06: exportar e reimportar com replay reproduz ocupação e chegadas (lotes entram no formato B)", async () => {
    const seeded = seedCity(OWNER, { buildings: [building("HOUSE", 2, 2)], money: 5000 })
    const { sb: built, house } = await blankScenarioWithInfrastructure(seeded.authorization)
    let sb = await ok(seeded.authorization, built, "time.resume")
    sb = await ok(seeded.authorization, sb, "traffic.completeTrips", { batch: { trips: [{ type: "OCCUPY", x: house.x, z: house.z }] } })
    const worker = sb.state.citizens.find((c) => c.workState === "TO_WORK")!
    sb = await ok(seeded.authorization, sb, "traffic.completeTrips", { batch: { trips: [{ type: "ARRIVE_WORK", citizenId: worker.id }] } })
    sb = await ok(seeded.authorization, sb, "time.pause")
    resetRateLimits()
    const exported = await getDebug(seeded.authorization, `?sandboxId=${sb.id}&export=scenario`)
    const scenario = exported.body.scenario as { commands: { command: string }[] }
    expect(scenario.commands.filter((c) => c.command === "traffic.completeTrips")).toHaveLength(2)
    resetRateLimits()
    const imported = await postDebug(seeded.authorization, { command: "scenario.import", args: { scenario, replay: true } })
    expect(imported.status).toBe(201)
    const report = imported.body.report as { replay: { errors: unknown[] }; comparison: { metric: string; pass: boolean; expected: number; actual: number }[] }
    expect(report.replay.errors).toEqual([])
    expect(report.comparison.filter((c) => !c.pass)).toEqual([])
    const replayed = (imported.body.sandbox as View).state
    expect(replayed.buildings.find((b) => b.x === house.x && b.z === house.z)?.occupied).toBe(true)
    expect(replayed.citizens.find((c) => c.id === worker.id)?.workState).toBe("WORK")
  })

  it("CID-V-04: contrato — lote vazio, acima do limite, ações não permitidas e permissão de leitura são recusados", async () => {
    const seeded = seedCity(OWNER, { buildings: [building("HOUSE", 2, 2)], money: 5000 })
    resetRateLimits()
    const sb = (await postDebug(seeded.authorization, { command: "sandbox.create", args: { name: "Contrato", origin: "blank", seed: 4242 } })).body.sandbox as View
    await ok(seeded.authorization, sb, "time.resume")
    for (const trips of [[], Array.from({ length: MAX_TRIPS_PER_BATCH + 1 }, () => ({ type: "ARRIVE_WORK", citizenId: "x" })), [{ type: "BUILD", buildingType: "SHOP", x: 1, z: 1 }], [{ type: "SYNC_TIME_STAGE" }], "OCCUPY"]) {
      const r = await run(seeded.authorization, sb, "traffic.completeTrips", { batch: { trips } })
      expect(r.status).toBe(400)
      expect((r.body.error as { code: string }).code).toBe("INVALID")
    }
    // game.action continua recusando ações automáticas avulsas (DBG-I-41).
    const single = await run(seeded.authorization, sb, "game.action", { action: { type: "ARRIVE_WORK", citizenId: "x" } })
    expect((single.body.error as { code: string }).code).toBe("REJECTED")
    const view = (await getDebug(seeded.authorization, `?sandboxId=${sb.id}`)).body.sandbox as View
    expect(view.history.some((h) => h.command === "traffic.completeTrips" && h.result === "OK")).toBe(false)
  })
})

describe("CID-V — cidade oficial: rede interna sem borda", () => {
  it("CID-V-05: ida e volta numa rede interna (sem ligação com a borda) via ações oficiais, sem tocar no cenário", async () => {
    const town: Building[] = [building("HOUSE", 5, 5, { occupied: true }), ...roadLine([5, 6], [8, 6]), building("SHOP", 8, 7)]
    const citizens: Citizen[] = [citizen("c1", "fx_house_5_5", { employed: true, workplaceBuildingId: "fx_shop_8_7", workState: "TO_WORK" })]
    const seeded = seedCity(OWNER, { buildings: town, citizens, money: 5000 })
    const state = (await getCity(seeded.authorization)).body.state
    expect(state.citizens.find((c) => c.id === "c1")?.workState).toBe("TO_WORK")
    expect(findSpawnPoints(state.buildings)).toHaveLength(0) // nenhuma borda

    const ctrl = new TrafficController({ random: () => 0 })
    feed(ctrl, state, false)
    expect(driveAll(ctrl, T0)).toEqual([{ key: "work:c1", purpose: "WORK", citizenId: "c1" }])
    const batch = ctrl.drainCompletions()
    // Caminho oficial do useGame: ação individual ARRIVE_WORK (inalterado).
    const res = await postAction(seeded.authorization, { type: "ARRIVE_WORK", citizenId: "c1" })
    expect(res.status).toBe(200)
    const after = res.body.state
    expect(ctrl.confirm(batch, { delivered: ["work:c1"], buildings: after.buildings, citizens: after.citizens }, T0).completed).toEqual(["work:c1"])
    expect(readCity<{ citizens: Citizen[] }>(OWNER)!.citizens.find((c) => c.id === "c1")?.workState).toBe("WORK")
    expect(fakeDb.pathsWithPrefix("debug")).toHaveLength(0)
  })
})
