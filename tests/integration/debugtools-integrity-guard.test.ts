import { beforeEach, describe, expect, it, vi } from "vitest"
import { getDebug, postDebug } from "../support/api"
import { seedMathRandom } from "../support/rng"
import { freezeTime, T0 } from "../support/clock"
import { fakeDb } from "../support/firebaseAdminFake"
import { readCity, seedCity } from "../support/seed"
import { citizen, familyTownBuildings } from "../fixtures/cities"
import { resetRateLimits } from "@/lib/debug/server/rateLimit"
import type { CityState } from "@/types/city"

// Matriz: DebugTools (DBG-I-44, DBG-I-46) — guarda de integridade do
// DebugTools: um comando que AUMENTA as inconsistências é recusado, pela
// contagem REAL (não pela lista guardada, limitada a 50).
//
// Até o KD-22 ser corrigido (antecipado para a Sprint 02.1), o gatilho era o
// próprio defeito: DEMOLISH de residência ocupada criava 4 órfãos. Agora o
// motor não cria mais órfãos, então o comando que piora a integridade é
// SIMULADO só neste arquivo: com o valor-sentinela abaixo, "Ajustar saldo"
// injeta 4 moradores de uma construção inexistente depois do efeito real.
// O resto (rota, autorização, transação, contagem, recusa) é o código real.
const INJECT_ORPHANS = 4444
vi.mock("@/lib/debug/server/engine", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/debug/server/engine")>()
  return {
    ...original,
    applySandboxCommand: async (...args: Parameters<typeof original.applySandboxCommand>) => {
      const outcome = await original.applySandboxCommand(...args)
      const [sb, command, commandArgs] = args
      if (command === "economy.adjustBalance" && commandArgs.amount === INJECT_ORPHANS) {
        sb.city.citizens = [...sb.city.citizens, ...[1, 2, 3, 4].map((n) => citizen(`injetado${n}`, "b_injetada"))]
      }
      return outcome
    },
  }
})

const OWNER = "owner-debug-1"

interface View {
  id: string
  revision: number
  state: CityState
  integrity: { ok: boolean; issues: unknown[] }
}

function enable(allow = OWNER) {
  vi.stubEnv("DEBUGTOOLS_ENABLED", "true")
  vi.stubEnv("DEBUGTOOLS_ALLOWED_UIDS", allow)
}

async function newSandbox(authorization: string, args: Record<string, unknown>) {
  const res = await postDebug(authorization, { command: "sandbox.create", args })
  expect(res.status).toBe(201)
  return res.body.sandbox as View
}

async function run(authorization: string, sandbox: View, command: string, args: Record<string, unknown> = {}) {
  const res = await postDebug(authorization, { command, sandboxId: sandbox.id, args })
  return { status: res.status, body: res.body, view: res.body.sandbox as View }
}

function seedManyOrphans(count: number) {
  const buildings = familyTownBuildings({ occupied: true })
  const house = buildings.find((b) => b.type === "HOUSE")!
  const residents = [1, 2, 3, 4].map((n) => citizen(`res${n}`, house.id))
  const orphans = Array.from({ length: count }, (_, n) => citizen(`orph${String(n).padStart(3, "0")}`, "b_bfdryauc"))
  return { house, seeded: seedCity(OWNER, { buildings, citizens: [...residents, ...orphans] }) }
}

beforeEach(() => {
  resetRateLimits()
  seedMathRandom(7)
})

describe("integridade: contagem real além do limite armazenado (prompt 14, extensão aditiva)", () => {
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
    const worsening = await run(seeded.authorization, sb, "economy.adjustBalance", { mode: "set", amount: INJECT_ORPHANS })
    expect(worsening.status).toBe(200)
    expect(worsening.body.ok).toBe(false)
    expect(worsening.body.error?.code).toBe("REJECTED")
    expect(worsening.body.error?.message).toContain("60 → 64")
    const after = (await getDebug(seeded.authorization, `?sandboxId=${sb.id}`)).body.sandbox as View
    expect(after.state.buildings.some((b) => b.id === house.id)).toBe(true) // estado intacto
    expect(after.state.citizens).toHaveLength(64)
    expect(after.state.money).toBe(sb.state.money)
    expect((after.integrity as { total?: number }).total).toBe(60)
    // Comando que não piora continua aceito; total segue real.
    const ok = await run(seeded.authorization, after, "economy.adjustBalance", { mode: "set", amount: 1234 })
    expect(ok.body.ok).toBe(true)
    expect((ok.view.integrity as { total?: number }).total).toBe(60)
    // KD-22 corrigido: demolir a casa ocupada no cenário NÃO piora a integridade
    // (os 4 moradores saem pela regra do VACATE); os 60 órfãos legados ficam.
    const demolish = await run(seeded.authorization, ok.view, "buildings.demolish", { x: house.x, z: house.z })
    expect(demolish.body.ok).toBe(true)
    expect(demolish.view.state.citizens).toHaveLength(60)
    expect((demolish.view.integrity as { total?: number }).total).toBe(60)
    expect(readCity(OWNER)).toEqual(officialBefore) // oficial intacta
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
    const worsening = await run(seeded.authorization, view, "economy.adjustBalance", { mode: "set", amount: INJECT_ORPHANS })
    expect(worsening.body.error?.code).toBe("REJECTED")
    expect(worsening.body.error?.message).toContain("55 → 59")
    expect(view.state.buildings.some((b) => b.id === house.id)).toBe(true)
  })
})
