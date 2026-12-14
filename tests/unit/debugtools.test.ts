import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  CATEGORY_ORDER,
  COMMANDS,
  COMMAND_BY_ID,
  ENTITY_INSPECTORS,
  EVENTS,
  GOD_MODE_RULES,
  MODULES,
  MODULE_BY_ID,
  PARAMETERS,
  PARAMETER_BY_ID,
  SCENARIO_PRESETS,
  coefficientKeyFor,
  modulesByCategory,
  registrySummary,
  searchRegistry,
  validateParameterValue,
} from "@/lib/debug/registry"
import { validateArgs, validateEnvelope } from "@/lib/debug/validation"
import { effectiveVirtualNow, minutesUntilDay, minutesUntilTimeOfDay, planAdvanceSteps, reanchor, simulatedLabel, MS_PER_GAME_MINUTE } from "@/lib/debug/time"
import { checkIntegrity, checkInvariant } from "@/lib/debug/invariants"
import {
  FORMAT_SCENARIO,
  findForbiddenKeys,
  validateConfigPatch,
  validateRegressionProfile,
  validateScenario,
  withinTolerance,
} from "@/lib/debug/contracts"
import { buildConfigPatch } from "@/lib/debug/exporters"
import { isDebugToolsEnabled, parseAllowlist, resolveDebugAccess } from "@/lib/debug/server/access"
import { RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS, checkRateLimit, resetRateLimits } from "@/lib/debug/server/rateLimit"
import { seededRandom } from "@/lib/debug/server/engine"
import { DEFAULT_BUDGET_COEFFICIENTS } from "@/lib/game/balance"
import { getGameMinuteOfDayPrecise } from "@/lib/game/clock"
import { resetVisualClock, setVisualClock, visualClockLabel, visualClockNow } from "@/lib/debug/visualClock"
import { DEBUGTOOLS_REGISTRY_VERSION, DEBUGTOOLS_SCHEMA_VERSION, GAME_VERSION } from "@/lib/debug/version"
import { building, citizen } from "../fixtures/cities"

// Matriz: DebugTools (DBG-xx) — registro, validação, contratos JSON, relógio
// virtual, invariantes e autorização (funções puras). Sprint 02.1.

describe("registro de módulos", () => {
  it("DBG-01: ids únicos e referências cruzadas válidas (módulo ↔ comando ↔ parâmetro ↔ evento)", () => {
    const ids = (list: readonly { id: string }[]) => new Set(list.map((x) => x.id)).size === list.length
    expect(ids(MODULES)).toBe(true)
    expect(ids(COMMANDS)).toBe(true)
    expect(ids(PARAMETERS)).toBe(true)
    expect(ids(EVENTS)).toBe(true)
    for (const m of MODULES) {
      // Um módulo pode exibir comandos de outro (ex.: Recursos usa construir/demolir), mas só registrados.
      for (const c of m.commands) expect(COMMAND_BY_ID.has(c), `${m.id} → ${c}`).toBe(true)
      for (const p of m.parameters) expect(PARAMETER_BY_ID.has(p), `${m.id} → ${p}`).toBe(true)
      for (const e of m.events) expect(EVENTS.some((ev) => ev.id === e), `${m.id} → ${e}`).toBe(true)
    }
    for (const c of COMMANDS) {
      expect(MODULE_BY_ID.has(c.moduleId), c.id).toBe(true)
      if (c.executor === "server") expect(MODULE_BY_ID.get(c.moduleId)?.commands, c.id).toContain(c.id)
    }
    for (const p of PARAMETERS) expect(MODULE_BY_ID.has(p.moduleId), p.id).toBe(true)
  })

  it("DBG-02: todo módulo tem nome, descrição, sprint, versão, dependências e critério", () => {
    for (const m of MODULES) {
      expect(m.name.length, m.id).toBeGreaterThan(2)
      expect(m.description.length, m.id).toBeGreaterThan(5)
      expect(m.responsibleSprint, m.id).toBeTruthy()
      expect(m.plannedVersion, m.id).toBeTruthy()
      expect(Array.isArray(m.dependencies)).toBe(true)
      expect(m.unlockCriteria, m.id).toBeTruthy()
      expect(m.securityRequirements.length, m.id).toBeGreaterThan(0)
    }
  })

  it("DBG-03: módulos bloqueados não têm comandos nem parâmetros (nenhum controle falso)", () => {
    const locked = MODULES.filter((m) => m.status === "LOCKED")
    expect(locked.length).toBeGreaterThan(20)
    for (const m of locked) {
      expect(m.commands, m.id).toEqual([])
      expect(m.parameters, m.id).toEqual([])
      expect(COMMANDS.filter((c) => c.moduleId === m.id), m.id).toEqual([])
    }
    for (const e of EVENTS.filter((ev) => ev.status === "LOCKED")) expect(e.plannedSprint, e.id).toBeTruthy()
  })

  it("DBG-04: categorias do roadmap visíveis desde a v1 com a sprint correta", () => {
    const expected: Record<string, string> = {
      "order.crime": "28",
      "order.corruption": "32",
      "politics.regimes": "36",
      "economy.industry": "11",
      "economy.banks": "14",
      "citizen.mode": "21",
      "citizen.needs": "24",
      "economy.private": "25",
      "citizen.families": "26",
      "order.justice": "31",
      "politics.military": "37",
      "politics.protests": "38",
      "services.health": "09",
      "simulation.engine": "00.4",
      "platform.persistence": "00.3",
    }
    for (const [id, sprint] of Object.entries(expected)) {
      expect(MODULE_BY_ID.get(id)?.status, id).toBe("LOCKED")
      expect(MODULE_BY_ID.get(id)?.responsibleSprint, id).toBe(sprint)
    }
    expect(MODULE_BY_ID.get("order.police")?.responsibleSprint).toBe("29–30")
    expect(MODULE_BY_ID.get("territory.chunks")?.plannedVersion).toBe("0.8.0")
    expect(MODULE_BY_ID.get("politics.elections")?.responsibleSprint).toContain("13")
    const groups = modulesByCategory().map((g) => g.category)
    for (const c of CATEGORY_ORDER) expect(groups, c).toContain(c)
  })

  it("DBG-05: desbloqueio progressivo — mecânicas existentes ativas, controles 00.3/00.4 bloqueados por item", () => {
    for (const id of ["economy.treasury", "economy.balancing", "population.core", "population.happiness", "utilities.resources", "buildings.core", "simulation.time", "visual.daynight", "visual.camera"]) {
      expect(MODULE_BY_ID.get(id), id).toBeDefined()
      expect(MODULE_BY_ID.get(id)?.status, id).not.toBe("LOCKED")
    }
    const time = MODULE_BY_ID.get("simulation.time")
    expect(time?.status).toBe("PARTIAL")
    expect(time?.lockedControls?.some((c) => c.sprint === "00.4")).toBe(true)
    const roads = MODULE_BY_ID.get("roads.maintenance")
    expect(roads?.lockedControls?.some((c) => c.sprint === "00.4")).toBe(true)
  })

  it("DBG-06: God Mode declara regras suspensas, escopo e término", () => {
    const godCmd = COMMAND_BY_ID.get("godMode.set")
    expect(godCmd?.permission).toBe("debug:godmode")
    const options = godCmd?.args.find((a) => a.name === "option")?.options ?? []
    expect(options.length).toBeGreaterThan(0)
    for (const { value: option } of options) {
      const rule = GOD_MODE_RULES[option]
      expect(rule?.rules.length, option).toBeGreaterThan(0)
      expect(rule?.scope, option).toContain("cenário")
      expect(rule?.end, option).toBeTruthy()
    }
  })

  it("DBG-07: parâmetros de balanceamento apontam para os coeficientes reais com o valor de fábrica", () => {
    const overridable = PARAMETERS.filter((p) => coefficientKeyFor(p.id))
    expect(overridable.length).toBe(7)
    for (const p of overridable) {
      expect(p.kind).toBe("BALANCING")
      expect(p.sourceFile).toBe("lib/game/balance.ts")
      expect(p.defaultValue).toBe(DEFAULT_BUDGET_COEFFICIENTS[coefficientKeyFor(p.id)!])
    }
    expect(validateParameterValue("balance.energyImportPrice", -1).ok).toBe(false)
    expect(validateParameterValue("balance.energyImportPrice", Number.NaN).ok).toBe(false)
    expect(validateParameterValue("balance.desconhecido", 1).ok).toBe(false)
    expect(validateParameterValue("balance.energyImportPrice", 0.4)).toEqual({ ok: true, value: 0.4 })
  })

  it("DBG-08: busca global sem acento encontra módulos bloqueados e comandos", () => {
    const corrupcao = searchRegistry("corrupcao")
    expect(corrupcao.some((h) => h.id === "order.corruption" && h.locked)).toBe(true)
    expect(searchRegistry("SALDO").some((h) => h.kind === "command" && h.id === "economy.adjustBalance")).toBe(true)
    expect(searchRegistry("   ")).toEqual([])
  })

  it("DBG-09: presets e inspetores só usam comandos registrados", () => {
    for (const p of SCENARIO_PRESETS) for (const s of p.steps) expect(COMMAND_BY_ID.get(s.command)?.executor, `${p.id}:${s.command}`).toBe("server")
    for (const e of ENTITY_INSPECTORS) for (const c of e.commands) expect(COMMAND_BY_ID.has(c), `${e.id}:${c}`).toBe(true)
    expect(ENTITY_INSPECTORS.map((e) => e.id).sort()).toEqual(["building", "chunk", "citizen", "region", "road"])
    expect(ENTITY_INSPECTORS.find((e) => e.id === "chunk")?.status).toBe("LOCKED")
    const summary = registrySummary()
    expect(summary.modules).toBe(summary.implemented + summary.partial + summary.locked)
  })
})

describe("validação do envelope (allowlist)", () => {
  const base = { commandId: "abc_12345", origin: "ui" }

  it("DBG-10: comando desconhecido, campos extras e args fora do esquema são recusados", () => {
    expect(validateEnvelope({ ...base, command: "eval", args: {} })).toMatchObject({ ok: false, code: "UNKNOWN_COMMAND" })
    expect(validateEnvelope({ ...base, command: "sandbox.recalculate", sandboxId: "sb_abcd", args: {}, extra: 1 }).ok).toBe(false)
    expect(validateEnvelope({ ...base, command: "economy.adjustBalance", sandboxId: "sb_abcd", args: { mode: "add", amount: 1, __proto__x: 1 } }).ok).toBe(false)
    expect(validateEnvelope({ ...base, commandId: "x", command: "sandbox.recalculate", sandboxId: "sb_abcd" }).ok).toBe(false)
    expect(validateEnvelope({ ...base, command: "sandbox.recalculate", sandboxId: "../cities/u1" }).ok).toBe(false)
    expect(validateEnvelope([]).ok).toBe(false)
  })

  it("DBG-11: tipos, faixas e opções dos argumentos", () => {
    const adjust = COMMAND_BY_ID.get("economy.adjustBalance")!
    expect(validateArgs(adjust, { mode: "add", amount: 10 }).ok).toBe(true)
    expect(validateArgs(adjust, { mode: "steal", amount: 10 }).ok).toBe(false)
    expect(validateArgs(adjust, { mode: "add", amount: "10" }).ok).toBe(false)
    expect(validateArgs(adjust, { mode: "add", amount: Number.POSITIVE_INFINITY }).ok).toBe(false)
    const step = COMMAND_BY_ID.get("time.step")!
    expect(validateArgs(step, { ticks: 1.5 }).ok).toBe(false)
    expect(validateArgs(step, { ticks: 100_000 }).ok).toBe(false)
  })

  it("DBG-12: comandos de cliente nunca são aceitos pelo servidor; comando de cenário exige sandboxId", () => {
    expect(validateEnvelope({ ...base, command: "visual.setClock", args: { mode: "real" } }).ok).toBe(false)
    expect(validateEnvelope({ ...base, command: "economy.adjustBalance", args: { mode: "zero" } }).ok).toBe(false)
    const ok = validateEnvelope({ ...base, command: "economy.adjustBalance", sandboxId: "sb_abcd", args: { mode: "zero" } })
    expect(ok.ok).toBe(true)
  })
})

describe("relógio virtual do cenário", () => {
  it("DBG-13: pausado congela; velocidade multiplica; reancorar preserva o instante", () => {
    const sim = { paused: false, speed: 10, anchorRealMs: 1_000, anchorVirtualMs: 50_000 }
    expect(effectiveVirtualNow(sim, 2_000)).toBe(60_000)
    expect(effectiveVirtualNow({ ...sim, paused: true }, 9_999_999)).toBe(50_000)
    expect(effectiveVirtualNow(sim, 0)).toBe(50_000) // relógio real para trás não rebobina
    const re = reanchor(sim, 5_000, 70_000)
    expect(effectiveVirtualNow(re, 5_000)).toBe(70_000)
    expect(MS_PER_GAME_MINUTE).toBe(1_000)
  })

  it("DBG-14: próximo hh:mm nunca é zero nem negativo; dia passado → null", () => {
    const start = 0
    // relógio do jogo começa às 07:00 do dia 1
    expect(simulatedLabel(start, 0)).toBe("Dia 1 07:00")
    expect(minutesUntilTimeOfDay(start, 0, 18, 0)).toBe(660)
    expect(minutesUntilTimeOfDay(start, 0, 7, 0)).toBe(1440)
    expect(minutesUntilTimeOfDay(start, 0, 6, 0)).toBe(1380)
    expect(minutesUntilDay(start, 0, 1)).toBeNull()
    expect(minutesUntilDay(start, 0, 3)).toBe(2880)
  })

  it("DBG-15: salto em passos cobre exatamente o total", () => {
    expect(planAdvanceSteps(1500, "day")).toEqual([1440, 60])
    expect(planAdvanceSteps(130, "hour")).toEqual([60, 60, 10])
    expect(planAdvanceSteps(99, "single")).toEqual([99])
    expect(planAdvanceSteps(1440 * 365, "day").reduce((a, b) => a + b, 0)).toBe(1440 * 365)
  })

  it("DBG-16: gerador com semente é determinístico e em [0,1)", () => {
    const a = seededRandom(42)
    const b = seededRandom(42)
    const seqA = Array.from({ length: 100 }, () => a())
    expect(Array.from({ length: 100 }, () => b())).toEqual(seqA)
    expect(seqA.every((x) => x >= 0 && x < 1)).toBe(true)
    expect(seededRandom(43)()).not.toBe(seqA[0])
  })
})

describe("invariantes", () => {
  it("DBG-17: integridade referencial, ids duplicados e casas ocupadas sem moradores", () => {
    const house = building("HOUSE", 5, 5, { id: "h1", occupied: true })
    const ok = checkIntegrity({ money: 10, buildings: [house], citizens: [citizen("c1", "h1")] })
    expect(ok.ok).toBe(true)
    expect(checkInvariant("referentialIntegrity", { money: 0, buildings: [house], citizens: [citizen("c1", "ghost")] }).length).toBeGreaterThan(0)
    expect(checkInvariant("noDuplicateIds", { money: 0, buildings: [house, { ...house }], citizens: [] }).length).toBeGreaterThan(0)
    expect(checkInvariant("occupiedHomesHaveCitizens", { money: 0, buildings: [house], citizens: [] }).length).toBeGreaterThan(0)
    expect(checkInvariant("moneyFinite", { money: Number.NaN, buildings: [], citizens: [] }).length).toBe(1)
    expect(checkInvariant("buildingsInsideMap", { money: 0, buildings: [building("HOUSE", 99, 0)], citizens: [] }).length).toBe(1)
  })
})

describe("contratos JSON", () => {
  it("DBG-18: patch A contém só diferenças efetivas, com origem, unidade e autoridade", () => {
    const patch = buildConfigPatch({
      overrides: { "balance.energyImportPrice": 0.5, "balance.waterImportPrice": DEFAULT_BUDGET_COEFFICIENTS.waterImportPrice },
      baseCommit: "abc1234",
      profileName: "P",
      description: "D",
      reason: "teste",
      authority: "owner",
    })
    expect(patch.changes).toHaveLength(1)
    expect(patch.changes[0]).toMatchObject({
      parameterId: "balance.energyImportPrice",
      sourceFile: "lib/game/balance.ts",
      previousValue: DEFAULT_BUDGET_COEFFICIENTS.energyImportPrice,
      newValue: 0.5,
      authority: "owner",
      requiresRestart: false,
    })
    expect(patch).toMatchObject({ schemaVersion: DEBUGTOOLS_SCHEMA_VERSION, registryVersion: DEBUGTOOLS_REGISTRY_VERSION, gameVersion: GAME_VERSION })
    expect(validateConfigPatch(patch, "abc1234").ok).toBe(true)
  })

  it("DBG-19: importação valida versão, commit, ids, faixas e valor anterior; nunca código", () => {
    const patch = buildConfigPatch({ overrides: { "balance.energyImportPrice": 0.5 }, baseCommit: "abc1234", profileName: "P", description: "D", reason: "r", authority: "o" })
    const otherCommit = validateConfigPatch(patch, "fff0000")
    expect(otherCommit.ok).toBe(true)
    expect(otherCommit.issues.some((i) => i.level === "warning" && i.path === "baseCommit")).toBe(true)
    const bad = structuredClone(patch)
    bad.changes[0].previousValue = 999
    bad.changes.push({ ...bad.changes[0], parameterId: "lib.eval", previousValue: 0 })
    bad.changes.push({ ...patch.changes[0], parameterId: "balance.waterImportPrice", previousValue: DEFAULT_BUDGET_COEFFICIENTS.waterImportPrice, newValue: -5 })
    const r = validateConfigPatch(bad, "abc1234")
    expect(r.ok).toBe(false)
    expect(r.value).toBeNull()
    const paths = r.issues.filter((i) => i.level === "error").map((i) => i.path)
    // Valor anterior diferente do original atual = base diferente → aviso na prévia (nunca sobrescrita silenciosa).
    expect(r.issues.some((i) => i.level === "warning" && i.path === "changes[0].previousValue")).toBe(true)
    expect(paths.some((p) => p.startsWith("changes[1]"))).toBe(true)
    expect(paths.some((p) => p.startsWith("changes[2]"))).toBe(true)
    expect(validateConfigPatch({ ...patch, schemaVersion: 99 }, "abc1234").ok).toBe(false)
    expect(validateConfigPatch({ ...patch, format: FORMAT_SCENARIO }, "abc1234").ok).toBe(false)
    expect(validateConfigPatch("function(){}", "abc1234").ok).toBe(false)
  })

  it("DBG-20: credenciais e identidade são detectadas em qualquer profundidade", () => {
    expect(findForbiddenKeys({ a: { b: [{ apiKey: "x" }] }, token: 1, safe: 2 })).toEqual(["$.a.b[0].apiKey", "$.token"])
    expect(findForbiddenKeys({ city: { ownerId: "u" } })).toEqual(["$.city.ownerId"])
    expect(findForbiddenKeys({ money: 1, buildings: [] })).toEqual([])
  })

  it("DBG-21: cenário B e perfil C recusam formato errado e comandos fora da allowlist", () => {
    expect(validateScenario({ format: "x" }, "local").ok).toBe(false)
    expect(validateRegressionProfile({ format: "x" }, "local").ok).toBe(false)
  })

  it("DBG-22: tolerâncias absolutas e relativas", () => {
    expect(withinTolerance(100, 104, { mode: "relative", value: 0.05 })).toBe(true)
    expect(withinTolerance(100, 106, { mode: "relative", value: 0.05 })).toBe(false)
    expect(withinTolerance(3, 5, { mode: "absolute", value: 2 })).toBe(true)
    expect(withinTolerance(3, 3.0001, undefined)).toBe(false)
    expect(withinTolerance(0, 0, { mode: "relative", value: 0.1 })).toBe(true)
  })
})

describe("autorização (servidor)", () => {
  it("DBG-23: precisa de DEBUGTOOLS_ENABLED=true exato E uid na allowlist; NODE_ENV não conta", () => {
    expect(isDebugToolsEnabled({ NODE_ENV: "development" })).toBe(false)
    expect(isDebugToolsEnabled({ DEBUGTOOLS_ENABLED: "1" })).toBe(false)
    expect(isDebugToolsEnabled({ DEBUGTOOLS_ENABLED: "true" })).toBe(true)
    expect(resolveDebugAccess("user01", { DEBUGTOOLS_ENABLED: "true" })).toMatchObject({ authorized: false, reason: "NOT_ALLOWED" })
    expect(resolveDebugAccess("user01", { DEBUGTOOLS_ALLOWED_UIDS: "user01", NODE_ENV: "development" })).toMatchObject({ authorized: false, reason: "DISABLED" })
    const full = resolveDebugAccess("user01", { DEBUGTOOLS_ENABLED: "true", DEBUGTOOLS_ALLOWED_UIDS: " user01 , user02:read " })
    expect(full.authorized).toBe(true)
    expect(full.permissions).toContain("debug:godmode")
    const reader = resolveDebugAccess("user02", { DEBUGTOOLS_ENABLED: "true", DEBUGTOOLS_ALLOWED_UIDS: "user01,user02:read" })
    expect(reader.permissions.sort()).toEqual(["debug:read", "debug:visual"])
    expect(parseAllowlist("").size).toBe(0)
    expect(parseAllowlist("x,user03:admin,user04:read:extra,../etc").size).toBe(0) // malformadas nunca ampliam acesso
    expect(parseAllowlist(undefined).size).toBe(0)
  })

  it("DBG-24: limite de taxa por janela e por usuário", () => {
    resetRateLimits()
    const t = 1_000_000
    for (let i = 0; i < RATE_LIMIT_MAX; i++) expect(checkRateLimit("u1", t)).toBe(true)
    expect(checkRateLimit("u1", t)).toBe(false)
    expect(checkRateLimit("u2", t)).toBe(true)
    expect(checkRateLimit("u1", t + RATE_LIMIT_WINDOW_MS + 1)).toBe(true)
    resetRateLimits()
  })
})

describe("relógio visual (DebugTools)", () => {
  const start = Date.UTC(2026, 0, 1)

  it("CLK-29: modo real devolve exatamente o instante real (comportamento da Sprint 02 intacto)", () => {
    resetVisualClock()
    for (const t of [start, start + 123_456, start + 86_400_000]) expect(visualClockNow(start, t)).toBe(t)
    expect(visualClockLabel()).toBeNull()
  })

  it("CLK-30: fixo mantém o horário; acelerado avança speed× a partir do horário escolhido", () => {
    const real = start + 5 * 60_000 // 07:05
    setVisualClock({ mode: "fixed", hour: 18, minute: 30 }, real)
    expect(getGameMinuteOfDayPrecise(start, visualClockNow(start, real))).toBeCloseTo(18 * 60 + 30, 6)
    expect(getGameMinuteOfDayPrecise(start, visualClockNow(start, real + 600_000))).toBeCloseTo(18 * 60 + 30, 6)
    setVisualClock({ mode: "accelerated", hour: 23, minute: 50, speed: 10 }, real)
    // 60 s reais × 10 = 600 min de jogo → 23:50 + 10 h = 09:50
    expect(getGameMinuteOfDayPrecise(start, visualClockNow(start, real + 60_000))).toBeCloseTo(9 * 60 + 50, 6)
    expect(visualClockLabel(real + 60_000)).toBe("10× · 09:50")
    resetVisualClock()
    expect(visualClockNow(start, real)).toBe(real)
  })

  it("CLK-31: só o céu e as janelas consomem o relógio visual (HUD, sincronização e servidor não)", () => {
    const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
    const importers = ["components/game/CityScene.tsx", "hooks/useDayNightVisual.ts"]
    for (const f of importers) expect(strip(readFileSync(f, "utf8"))).toMatch(/visualClockNow\(/)
    for (const f of ["hooks/useGame.tsx", "components/hud/GameHUD.tsx", "lib/game/server.ts", "lib/game/clock.ts", "lib/game/dayNight.ts"]) {
      expect(strip(readFileSync(f, "utf8")), f).not.toMatch(/visualClock/)
    }
  })
})

describe("documentação do registro", () => {
  // Regra permanente (PROMPT_MESTRE, "Integração com DebugTools"): cada sprint
  // atualiza o registro E a matriz. Este teste impede que um id novo fique
  // fora de docs/DEBUGTOOLS_MODULOS.md ou que o estado documentado divirja.
  const doc = readFileSync("docs/DEBUGTOOLS_MODULOS.md", "utf8")
  const label = { IMPLEMENTED: "✅ implementado", PARTIAL: "🟡 parcial", LOCKED: "🔒 bloqueado" } as const

  it("DBG-25: matriz documenta todo módulo, comando, parâmetro e evento com o estado do registro", () => {
    for (const m of MODULES) {
      const row = doc.split("\n").find((line) => line.includes(`| \`${m.id}\` |`))
      expect(row, m.id).toBeDefined()
      expect(row, m.id).toContain(label[m.status])
    }
    for (const c of COMMANDS) expect(doc, c.id).toContain(`| \`${c.id}\` |`)
    for (const p of PARAMETERS) expect(doc, p.id).toContain(`| \`${p.id}\` |`)
    for (const e of EVENTS) expect(doc, e.id).toContain(`| \`${e.id}\` |`)
    expect(doc).toContain(`Total: ${MODULES.length} módulos`)
  })
})
