import { beforeEach, describe, expect, it, vi } from "vitest"
import { getDebug, postDebug } from "../support/api"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { freezeTime, T0 } from "../support/clock"
import { COMPAT_VERSIONS, loadRegistryFixture } from "../support/registryFixtures"
import { resetRateLimits } from "@/lib/debug/server/rateLimit"
import { DEBUGTOOLS_REGISTRY_VERSION } from "@/lib/debug/version"
import { MAX_COMMAND_LOG } from "@/lib/debug/server/engine"

// Matriz: DebugTools (DBG-I-47..50) — importação e replay, pela rota real
// /api/debug, dos arquivos A/B/C exportados pelos builds 02.1.0, 02.1.1 e
// 02.1.2 (tabela de compatibilidade, Sprint 02.1 prompt 18 — opção C).

const OWNER = "owner-compat-1"

interface Issue { level: string; path: string; message: string }
interface View {
  id: string
  state: { buildings: unknown[]; citizens: unknown[]; money: number }
  balanceOverrides: Record<string, number>
  history: { command: string; result: string; message: string }[]
  commandLogLength: number
  commandLogCapacity: number
  commandLogDropped: number
  undoDepth: number
}

function enable() {
  vi.stubEnv("DEBUGTOOLS_ENABLED", "true")
  vi.stubEnv("DEBUGTOOLS_ALLOWED_UIDS", OWNER)
}

beforeEach(() => {
  resetRateLimits()
  enable()
  freezeTime(T0)
})

describe("DebugTools — importação/replay de versões antigas do registro", () => {
  it.each(COMPAT_VERSIONS)("DBG-I-47 (%s): cenário B real é importado e o replay reproduz exatamente o estado final exportado", async (version) => {
    const { authorization } = registerTestUser(OWNER)
    const { scenario } = loadRegistryFixture(version)
    const res = await postDebug(authorization, { command: "scenario.import", args: { scenario, replay: true } })
    expect(res.status, JSON.stringify(res.body.issues ?? res.body.error)).toBe(201)
    const report = res.body.report as { replay: { executed: number; errors: unknown[] }; comparison: { metric: string; pass: boolean; expected: number; actual: number }[]; warnings: Issue[] }
    expect(report.replay.errors).toEqual([])
    expect(report.replay.executed).toBe((scenario.commands as unknown[]).length)
    expect(report.comparison.length).toBeGreaterThan(0)
    for (const c of report.comparison) expect(c.actual, c.metric).toBe(c.expected)
    expect(report.warnings.some((w) => w.path === "registryVersion")).toBe(version !== DEBUGTOOLS_REGISTRY_VERSION)
    const view = res.body.sandbox as View
    expect(view.state.buildings.length).toBe((scenario.expectedFinalState as { buildings: number }).buildings)
  })

  it.each(COMPAT_VERSIONS)("DBG-I-48 (%s): perfil de regressão C real passa (replay + resultados + invariantes)", async (version) => {
    const { authorization } = registerTestUser(OWNER)
    const { profile } = loadRegistryFixture(version)
    const res = await postDebug(authorization, { command: "regression.run", args: { profile } })
    expect(res.status, JSON.stringify(res.body.issues ?? res.body.error)).toBe(201)
    const report = res.body.report as { passed: boolean; replay: { errors: unknown[] }; results: { metric: string; pass: boolean }[]; invariants: { id: string; pass: boolean }[] }
    expect(report.replay.errors).toEqual([])
    expect(report.results.filter((r) => !r.pass)).toEqual([])
    expect(report.invariants.filter((i) => !i.pass)).toEqual([])
    expect(report.passed).toBe(true)
  })

  it.each(COMPAT_VERSIONS)("DBG-I-49 (%s): patch A real é aplicado num cenário pelo comando balance.applyPatch", async (version) => {
    const { authorization } = registerTestUser(OWNER)
    const { patch } = loadRegistryFixture(version)
    const created = await postDebug(authorization, { command: "sandbox.create", args: { name: "Compat", origin: "blank", seed: 4242 } })
    expect(created.status).toBe(201)
    const sb = created.body.sandbox as View
    const res = await postDebug(authorization, { command: "balance.applyPatch", sandboxId: sb.id, args: { patch } })
    expect(res.body.ok, JSON.stringify(res.body.error)).toBe(true)
    expect((res.body.sandbox as View).balanceOverrides).toEqual({ "balance.energyImportPrice": 0.5 })
  })

  it("DBG-I-50: arquivo incompatível com a própria versão ou de versão desconhecida é recusado e nada é criado", async () => {
    const { authorization } = registerTestUser(OWNER)
    const before = fakeDb.pathsWithPrefix("debugSandboxes/").length
    // 02.1.0 declarando um comando que só existe em 02.1.2.
    const forged = structuredClone(loadRegistryFixture("02.1.0").scenario)
    ;(forged.commands as unknown[]).push({ command: "traffic.completeTrips", args: { batch: { trips: [{ type: "OCCUPY", x: 1, z: 1 }] } }, simulatedAt: 1767614520000 })
    const r1 = await postDebug(authorization, { command: "scenario.import", args: { scenario: forged, replay: true } })
    expect(r1.status).toBe(400)
    expect((r1.body.issues as Issue[]).filter((i) => i.level === "error").map((i) => i.path)).toEqual(["commands[4].command"])
    // Versão futura/desconhecida.
    const future = structuredClone(loadRegistryFixture("02.1.2").profile)
    future.registryVersion = "02.1.3"
    resetRateLimits()
    const r2 = await postDebug(authorization, { command: "regression.run", args: { profile: future } })
    expect(r2.status).toBe(400)
    expect((r2.body.issues as Issue[]).map((i) => i.path)).toContain("registryVersion")
    expect(fakeDb.pathsWithPrefix("debugSandboxes/").length).toBe(before)
    // Patch de versão desconhecida também é recusado no cenário.
    resetRateLimits()
    const created = await postDebug(authorization, { command: "sandbox.create", args: { name: "Compat", origin: "blank", seed: 4242 } })
    const patch = structuredClone(loadRegistryFixture("02.1.1").patch)
    patch.registryVersion = "01.0.0"
    const r3 = await postDebug(authorization, { command: "balance.applyPatch", sandboxId: (created.body.sandbox as View).id, args: { patch } })
    expect(r3.body.ok).toBe(false)
    expect(r3.body.error).toMatchObject({ code: "INVALID" })
    expect((r3.body.error as { message: string }).message).toContain("registryVersion")
  })

  it("DBG-I-51 (pendência do limite de 500): operação que sai do registro de replay é sinalizada; exportação infiel B/C é recusada; restaurar volta a permitir", async () => {
    const { authorization } = registerTestUser(OWNER)
    const created = await postDebug(authorization, { command: "sandbox.create", args: { name: "Limite", origin: "blank", seed: 4242 } })
    const sb = created.body.sandbox as View
    expect(sb.commandLogCapacity).toBe(MAX_COMMAND_LOG)
    expect(sb.commandLogDropped).toBe(0)
    let view = sb
    for (let i = 0; i < MAX_COMMAND_LOG; i++) {
      resetRateLimits()
      const r = await postDebug(authorization, { command: "economy.adjustBalance", sandboxId: sb.id, args: { amount: 1 } })
      expect(r.body.ok).toBe(true)
      view = r.body.sandbox as View
    }
    // Exatamente no limite: registro ainda fiel, exportação permitida e sem aviso.
    expect(view.commandLogLength).toBe(MAX_COMMAND_LOG)
    expect(view.commandLogDropped).toBe(0)
    expect(view.history[0].message).not.toContain("Registro de replay no limite")
    resetRateLimits()
    const okExport = await getDebug(authorization, `?sandboxId=${sb.id}&export=scenario`)
    expect(okExport.status).toBe(200)
    expect(((okExport.body.scenario as { commands: unknown[] }).commands).length).toBe(MAX_COMMAND_LOG)
    // Uma operação a mais: a mais antiga sai do registro — explicitamente.
    resetRateLimits()
    const over = await postDebug(authorization, { command: "economy.adjustBalance", sandboxId: sb.id, args: { amount: 1 } })
    expect(over.body.ok).toBe(true)
    view = over.body.sandbox as View
    expect(view.commandLogLength).toBe(MAX_COMMAND_LOG)
    expect(view.commandLogDropped).toBe(1)
    expect(view.history[0].message).toContain("Registro de replay no limite (500): 1 operação(ões)")
    // A operação foi aplicada normalmente (nada de travar a mecânica).
    expect(view.state.money).toBe(sb.state.money + MAX_COMMAND_LOG + 1)
    resetRateLimits()
    const refused = await getDebug(authorization, `?sandboxId=${sb.id}&export=scenario`)
    expect(refused.status).toBe(409)
    expect(refused.body.error).toMatchObject({ code: "CONFLICT" })
    expect((refused.body.error as { message: string }).message).toContain("não pode mais ser exportado como replay fiel")
    // Desfazer volta ao estado anterior, cujo registro era completo → exportável de novo.
    expect(view.undoDepth).toBeGreaterThan(0)
    resetRateLimits()
    const undo = await postDebug(authorization, { command: "history.undo", sandboxId: sb.id, args: {} })
    expect(undo.body.ok).toBe(true)
    expect((undo.body.sandbox as View).commandLogDropped).toBe(0)
    resetRateLimits()
    const again = await getDebug(authorization, `?sandboxId=${sb.id}&export=scenario`)
    expect(again.status).toBe(200)
  }, 60_000)
})
