import { beforeEach, describe, expect, it, vi } from "vitest"
import { createCity, getCity, getDebug, postAction, postDebug, postRawDebug } from "../support/api"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { REAL_SECOND, freezeTime, T0 } from "../support/clock"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { building, citizen, familyTownBuildings } from "../fixtures/cities"
import { resetRateLimits } from "@/lib/debug/server/rateLimit"
import { findForbiddenKeys, type ScenarioFile } from "@/lib/debug/contracts"
import { buildConfigPatch, buildRegressionProfile } from "@/lib/debug/exporters"
import { COMMANDS } from "@/lib/debug/registry"
import { applySandboxCommand, type SandboxDoc } from "@/lib/debug/server/engine"
import { DEFAULT_BUDGET_COEFFICIENTS, TICKS_PER_GAME_DAY } from "@/lib/game/balance"
import { DEFAULT_POLICY, computeBudget, toCents } from "@/lib/game/economy"
import type { CityState } from "@/types/city"

// Matriz: DebugTools (DBG-I-xx) — rota /api/debug + lib/debug/server com o
// Firestore em memória. Sprint 02.1.

const OWNER = "owner-debug-1"
const OTHER = "other-debug-2"
const READER = "reader-debug-3"

interface View {
  id: string
  revision: number
  state: CityState
  derivedHappiness: number
  sim: { paused: boolean; speed: number; virtualNow: number; label: string }
  godMode: Record<string, unknown>
  history: { command: string; result: string; message: string }[]
  snapshots: { id: string; kind: string; label: string }[]
  undoDepth: number
  redoDepth: number
  integrity: { ok: boolean; issues: unknown[] }
  balanceOverrides: Record<string, number>
  happinessOverride: number | null
  commandLogLength: number
  sizeBytes: number
}

function enable(allow = `${OWNER},${OTHER},${READER}:read`) {
  vi.stubEnv("DEBUGTOOLS_ENABLED", "true")
  vi.stubEnv("DEBUGTOOLS_ALLOWED_UIDS", allow)
}

async function newSandbox(authorization: string, args: Record<string, unknown> = { name: "Teste", origin: "blank", seed: 4242 }) {
  const res = await postDebug(authorization, { command: "sandbox.create", args })
  expect(res.status).toBe(201)
  return res.body.sandbox as View
}

async function run(authorization: string, sandbox: View, command: string, args: Record<string, unknown> = {}) {
  const res = await postDebug(authorization, { command, sandboxId: sandbox.id, args })
  return { status: res.status, body: res.body, view: res.body.sandbox as View }
}

function nonDebugPaths() {
  return fakeDb.pathsWithPrefix("").filter((p) => !p.startsWith("debug"))
}

beforeEach(() => {
  resetRateLimits()
  seedMathRandom(7)
})

describe("acesso e autorização", () => {
  it("DBG-I-01: sem DEBUGTOOLS_ENABLED tudo fica desativado e nada é gravado", async () => {
    const { authorization } = registerTestUser(OWNER)
    vi.stubEnv("DEBUGTOOLS_ALLOWED_UIDS", OWNER)
    const status = await getDebug(authorization)
    expect(status.status).toBe(200)
    expect(status.body).toMatchObject({ enabled: false, authorized: false })
    const res = await postDebug(authorization, { command: "sandbox.create", args: { name: "X", origin: "blank" } })
    expect(res.status).toBe(403)
    expect(res.body.error?.code).toBe("DISABLED")
    expect(fakeDb.pathsWithPrefix("debug")).toEqual([])
  })

  it("DBG-I-02: NODE_ENV=development sozinho não habilita", async () => {
    const { authorization } = registerTestUser(OWNER)
    vi.stubEnv("NODE_ENV", "development")
    vi.stubEnv("DEBUGTOOLS_ENABLED", "1")
    vi.stubEnv("DEBUGTOOLS_ALLOWED_UIDS", OWNER)
    const res = await postDebug(authorization, { command: "sandbox.create", args: { name: "X", origin: "blank" } })
    expect(res.status).toBe(403)
    expect(res.body.error?.code).toBe("DISABLED")
  })

  it("DBG-I-03: habilitado, mas uid fora da allowlist → 403 FORBIDDEN", async () => {
    enable(OTHER)
    const { authorization } = registerTestUser(OWNER)
    const status = await getDebug(authorization)
    expect(status.body).toMatchObject({ enabled: true, authorized: false, uid: OWNER })
    const res = await postDebug(authorization, { command: "sandbox.create", args: { name: "X", origin: "blank" } })
    expect(res.status).toBe(403)
    expect(res.body.error?.code).toBe("FORBIDDEN")
  })

  it("DBG-I-04: papel somente leitura não cria cenário", async () => {
    enable()
    const { authorization } = registerTestUser(READER)
    const res = await postDebug(authorization, { command: "sandbox.create", args: { name: "X", origin: "blank" } })
    expect(res.status).toBe(403)
    expect(res.body.error?.message).toContain("debug:sandbox")
  })

  it("DBG-I-05: sem token → 401; token inválido → 401", async () => {
    enable()
    expect((await getDebug(undefined)).status).toBe(401)
    expect((await postDebug("Bearer forjado", { command: "sandbox.create" })).status).toBe(401)
  })

  it("DBG-I-06: comando fora da allowlist, campo extra, JSON inválido e cliente-only → 400", async () => {
    enable()
    const { authorization } = registerTestUser(OWNER)
    expect((await postDebug(authorization, { command: "db.writeRaw", args: {} })).body.error?.code).toBe("UNKNOWN_COMMAND")
    expect((await postDebug(authorization, { command: "sandbox.create", args: { name: "X", origin: "blank" }, path: "cities/x" })).status).toBe(400)
    expect((await postDebug(authorization, { command: "sandbox.create", args: { name: "X", origin: "blank", ownerId: "x" } })).status).toBe(400)
    expect((await postRawDebug(authorization, "{nao json")).status).toBe(400)
    expect((await postDebug(authorization, { command: "visual.setClock", args: { mode: "real" } })).status).toBe(400)
    expect((await postDebug(authorization, { command: "economy.adjustBalance", args: { mode: "add", amount: 1 } })).status).toBe(400) // sem sandboxId
  })

  it("DBG-I-07: limite de taxa por usuário → 429", async () => {
    enable()
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    let last = 0
    for (let i = 0; i < 25; i++) last = (await run(authorization, sb, "sandbox.recalculate")).status
    expect(last).toBe(429)
  })
})

describe("isolamento", () => {
  it("DBG-I-08: cenário em branco grava só em debug*; cities/ e users/ intactos", async () => {
    enable()
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    expect(sb.state.buildings.length).toBeGreaterThan(0)
    expect(nonDebugPaths()).toEqual([])
    expect(fakeDb.read(`debugSandboxes/${OWNER}__${sb.id}`)).toBeDefined()
    expect(fakeDb.read(`debugSnapshots/${OWNER}__${sb.id}__initial`)).toBeDefined()
  })

  it("DBG-I-09: cópia da minha cidade não altera a cidade real (preservação dos saves normais)", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = seedCity(OWNER, { buildings: familyTownBuildings() })
    const before = readCity(OWNER)
    const writesBefore = fakeDb.writesTo(`cities/${OWNER}`).length
    const sb = await newSandbox(authorization, { name: "Cópia", origin: "cloneOwnCity" })
    await run(authorization, sb, "economy.adjustBalance", { mode: "set", amount: 1 })
    await run(authorization, sb, "buildings.demolish", { x: 6, z: 11 })
    await run(authorization, sb, "time.advance", { minutes: 1440 })
    expect(readCity(OWNER)).toEqual(before)
    expect(fakeDb.writesTo(`cities/${OWNER}`).length).toBe(writesBefore)
  })

  it("DBG-I-10: outro usuário autorizado não acessa o cenário alheio", async () => {
    enable()
    const owner = registerTestUser(OWNER)
    const other = registerTestUser(OTHER)
    const sb = await newSandbox(owner.authorization)
    expect((await getDebug(other.authorization, `?sandboxId=${sb.id}`)).status).toBe(404)
    expect((await run(other.authorization, sb, "economy.adjustBalance", { mode: "zero" })).status).toBe(404)
  })

  it("DBG-I-11: rotas do jogador continuam iguais e nunca tocam debug*", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    await newSandbox(authorization)
    const sbPaths = fakeDb.pathsWithPrefix("debugSandboxes/")
    const snapshot = sbPaths.map((p) => fakeDb.read(p))
    await createCity(authorization)
    await postAction(authorization, { type: "BUILD", buildingType: "ROAD", x: 1, z: 1, rotation: 0 })
    await getCity(authorization)
    expect(sbPaths.map((p) => fakeDb.read(p))).toEqual(snapshot)
  })
})

describe("economia, duplicidade e conflitos", () => {
  it("DBG-I-12: ajustar saldo (adicionar/remover/definir/zerar) é exato e entra no histórico", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const start = sb.state.money
    expect((await run(authorization, sb, "economy.adjustBalance", { mode: "add", amount: 250 })).view.state.money).toBe(start + 250)
    expect((await run(authorization, sb, "economy.adjustBalance", { mode: "remove", amount: 50 })).view.state.money).toBe(start + 200)
    expect((await run(authorization, sb, "economy.adjustBalance", { mode: "set", amount: -10 })).view.state.money).toBe(-10)
    const zero = await run(authorization, sb, "economy.adjustBalance", { mode: "zero" })
    expect(zero.view.state.money).toBe(0)
    expect(zero.view.history[0]).toMatchObject({ command: "economy.adjustBalance", result: "OK" })
  })

  it("DBG-I-13: commandId repetido não duplica o efeito", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const body = { commandId: "dup_command_0001", command: "economy.adjustBalance", sandboxId: sb.id, args: { mode: "add", amount: 100 } }
    const first = await postDebug(authorization, body)
    const second = await postDebug(authorization, body)
    expect(second.body.duplicate).toBe(true)
    expect((second.body.sandbox as View).state.money).toBe((first.body.sandbox as View).state.money)
    expect((first.body.sandbox as View).state.money).toBe(sb.state.money + 100)
  })

  it("DBG-I-14: revisão esperada divergente → 409 sem alterar nada", async () => {
    enable()
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    await run(authorization, sb, "economy.adjustBalance", { mode: "add", amount: 1 })
    const res = await postDebug(authorization, { command: "economy.adjustBalance", sandboxId: sb.id, expectedRevision: sb.revision, args: { mode: "zero" } })
    expect(res.status).toBe(409)
    const view = (await getDebug(authorization, `?sandboxId=${sb.id}`)).body.sandbox as View
    expect(view.state.money).toBe(sb.state.money + 1)
  })

  it("DBG-I-15: avançar 1 dia aplica 48 lançamentos; sem economia o caixa não muda", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const net = sb.state.budget.netPerTick
    const day = await run(authorization, sb, "time.advance", { minutes: 1440 })
    expect(day.view.state.money).toBeCloseTo(toCents(sb.state.money + net * TICKS_PER_GAME_DAY), 2)
    expect(day.view.state.clock.day).toBe(sb.state.clock.day + 1)
    const moneyAfter = day.view.state.money
    const noEco = await run(authorization, sb, "time.advance", { minutes: 1440, processEconomy: false })
    expect(noEco.view.state.money).toBe(moneyAfter)
    expect(noEco.view.state.clock.day).toBe(sb.state.clock.day + 2)
  })

  it("DBG-I-16: congelar despesas mantém o caixa; balanceamento substituído muda o custo real", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    expect(sb.state.budget.totalExpenses).toBeGreaterThan(0)
    await run(authorization, sb, "economy.setFlowFreeze", { freezeRevenue: false, freezeExpenses: true })
    const frozen = await run(authorization, sb, "time.advance", { minutes: 1440 })
    expect(frozen.view.state.money).toBe(sb.state.money)
    await run(authorization, sb, "economy.setFlowFreeze", { freezeRevenue: false, freezeExpenses: false })
    const adminBefore = frozen.view.state.budget.expenses.serviceAdmin
    const patched = await run(authorization, sb, "balance.setParameter", { parameterId: "balance.serviceAdminCostPerLevel", value: 0 })
    expect(patched.view.balanceOverrides).toEqual({ "balance.serviceAdminCostPerLevel": 0 })
    expect(patched.view.state.budget.expenses.serviceAdmin).toBe(0)
    expect(adminBefore).toBeGreaterThan(0)
    const reset = await run(authorization, sb, "balance.resetParameter", { parameterId: "balance.serviceAdminCostPerLevel" })
    expect(reset.view.state.budget.expenses.serviceAdmin).toBe(adminBefore)
    // O caixa nunca é mexido por comandos de balanceamento (estado ≠ balanceamento).
    expect(reset.view.state.money).toBe(frozen.view.state.money)
  })

  it("DBG-I-17: patch de configuração (A) validado é aplicado; item com reinício é recusado", async () => {
    enable()
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const patch = buildConfigPatch({ overrides: { "balance.energyImportPrice": 0.5 }, baseCommit: "local", profileName: "Teste", description: "d", reason: "r", authority: "owner" })
    const ok = await run(authorization, sb, "balance.applyPatch", { patch })
    expect(ok.view.balanceOverrides).toEqual({ "balance.energyImportPrice": 0.5 })
    const restart = buildConfigPatch({ overrides: { "balance.startingMoney": 9000 }, baseCommit: "local", profileName: "T", description: "d", reason: "r", authority: "owner" })
    const rejected = await run(authorization, sb, "balance.applyPatch", { patch: restart })
    expect(rejected.body.ok).toBe(false)
    expect(rejected.view.balanceOverrides).toEqual({ "balance.energyImportPrice": 0.5 })
  })

  it("DBG-I-18: ciclos manuais não movem o relógio", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const r = await run(authorization, sb, "economy.runBudgetCycles", { cycles: 48 })
    expect(r.view.state.money).toBeCloseTo(toCents(sb.state.money + sb.state.budget.netPerTick * 48), 2)
    expect(r.view.sim.virtualNow).toBe(sb.sim.virtualNow)
  })

  it("DBG-I-19: alíquota e verba passam pela ação real SET_POLICY", async () => {
    enable()
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const tax = await run(authorization, sb, "economy.setTaxRate", { tax: "income.HIGH", rate: 100 })
    expect(tax.view.state.policy.classTaxRates.HIGH).toBe(100)
    const fund = await run(authorization, sb, "economy.setServiceFunding", { service: "health", level: 3 })
    expect(fund.view.state.policy.services.health).toBe(3)
    expect((await run(authorization, sb, "economy.setTaxRate", { tax: "income.HIGH", rate: 101 })).status).toBe(400)
  })
})

describe("tempo", () => {
  it("DBG-I-20: ir para 18:00 nunca retrocede; ir para dia passado é recusado", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const r = await run(authorization, sb, "time.setTimeOfDay", { hour: 18, minute: 0 })
    expect(r.view.state.clock).toMatchObject({ hour: 18, minute: 0, day: 1 })
    const again = await run(authorization, sb, "time.setTimeOfDay", { hour: 18, minute: 0 })
    expect(again.view.state.clock).toMatchObject({ hour: 18, minute: 0, day: 2 })
    const back = await run(authorization, sb, "time.advanceToDay", { day: 1 })
    expect(back.body.ok).toBe(false)
    expect(back.view.state.clock.day).toBe(2)
    expect(back.view.history[0]).toMatchObject({ result: "REJECTED", command: "time.advanceToDay" })
  })

  it("DBG-I-21: pausar congela; retomar com velocidade 10× avança 10 min de jogo por minuto real", async () => {
    enable()
    const clock = freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    expect(sb.sim.paused).toBe(true)
    clock.advance(60 * REAL_SECOND)
    const still = (await getDebug(authorization, `?sandboxId=${sb.id}`)).body.sandbox as View
    expect(still.sim.virtualNow).toBe(sb.sim.virtualNow)
    await run(authorization, sb, "time.setSpeed", { speed: "10" })
    await run(authorization, sb, "time.resume")
    clock.advance(60 * REAL_SECOND)
    const running = (await getDebug(authorization, `?sandboxId=${sb.id}`)).body.sandbox as View
    expect(running.sim.virtualNow - sb.sim.virtualNow).toBe(600 * REAL_SECOND)
    expect(running.state.clock.totalMinutes - sb.state.clock.totalMinutes).toBe(600)
    await run(authorization, sb, "time.pause")
    clock.advance(60 * REAL_SECOND)
    const paused = (await getDebug(authorization, `?sandboxId=${sb.id}`)).body.sandbox as View
    expect(paused.sim.virtualNow).toBe(running.sim.virtualNow)
  })

  it("DBG-I-22: 1 tick = 30 s de jogo-real; salto em passos diários equivale ao agregado no caixa sem moradores", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const tick = await run(authorization, sb, "time.step", { ticks: 1 })
    expect(tick.view.sim.virtualNow - sb.sim.virtualNow).toBe(30 * REAL_SECOND)
    const sb2 = await newSandbox(authorization, { name: "B", origin: "blank", seed: 4242 })
    const single = await run(authorization, sb2, "time.advance", { minutes: 1440 * 3, granularity: "single" })
    const sb3 = await newSandbox(authorization, { name: "C", origin: "blank", seed: 4242 })
    const daily = await run(authorization, sb3, "time.advance", { minutes: 1440 * 3, granularity: "day" })
    expect(daily.view.state.money).toBeCloseTo(single.view.state.money, 2)
  })
})

describe("população, felicidade, construções e God Mode", () => {
  it("DBG-I-23: população sintética e remoção preservam a integridade referencial", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const respect = await run(authorization, sb, "population.fill", { targetPopulation: 20, respectInfrastructure: true })
    expect(respect.view.state.citizens.length).toBe(0) // casas iniciais sem redes: regra real do OCCUPY recusa
    const forced = await run(authorization, sb, "population.fill", { targetPopulation: 20, respectInfrastructure: false })
    expect(forced.view.state.citizens.length).toBeGreaterThan(0)
    expect(forced.view.integrity.ok).toBe(true)
    expect(forced.view.state.population).toBe(forced.view.state.citizens.length)
    const evicted = await run(authorization, sb, "population.evictHouseholds", { households: 1 })
    expect(evicted.view.state.citizens.length).toBeLessThan(forced.view.state.citizens.length)
    expect(evicted.view.integrity.ok).toBe(true)
    const homes = new Set(evicted.view.state.citizens.map((c) => c.homeBuildingId))
    for (const b of evicted.view.state.buildings) if (b.occupied) expect(homes.has(b.id)).toBe(true)
  })

  it("DBG-I-24: OCCUPY real funciona na cópia com redes; override de felicidade é explícito", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = seedCity(OWNER, { buildings: familyTownBuildings() })
    const sb = await newSandbox(authorization, { name: "Família", origin: "cloneOwnCity" })
    const filled = await run(authorization, sb, "population.fill", { targetPopulation: 4, respectInfrastructure: true })
    expect(filled.view.state.citizens.length).toBe(4)
    const over = await run(authorization, sb, "happiness.setOverride", { value: 3 })
    expect(over.view.state.happiness).toBe(3)
    expect(over.view.happinessOverride).toBe(3)
    expect(over.view.derivedHappiness).not.toBe(3)
    const cleared = await run(authorization, sb, "happiness.clearOverride")
    expect(cleared.view.state.happiness).toBe(over.view.derivedHappiness)
  })

  it("DBG-I-25: construção com caixa negativo é recusada; com construção gratuita não cobra", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    await run(authorization, sb, "economy.adjustBalance", { mode: "set", amount: -100 })
    const free = sb.state.buildings.length
    const refused = await run(authorization, sb, "buildings.build", { buildingType: "ROAD", x: 0, z: 0 })
    expect(refused.body.ok).toBe(false)
    expect(refused.view.state.buildings.length).toBe(free)
    await run(authorization, sb, "godMode.set", { option: "freeConstruction", enabled: true })
    const built = await run(authorization, sb, "buildings.build", { buildingType: "ROAD", x: 0, z: 0 })
    expect(built.body.ok).toBe(true)
    expect(built.view.state.buildings.length).toBe(free + 1)
    expect(built.view.state.money).toBe(-100)
  })

  it("DBG-I-26: dinheiro ilimitado fixa o caixa e restaura o anterior ao desligar", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const on = await run(authorization, sb, "godMode.set", { option: "unlimitedMoney", enabled: true })
    expect(on.view.state.money).toBe(1_000_000_000)
    const adv = await run(authorization, sb, "time.advance", { minutes: 1440 })
    expect(adv.view.state.money).toBe(1_000_000_000)
    expect((await run(authorization, sb, "economy.adjustBalance", { mode: "zero" })).body.ok).toBe(false)
    const off = await run(authorization, sb, "godMode.set", { option: "unlimitedMoney", enabled: false })
    expect(off.view.state.money).toBe(sb.state.money)
  })

  it("DBG-I-27: desgaste de via segue os limites do motor; evento de dano é registrado", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const road = sb.state.buildings.find((b) => b.type === "ROAD")!
    const irregular = await run(authorization, sb, "roads.setWear", { buildingId: road.id, wear: 60 })
    expect(irregular.view.state.buildings.find((b) => b.id === road.id)?.maintenance?.status).toBe("IRREGULAR")
    const closed = await run(authorization, sb, "event.trigger", { eventId: "roadDamage", magnitude: 30 })
    const after = closed.view.state.buildings.find((b) => b.id === road.id)
    expect(after?.maintenance?.status).toBe("CLOSED")
    expect(after?.closed).toBe(true)
  })
})

describe("snapshots, desfazer/refazer e exclusão", () => {
  it("DBG-I-28: restaurar snapshot volta o estado inteiro e pausa o relógio (sem subtrair timestamps)", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const snap = await run(authorization, sb, "snapshot.create", { label: "Base" })
    const manual = snap.view.snapshots.find((s) => s.kind === "MANUAL")!
    await run(authorization, sb, "time.advance", { minutes: 1440 * 2 })
    await run(authorization, sb, "economy.adjustBalance", { mode: "zero" })
    const restored = await run(authorization, sb, "snapshot.restore", { snapshotId: manual.id })
    expect(restored.view.state.money).toBe(sb.state.money)
    expect(restored.view.sim.virtualNow).toBe(sb.sim.virtualNow)
    expect(restored.view.sim.paused).toBe(true)
  })

  it("DBG-I-29: desfazer e refazer; comando novo invalida o refazer", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    await run(authorization, sb, "economy.adjustBalance", { mode: "add", amount: 10 })
    await run(authorization, sb, "economy.adjustBalance", { mode: "add", amount: 20 })
    const undo = await run(authorization, sb, "history.undo")
    expect(undo.view.state.money).toBe(sb.state.money + 10)
    expect(undo.view.redoDepth).toBe(1)
    const redo = await run(authorization, sb, "history.redo")
    expect(redo.view.state.money).toBe(sb.state.money + 30)
    await run(authorization, sb, "history.undo")
    const fresh = await run(authorization, sb, "economy.adjustBalance", { mode: "add", amount: 1 })
    expect(fresh.view.redoDepth).toBe(0)
    expect((await run(authorization, sb, "history.redo")).body.ok).toBe(false)
  })

  it("DBG-I-30: excluir cenário remove documentos debug* e mantém o resto", async () => {
    enable()
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    await run(authorization, sb, "snapshot.create", { label: "x" })
    await run(authorization, sb, "economy.adjustBalance", { mode: "add", amount: 1 })
    const del = await run(authorization, sb, "sandbox.delete")
    expect(del.status).toBe(200)
    expect(fakeDb.pathsWithPrefix("debugSandboxes/")).toEqual([])
    expect(fakeDb.pathsWithPrefix("debugSnapshots/")).toEqual([])
    const status = await getDebug(authorization)
    expect(status.body.sandboxes).toEqual([])
  })

  it("DBG-I-31: limite de 5 cenários por usuário", async () => {
    enable()
    const { authorization } = registerTestUser(OWNER)
    for (let i = 0; i < 5; i++) await newSandbox(authorization, { name: `S${i}`, origin: "blank", seed: 10 + i })
    const sixth = await postDebug(authorization, { command: "sandbox.create", args: { name: "S6", origin: "blank" } })
    expect(sixth.body.ok).toBe(false)
    expect(sixth.body.error?.code).toBe("LIMIT")
  })
})

describe("JSON: exportação, importação, replay e regressão", () => {
  async function exportedScenario(authorization: string) {
    const sb = await newSandbox(authorization)
    await run(authorization, sb, "population.fill", { targetPopulation: 12, respectInfrastructure: false })
    await run(authorization, sb, "economy.setTaxRate", { tax: "income.MIDDLE", rate: 20 })
    await run(authorization, sb, "time.advance", { minutes: 720 })
    await run(authorization, sb, "economy.adjustBalance", { mode: "add", amount: 77 })
    const res = await getDebug(authorization, `?sandboxId=${sb.id}&export=scenario`)
    expect(res.status).toBe(200)
    return res.body.scenario as ScenarioFile
  }

  it("DBG-I-32: cenário exportado (B) não contém credenciais nem uid", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const scenario = await exportedScenario(authorization)
    expect(findForbiddenKeys(scenario)).toEqual([])
    expect(JSON.stringify(scenario)).not.toContain(OWNER)
    expect(scenario.commands.map((c) => c.command)).toEqual(["population.fill", "economy.setTaxRate", "time.advance", "economy.adjustBalance"])
  })

  it("DBG-I-33: importar com replay reproduz o estado final esperado", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const scenario = await exportedScenario(authorization)
    const res = await postDebug(authorization, { command: "scenario.import", args: { scenario, replay: true } })
    expect(res.status).toBe(201)
    const report = res.body.report as { replay: { executed: number; errors: unknown[] }; comparison: { metric: string; pass: boolean; expected: number; actual: number }[] }
    expect(report.replay.errors).toEqual([])
    expect(report.replay.executed).toBe(4)
    const failing = report.comparison.filter((c) => !c.pass)
    expect(failing).toEqual([])
    // Gerador com semente por comando → replay idêntico, não só dentro da tolerância.
    for (const c of report.comparison) expect(c.actual).toBe(c.expected)
    const imported = res.body.sandbox as View
    expect(imported.state.citizens.length).toBe(scenario.expectedFinalState?.citizens)
  })

  it("DBG-I-34: importação inválida é recusada com prévia de erros e nada é criado", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const scenario = await exportedScenario(authorization)
    const countBefore = fakeDb.pathsWithPrefix("debugSandboxes/").length
    const bad = structuredClone(scenario) as unknown as Record<string, unknown>
    bad.registryVersion = "00.0.0"
    ;(bad.commands as Record<string, unknown>[]).push({ command: "db.dropAll", args: {}, simulatedAt: Number.MAX_SAFE_INTEGER })
    ;((bad.initialState as Record<string, unknown>).city as Record<string, unknown>).ownerId = OWNER
    const res = await postDebug(authorization, { command: "scenario.import", args: { scenario: bad } })
    expect(res.status).toBe(400)
    const issues = (res.body.issues as { path: string }[]).map((i) => i.path)
    expect(issues).toContain("registryVersion")
    expect(issues.some((p) => p.startsWith("commands["))).toBe(true)
    expect(issues.some((p) => p.endsWith(".ownerId"))).toBe(true)
    expect(fakeDb.pathsWithPrefix("debugSandboxes/").length).toBe(countBefore)
  })

  it("DBG-I-35: perfil de regressão (C) passa; resultado adulterado falha", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const scenario = await exportedScenario(authorization)
    const profile = buildRegressionProfile({ scenario, testId: "dbg-i-35", description: "teste", render: null, viewport: null })
    const ok = await postDebug(authorization, { command: "regression.run", args: { profile } })
    expect(ok.status).toBe(201)
    expect((ok.body.report as { passed: boolean }).passed).toBe(true)
    const tampered = structuredClone(profile)
    tampered.expectedResults = { ...tampered.expectedResults, citizens: 9999 }
    const bad = await postDebug(authorization, { command: "regression.run", args: { profile: tampered } })
    const report = bad.body.report as { passed: boolean; results: { metric: string; pass: boolean }[] }
    expect(report.passed).toBe(false)
    expect(report.results.find((r) => r.metric === "citizens")?.pass).toBe(false)
  })

  it("DBG-I-36: presets usam comandos reais", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const r = await run(authorization, sb, "scenario.applyPreset", { presetId: "night1800" })
    expect(r.view.state.clock).toMatchObject({ hour: 18, minute: 0 })
    expect(r.view.state.money).toBe(sb.state.money) // economia não processada no preset
  })
})

describe("desempenho", () => {
  it("DBG-I-39: 2.000 cidadãos sintéticos + 1 ano em passos diários dentro do orçamento de tempo e do documento", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    await run(authorization, sb, "godMode.set", { option: "freeConstruction", enabled: true })
    let houses = 0
    for (let z = 0; z < 32 && houses < 160; z += 2) {
      for (let x = 0; x < 32 && houses < 160; x += 2) {
        const r = await postDebug(authorization, { command: "buildings.build", sandboxId: sb.id, args: { buildingType: "SMALL_APARTMENT", x, z } })
        resetRateLimits()
        if (r.body.ok) houses++
      }
    }
    expect(houses).toBeGreaterThanOrEqual(145) // 14 moradores por prédio
    const started = performance.now()
    const filled = await run(authorization, sb, "population.fill", { targetPopulation: 2000, respectInfrastructure: false })
    const year = await run(authorization, sb, "time.advance", { minutes: 1440 * 365, granularity: "day" })
    const elapsed = performance.now() - started
    expect(filled.view.state.citizens.length).toBeGreaterThanOrEqual(1900)
    expect(year.status).toBe(200)
    expect(year.view.state.clock.day).toBe(sb.state.clock.day + 365)
    expect(year.view.integrity.ok).toBe(true)
    expect(year.view.sizeBytes).toBeLessThan(900_000)
    expect(elapsed).toBeLessThan(20_000)
  }, 60_000)
})

describe("cobertura do registro", () => {
  it("DBG-I-37: todo comando de servidor do registro tem execução real (nenhum controle falso)", async () => {
    enable()
    freezeTime(T0)
    const { authorization } = registerTestUser(OWNER)
    const sb = await newSandbox(authorization)
    const doc = fakeDb.read<SandboxDoc>(`debugSandboxes/${OWNER}__${sb.id}`)!
    const SERVICE_LEVEL = new Set(["sandbox.delete", "snapshot.create", "snapshot.restore", "snapshot.delete", "history.undo", "history.redo"])
    const unhandled: string[] = []
    for (const def of COMMANDS.filter((c) => c.executor === "server" && c.scope === "SANDBOX" && !SERVICE_LEVEL.has(c.id))) {
      try {
        await applySandboxCommand(structuredClone(doc), def.id, {}, { realNow: Date.now(), commit: "local" })
      } catch (err) {
        if (err instanceof Error && err.message.includes("sem handler")) unhandled.push(def.id)
      }
    }
    expect(unhandled).toEqual([])
    // Os comandos de nível de serviço também respondem pela rota (sem 400 de "desconhecido").
    for (const id of SERVICE_LEVEL) expect(COMMANDS.some((c) => c.id === id)).toBe(true)
  })

  it("DBG-I-38: coeficientes padrão continuam idênticos aos da Sprint 01", () => {
    expect(computeBudget({ buildings: [building("HOSPITAL", 1, 1)], citizens: [], regions: [], policy: structuredClone(DEFAULT_POLICY) }).expenses.upkeep)
      .toBe(toCents(1500 * DEFAULT_BUDGET_COEFFICIENTS.municipalUpkeepRatePerDay))
  })
})

// ---------------------------------------------------------------------------
// game.action (02.1 — integração do cenário ativo com o jogo): as ações normais
// do jogo (menu de construção, demolir, Gabinete…) rodam no CENÁRIO pelo mesmo
// validador e motor de lib/game/server.ts, com revisão, histórico, desfazer e
// replay. A cidade oficial nunca é escrita.
// ---------------------------------------------------------------------------
describe("game.action: ações normais do jogo no cenário ativo", () => {
  async function clonedSandbox(occupied = false) {
    enable()
    freezeTime(T0)
    resetRateLimits()
    const seeded = seedCity(OWNER, { buildings: familyTownBuildings({ occupied }), money: 50_000 })
    const sb = await newSandbox(seeded.authorization, { name: "Ações", origin: "cloneOwnCity" })
    return { ...seeded, sb }
  }

  async function act(authorization: string, sb: View, action: Record<string, unknown>) {
    const res = await postDebug(authorization, { command: "game.action", sandboxId: sb.id, expectedRevision: sb.revision, args: { action } })
    return { status: res.status, body: res.body, view: (res.body.sandbox ?? sb) as View }
  }

  it("DBG-I-40: BUILD, ROTATE, MOVE, terreno, regiões, CLOSE/OPEN, VACATE, DEMOLISH, SET_POLICY e RENAME_CITY mudam só o cenário", async () => {
    const { authorization, sb: initial } = await clonedSandbox(true)
    const officialBefore = structuredClone(readCity(OWNER))
    const writesBefore = fakeDb.writesTo(`cities/${OWNER}`).length
    let sb = initial
    const steps: Array<[Record<string, unknown>, (v: View) => void]> = [
      [{ type: "BUILD", buildingType: "SHOP", x: 7, z: 11, rotation: 0 }, (v) => expect(v.state.buildings.some((b) => b.type === "SHOP" && b.x === 7 && b.z === 11)).toBe(true)],
      [{ type: "ROTATE", x: 7, z: 11, rotation: 1 }, (v) => expect(v.state.buildings.find((b) => b.x === 7 && b.z === 11)?.rotation).toBe(1)],
      [{ type: "MOVE", x: 7, z: 11, toX: 8, toZ: 11, rotation: 1 }, (v) => expect(v.state.buildings.some((b) => b.type === "SHOP" && b.x === 8 && b.z === 11)).toBe(true)],
      [{ type: "SET_TERRAIN", x: 15, z: 15, terrain: "WATER" }, (v) => expect(JSON.stringify(v.state)).toContain("WATER")],
      [{ type: "DEMARCATE_REGION", region: { id: "region_t1", name: "Centro", zone: "RESIDENTIAL", citizenClass: "MIDDLE", tiles: [{ x: 12, z: 12 }], createdAt: new Date(T0).toISOString() } }, (v) => expect(v.state.regions.some((r) => r.id === "region_t1")).toBe(true)],
      [{ type: "DELETE_REGION", regionId: "region_t1" }, (v) => expect(v.state.regions.some((r) => r.id === "region_t1")).toBe(false)],
      [{ type: "CLOSE", x: 6, z: 11 }, (v) => expect(v.state.buildings.find((b) => b.x === 6 && b.z === 11)?.closed).toBe(true)],
      [{ type: "OPEN", x: 6, z: 11 }, (v) => expect(v.state.buildings.find((b) => b.x === 6 && b.z === 11)?.closed).toBeFalsy()],
      [{ type: "VACATE", x: 5, z: 11 }, (v) => expect(v.state.buildings.find((b) => b.x === 5 && b.z === 11)?.occupied).toBeFalsy()],
      [{ type: "DEMOLISH", x: 8, z: 11 }, (v) => expect(v.state.buildings.some((b) => b.x === 8 && b.z === 11)).toBe(false)],
      [{ type: "SET_POLICY", policy: { ...structuredClone(DEFAULT_POLICY), taxRate: 20, classTaxRates: { LOW: 20, MIDDLE: 20, HIGH: 20 } } }, (v) => expect(v.state.policy.classTaxRates.LOW).toBe(20)],
      [{ type: "RENAME_CITY", name: "Vila Cenário" }, (v) => expect((v as unknown as { name: string; city: { name: string } }).city.name).toBe("Vila Cenário")],
    ]
    for (const [action, check] of steps) {
      const r = await act(authorization, sb, action)
      expect({ type: action.type, status: r.status, ok: r.body.ok, error: r.body.error }).toEqual({ type: action.type, status: 200, ok: true, error: undefined })
      expect(r.view.revision).toBe(sb.revision + 1)
      expect(r.view.history[0]).toMatchObject({ command: "game.action", result: "OK" })
      check(r.view)
      sb = r.view
    }
    expect(fakeDb.writesTo(`cities/${OWNER}`).length).toBe(writesBefore)
    expect(readCity(OWNER)).toEqual(officialBefore)
  })

  it("DBG-I-41: ações automáticas (OCCUPY, ARRIVE_*, SYNC_TIME_STAGE) e ações inválidas são recusadas sem mudar revisão", async () => {
    const { authorization, sb } = await clonedSandbox()
    for (const action of [{ type: "OCCUPY", x: 5, z: 11 }, { type: "ARRIVE_WORK", citizenId: "c1" }, { type: "ARRIVE_HOME", citizenId: "c1" }, { type: "SYNC_TIME_STAGE" }]) {
      const r = await act(authorization, sb, action)
      expect(r.body.ok).not.toBe(true)
      expect(r.body.error?.code).toBe("REJECTED")
      expect(String(r.body.error?.message)).toContain("automática")
    }
    const invalid = await act(authorization, sb, { type: "BUILD", buildingType: "SHOP", x: -3, z: 999 })
    expect(invalid.status).toBe(400)
    const unknown = await act(authorization, sb, { type: "DROP_TABLE" })
    expect(unknown.status).toBe(400)
    const view = await getDebug(authorization, `?sandboxId=${sb.id}`)
    expect((view.body.sandbox as View).revision).toBe(sb.revision)
    expect(fakeDb.writesTo(`cities/${OWNER}`).length).toBe(0)
  })

  it("DBG-I-42: desfazer reverte a ação; exportar/importar com replay reproduz a construção", async () => {
    const { authorization, sb } = await clonedSandbox()
    const built = await act(authorization, sb, { type: "BUILD", buildingType: "SHOP", x: 7, z: 11, rotation: 0 })
    expect(built.body.ok).toBe(true)
    const undone = await run(authorization, built.view, "history.undo")
    expect(undone.view.state.buildings.some((b) => b.x === 7 && b.z === 11)).toBe(false)
    const redone = await run(authorization, undone.view, "history.redo")
    expect(redone.view.state.buildings.some((b) => b.x === 7 && b.z === 11)).toBe(true)
    const exported = await getDebug(authorization, `?sandboxId=${sb.id}&export=scenario`)
    const scenario = exported.body.scenario as ScenarioFile
    expect(scenario.commands.map((c) => c.command)).toContain("game.action")
    const imported = await postDebug(authorization, { command: "scenario.import", args: { scenario, replay: true } })
    expect(imported.status).toBe(201)
    const report = imported.body.report as { replay: { errors: unknown[] }; comparison: { pass: boolean }[] }
    expect(report.replay.errors).toEqual([])
    expect(report.comparison.every((c) => c.pass)).toBe(true)
    expect((imported.body.sandbox as View).state.buildings.some((b) => b.type === "SHOP" && b.x === 7 && b.z === 11)).toBe(true)
  })
})

describe("integridade em cenários sucessivos (prompt 13 — não confundir com KD-22)", () => {
  it("DBG-I-43: 5 cenários seguidos da MESMA cidade oficial com 4 inconsistências → cada um tem exatamente 4, sem acúmulo, sem cidadão duplicado e sem alterar o save oficial", async () => {
    enable()
    freezeTime(T0)
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    // 4 moradores válidos + 4 órfãos (residência b_bfdryauc demolida — o
    // estado que o KD-22 deixa na cidade oficial; aqui é só o dado de entrada).
    const residents = [1, 2, 3, 4].map((n) => citizen(`res${n}`, house.id))
    const orphans = [1, 2, 3, 4].map((n) => citizen(`orph${n}`, "b_bfdryauc"))
    const { authorization } = seedCity(OWNER, { buildings, citizens: [...residents, ...orphans] })
    const officialBefore = readCity(OWNER)
    const officialWritesBefore = fakeDb.writesTo(`cities/${OWNER}`).length
    const officialIds = [...residents, ...orphans].map((c) => c.id).sort()
    const created: View[] = []
    for (let i = 0; i < 5; i++) {
      resetRateLimits()
      const sb = await newSandbox(authorization, { name: `Cópia ${i + 1}`, origin: "cloneOwnCity" })
      created.push(sb)
      // Cada cenário nasce da cidade OFICIAL (não do cenário anterior).
      const ids = sb.state.citizens.map((c) => c.id)
      expect(ids).toHaveLength(8)
      expect(new Set(ids).size).toBe(8)
      expect([...ids].sort()).toEqual(officialIds)
      expect(sb.integrity.issues).toHaveLength(4)
      expect((sb.integrity.issues as { code: string; entity: string }[]).map((x) => `${x.code}:${x.entity}`).sort()).toEqual(
        ["orph1", "orph2", "orph3", "orph4"].map((id) => `referentialIntegrity:${id}`),
      )
      // O cenário anterior continua vivo e evoluindo (relógio + salto de 1 dia
      // com toda a simulação ligada) enquanto o próximo é criado.
      const advanced = await run(authorization, sb, "time.advance", { minutes: 1440 })
      expect(advanced.status).toBe(200)
      expect(advanced.view.integrity.issues).toHaveLength(4)
      expect((await run(authorization, advanced.view, "time.resume")).status).toBe(200)
    }
    // Documento persistido de cada cenário = 4 (o backend não acumula entre cenários).
    for (const sb of created) {
      const doc = fakeDb.read<{ integrity: { issues: unknown[] }; city: { citizens: { id: string }[] } }>(`debugSandboxes/${OWNER}__${sb.id}`)!
      expect(doc.integrity.issues).toHaveLength(4)
      expect(new Set(doc.city.citizens.map((c) => c.id)).size).toBe(doc.city.citizens.length)
      expect(doc.city.citizens).toHaveLength(8)
    }
    // Save oficial byte a byte igual e nenhuma escrita em cities/*.
    expect(readCity(OWNER)).toEqual(officialBefore)
    expect(fakeDb.writesTo(`cities/${OWNER}`).length).toBe(officialWritesBefore)
  })
})

describe("integridade: contagem real além do limite armazenado (prompt 14, extensão aditiva)", () => {
  function seedManyOrphans(count: number) {
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    const residents = [1, 2, 3, 4].map((n) => citizen(`res${n}`, house.id))
    const orphans = Array.from({ length: count }, (_, n) => citizen(`orph${String(n).padStart(3, "0")}`, "b_bfdryauc"))
    return { house, seeded: seedCity(OWNER, { buildings, citizens: [...residents, ...orphans] }) }
  }

  it("DBG-I-44: com 60 inconsistências (> 50 guardadas) o relatório traz total real e a recusa usa a contagem REAL — demolir casa ocupada (+4) é recusado", async () => {
    enable()
    freezeTime(T0)
    const { house, seeded } = seedManyOrphans(60)
    const officialBefore = readCity(OWNER)
    const sb = await newSandbox(seeded.authorization, { name: "Muitos órfãos", origin: "cloneOwnCity" })
    const integrity = sb.integrity as { ok: boolean; issues: unknown[]; total?: number; truncated?: boolean; storedLimit?: number }
    expect(integrity.issues).toHaveLength(50) // lista guardada continua limitada (compatível)
    expect(integrity).toMatchObject({ ok: false, total: 60, truncated: true, storedLimit: 50 })
    // Com a contagem truncada, 50 → 50 passaria. Com a real, 60 → 64 é recusado.
    const demolish = await run(seeded.authorization, sb, "buildings.demolish", { x: house.x, z: house.z })
    expect(demolish.status).toBe(200)
    expect(demolish.body.ok).toBe(false)
    expect(demolish.body.error?.code).toBe("REJECTED")
    expect(demolish.body.error?.message).toContain("60 → 64")
    const after = (await getDebug(seeded.authorization, `?sandboxId=${sb.id}`)).body.sandbox as View
    expect(after.state.buildings.some((b) => b.id === house.id)).toBe(true) // estado intacto
    expect(after.state.citizens).toHaveLength(64)
    expect((after.integrity as { total?: number }).total).toBe(60)
    // Comando que não piora continua aceito; total segue real.
    const ok = await run(seeded.authorization, after, "economy.adjustBalance", { mode: "set", amount: 1234 })
    expect(ok.body.ok).toBe(true)
    expect((ok.view.integrity as { total?: number }).total).toBe(60)
    expect(readCity(OWNER)).toEqual(officialBefore) // oficial intacta, KD-22 não corrigido
  })

  it("DBG-I-45: GET ?integrity=all pagina TODAS as inconsistências sob demanda, sem gravar nada; parâmetros validados; isolamento por usuário", async () => {
    enable()
    freezeTime(T0)
    const { seeded } = seedManyOrphans(130)
    const sb = await newSandbox(seeded.authorization, { name: "Paginado", origin: "cloneOwnCity" })
    const writesBefore = fakeDb.writesTo(`debugSandboxes/${OWNER}__${sb.id}`).length
    const collected: { code: string; entity?: string; message: string }[] = []
    let offset: number | null = 0
    let pages = 0
    while (offset !== null) {
      const res = await getDebug(seeded.authorization, `?sandboxId=${sb.id}&integrity=all&offset=${offset}&limit=50`)
      expect(res.status).toBe(200)
      const body = res.body as unknown as { total: number; revision: number; offset: number; limit: number; nextOffset: number | null; issues: typeof collected }
      expect(body).toMatchObject({ total: 130, revision: sb.revision, offset, limit: 50 })
      expect(body.issues.length).toBeLessThanOrEqual(50)
      collected.push(...body.issues)
      offset = body.nextOffset
      pages++
    }
    expect(pages).toBe(3)
    expect(collected).toHaveLength(130)
    expect(new Set(collected.map((i) => i.entity)).size).toBe(130)
    // A primeira página coincide com a lista guardada (mesma ordem).
    expect(collected.slice(0, 50)).toEqual(sb.integrity.issues)
    // Padrão: limit 200 → tudo numa página.
    const all = (await getDebug(seeded.authorization, `?sandboxId=${sb.id}&integrity=all`)).body as unknown as { issues: unknown[]; nextOffset: number | null }
    expect(all.issues).toHaveLength(130)
    expect(all.nextOffset).toBeNull()
    for (const q of ["limit=0", "limit=501", "limit=abc", "offset=-1", "offset=1.5"]) {
      const bad = await getDebug(seeded.authorization, `?sandboxId=${sb.id}&integrity=all&${q}`)
      expect(bad.status).toBe(400)
      expect(bad.body.error?.code).toBe("INVALID")
    }
    const other = registerTestUser(OTHER)
    expect((await getDebug(other.authorization, `?sandboxId=${sb.id}&integrity=all`)).status).toBe(404)
    vi.stubEnv("DEBUGTOOLS_ENABLED", "false")
    expect((await getDebug(seeded.authorization, `?sandboxId=${sb.id}&integrity=all`)).status).toBe(403)
    expect(fakeDb.writesTo(`debugSandboxes/${OWNER}__${sb.id}`).length).toBe(writesBefore)
  })

  it("DBG-I-46: compatibilidade — documento anterior (integrity só {ok, issues}) continua legível; a visão recalcula total; a recusa usa o estado, não o armazenado", async () => {
    enable()
    freezeTime(T0)
    const { house, seeded } = seedManyOrphans(55)
    const sb = await newSandbox(seeded.authorization, { name: "Antigo", origin: "cloneOwnCity" })
    const path = `debugSandboxes/${OWNER}__${sb.id}`
    const doc = fakeDb.read<Record<string, unknown> & { integrity: { issues: unknown[] } }>(path)!
    // Formato anterior ao prompt 14: sem total/truncated/storedLimit e lista truncada.
    fakeDb.seed(path, { ...doc, integrity: { ok: false, issues: doc.integrity.issues.slice(0, 50) } })
    const view = (await getDebug(seeded.authorization, `?sandboxId=${sb.id}`)).body.sandbox as View
    expect(view.integrity.issues).toHaveLength(50)
    expect((view.integrity as { total?: number }).total).toBe(55)
    const demolish = await run(seeded.authorization, view, "buildings.demolish", { x: house.x, z: house.z })
    expect(demolish.body.error?.code).toBe("REJECTED")
    expect(demolish.body.error?.message).toContain("55 → 59")
  })
})

