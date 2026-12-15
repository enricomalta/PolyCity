import { describe, expect, it } from "vitest"
import { REGISTRY_HISTORY, registryHistoryIssues, registryProfile, supportedRegistryVersions } from "@/lib/debug/compatibility"
import { validateConfigPatch, validateRegressionProfile, validateScenario, type ContractIssue } from "@/lib/debug/contracts"
import { COMMANDS, PARAMETERS } from "@/lib/debug/registry"
import { DEBUGTOOLS_REGISTRY_VERSION } from "@/lib/debug/version"
import { COMPAT_VERSIONS, loadRegistryFixture, type JsonObject } from "../support/registryFixtures"

// Matriz: DebugTools (DBG-26..29) — tabela explícita de compatibilidade do
// registro (Sprint 02.1, prompt 18, opção C). Os arquivos em
// tests/fixtures/debugtools/registry-<versão>.json foram EXPORTADOS DE VERDADE
// pelos builds de cada versão (02.1.0 = ca3166e, 02.1.1 = 327efde,
// 02.1.2 = prompt 18) — não são arquivos escritos à mão.

type Json = JsonObject
const loadFixture = loadRegistryFixture

const errors = (issues: ContractIssue[]) => issues.filter((i) => i.level === "error")
const commandsOf = (file: Json) => (file.commands as { command: string }[]).map((c) => c.command)

describe("DebugTools — compatibilidade de versões do registro", () => {
  it("DBG-26: tabela explícita coerente; perfis 02.1.0/02.1.1/02.1.2 = comandos que existiam em cada versão", () => {
    expect(registryHistoryIssues()).toEqual([])
    expect(DEBUGTOOLS_REGISTRY_VERSION).toBe("02.1.2")
    expect(REGISTRY_HISTORY.map((r) => r.version)).toEqual([...COMPAT_VERSIONS])
    expect(supportedRegistryVersions()).toEqual([...COMPAT_VERSIONS])
    const profiles = COMPAT_VERSIONS.map((v) => {
      const lookup = registryProfile(v)
      if (!lookup.ok) throw new Error(lookup.message)
      return lookup.profile
    })
    // Contagens conferidas contra lib/debug/registry/commands.ts de cada commit.
    expect(profiles.map((p) => p.commands.size)).toEqual([42, 43, 44])
    expect(profiles[2].commands.size).toBe(COMMANDS.length)
    expect(profiles[0].commands.has("game.action")).toBe(false)
    expect(profiles[0].commands.has("traffic.completeTrips")).toBe(false)
    expect(profiles[1].commands.has("game.action")).toBe(true)
    expect(profiles[1].commands.has("traffic.completeTrips")).toBe(false)
    expect(profiles[2].commands.has("traffic.completeTrips")).toBe(true)
    for (const p of profiles) expect(p.parameters.size).toBe(PARAMETERS.length)
    expect(profiles.map((p) => p.status)).toEqual(["SUPPORTED", "SUPPORTED", "CURRENT"])
  })

  it.each(COMPAT_VERSIONS)("DBG-27 (%s): arquivos reais A, B e C exportados pela versão são aceitos e validados pelas regras dela", (version) => {
    const fx = loadFixture(version)
    for (const file of [fx.scenario, fx.patch, fx.profile]) expect(file.registryVersion).toBe(version)
    const results = [validateScenario(fx.scenario, "abc1234"), validateConfigPatch(fx.patch, "abc1234"), validateRegressionProfile(fx.profile, "abc1234")]
    for (const r of results) {
      expect(errors(r.issues)).toEqual([])
      expect(r.ok).toBe(true)
      const versionWarning = r.issues.some((i) => i.level === "warning" && i.path === "registryVersion")
      expect(versionWarning).toBe(version !== DEBUGTOOLS_REGISTRY_VERSION)
    }
    // Cada arquivo traz só o que a sua versão conhecia.
    expect(commandsOf(fx.scenario).includes("game.action")).toBe(version !== "02.1.0")
    expect(commandsOf(fx.scenario).includes("traffic.completeTrips")).toBe(version === "02.1.2")
  })

  it("DBG-28: comandos, argumentos e parâmetros validados individualmente pela versão do arquivo", () => {
    // Comando que não existia na versão declarada → recusado (o arquivo não pode tê-lo gerado).
    const trips = { command: "traffic.completeTrips", args: { batch: { trips: [{ type: "OCCUPY", x: 1, z: 1 }] } }, simulatedAt: 1767614520000 }
    const gameAction = { command: "game.action", args: { action: { type: "BUILD", buildingType: "SHOP", x: 9, z: 11, rotation: 0 } }, simulatedAt: 1767614520000 }
    const old0 = structuredClone(loadFixture("02.1.0").scenario)
    ;(old0.commands as unknown[]).push(gameAction)
    const r0 = validateScenario(old0, "abc1234")
    expect(r0.ok).toBe(false)
    expect(errors(r0.issues).map((i) => i.path)).toEqual(["commands[4].command"])
    expect(errors(r0.issues)[0].message).toContain("02.1.0")
    const old1 = structuredClone(loadFixture("02.1.1").scenario)
    ;(old1.commands as unknown[]).push(trips)
    const r1 = validateScenario(old1, "abc1234")
    expect(errors(r1.issues).map((i) => i.path)).toEqual([`commands[${(old1.commands as unknown[]).length - 1}].command`])
    // O mesmo comando é válido no arquivo da versão em que já existia.
    const cur = structuredClone(loadFixture("02.1.2").scenario)
    ;(cur.commands as unknown[]).push(gameAction)
    expect(validateScenario(cur, "abc1234").ok).toBe(true)
    // Eventos também seguem a versão.
    const ev = structuredClone(loadFixture("02.1.0").scenario)
    ev.events = [trips]
    expect(errors(validateScenario(ev, "abc1234").issues).map((i) => i.path)).toEqual(["events[0].command"])
    // Argumentos de arquivo antigo validados um a um (esquema do registro).
    const badArgs = structuredClone(loadFixture("02.1.0").scenario)
    ;(badArgs.commands as { args: Json }[])[3].args = { tax: "income.LOW", rate: "doze" }
    expect(errors(validateScenario(badArgs, "abc1234").issues).some((i) => i.path.startsWith("commands[3]"))).toBe(true)
    // Parâmetro desconhecido em patch antigo → recusado; valor fora da faixa → recusado.
    const patch = structuredClone(loadFixture("02.1.1").patch)
    ;(patch.changes as Json[])[0].parameterId = "balance.naoExiste"
    expect(errors(validateConfigPatch(patch, "abc1234").issues).map((i) => i.path)).toEqual(["changes[0].parameterId"])
    const range = structuredClone(loadFixture("02.1.0").patch)
    ;(range.changes as Json[])[0].newValue = -5
    expect(validateConfigPatch(range, "abc1234").ok).toBe(false)
    // Perfil C: comandos do próprio perfil seguem a versão do perfil…
    const prof = structuredClone(loadFixture("02.1.1").profile)
    ;(prof.commands as unknown[]).push(trips)
    expect(errors(validateRegressionProfile(prof, "abc1234").issues).some((i) => i.path.startsWith("commands[") && i.message.includes("02.1.1"))).toBe(true)
    // …e um perfil não pode embutir cenário de versão mais nova que a dele.
    const mixed = structuredClone(loadFixture("02.1.0").profile)
    mixed.initialScenario = loadFixture("02.1.2").scenario
    expect(errors(validateRegressionProfile(mixed, "abc1234").issues).map((i) => i.path)).toContain("initialScenario.registryVersion")
    // O inverso (perfil novo com cenário antigo) é coerente e aceito.
    const newer = structuredClone(loadFixture("02.1.2").profile)
    newer.initialScenario = loadFixture("02.1.0").scenario
    expect(validateRegressionProfile(newer, "abc1234").ok).toBe(true)
  })

  it.each(["00.0.0", "02.1.3", "02.2.0", "2.1.1", "", 2.11, null, undefined])("DBG-29 (%s): versão desconhecida, futura ou malformada é recusada (nunca aceita por padrão)", (version) => {
    const fx = loadFixture("02.1.0")
    for (const [file, validate] of [
      [fx.scenario, validateScenario],
      [fx.patch, validateConfigPatch],
      [fx.profile, validateRegressionProfile],
    ] as const) {
      const bad = structuredClone(file)
      if (version === undefined) delete bad.registryVersion
      else bad.registryVersion = version
      const r = validate(bad, "abc1234")
      expect(r.ok).toBe(false)
      expect(errors(r.issues).map((i) => i.path)).toContain("registryVersion")
    }
  })
})
