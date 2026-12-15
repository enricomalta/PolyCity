// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  ACTIVE_SCENARIO_STORAGE_KEY,
  activateScenario,
  deactivateScenario,
  getActiveScenario,
  receiveScenarioView,
  scenarioVirtualNow,
  sourceNow,
  storedScenarioId,
  subscribeActiveScenario,
} from "@/lib/debug/activeScenario"
import { resetVisualClock, setVisualClock, visualClockNow } from "@/lib/debug/visualClock"
import { INTEGRITY_STORED_LIMIT, buildIntegrityReportJson, checkIntegrity, collectIntegrityIssues, diagnoseIntegrityOrigin, integrityTotal } from "@/lib/debug/invariants"
import type { SandboxView } from "@/lib/debug/server/engine"
import { citizen, familyTownBuildings } from "../fixtures/cities"
import type { Citizen } from "@/types/city"

// Matriz ASU-xx — store da FONTE ATIVA (02.1, integração do cenário com o jogo)
// e diagnóstico de origem dos problemas de integridade.

const REAL = 1_800_000_000_000
const VIRTUAL = 1_700_000_000_000

function view(over: Partial<SandboxView> & { paused?: boolean; speed?: number; virtualNow?: number } = {}): SandboxView {
  const { paused = true, speed = 1, virtualNow = VIRTUAL, ...rest } = over
  return {
    id: "sb_test_1",
    name: "Teste",
    origin: "cloneOwnCity",
    revision: 1,
    sim: { paused, speed, virtualNow, serverNow: REAL, label: "" },
    ...rest,
  } as unknown as SandboxView
}

beforeEach(() => {
  window.sessionStorage.clear()
})

afterEach(() => {
  deactivateScenario()
  resetVisualClock()
})

describe("ASU — store da fonte ativa", () => {
  it("ASU-01: sem cenário, sourceNow é o próprio instante real (cidade oficial inalterada)", () => {
    expect(getActiveScenario()).toBeNull()
    expect(sourceNow(REAL)).toBe(REAL)
    expect(sourceNow(REAL + 12_345)).toBe(REAL + 12_345)
  })

  it("ASU-02: pausado congela o instante virtual; em execução avança speed × tempo real", () => {
    activateScenario(view({ paused: true }), REAL)
    expect(sourceNow(REAL)).toBe(VIRTUAL)
    expect(sourceNow(REAL + 600_000)).toBe(VIRTUAL)
    activateScenario(view({ paused: false, speed: 1 }), REAL)
    expect(sourceNow(REAL + 10_000)).toBe(VIRTUAL + 10_000)
    activateScenario(view({ paused: false, speed: 10 }), REAL)
    expect(sourceNow(REAL + 10_000)).toBe(VIRTUAL + 100_000)
    // relógio local atrás do instante de chegada nunca faz o tempo voltar
    expect(scenarioVirtualNow(getActiveScenario()!, REAL - 5_000)).toBe(VIRTUAL)
  })

  it("ASU-03: reconciliação — aceita só o cenário ativo e revisão ≥ atual", () => {
    let notified = 0
    const unsubscribe = subscribeActiveScenario(() => notified++)
    activateScenario(view({ revision: 5 }), REAL)
    expect(receiveScenarioView(view({ revision: 4 }), REAL)).toBe(false) // resposta atrasada
    expect(getActiveScenario()!.view.revision).toBe(5)
    expect(receiveScenarioView(view({ revision: 6 }), REAL)).toBe(true)
    expect(receiveScenarioView(view({ id: "sb_outro_2", revision: 99 }), REAL)).toBe(false) // outro cenário
    expect(getActiveScenario()!.view.revision).toBe(6)
    deactivateScenario()
    expect(receiveScenarioView(view({ revision: 7 }), REAL)).toBe(false) // pendente após sair
    expect(getActiveScenario()).toBeNull()
    expect(notified).toBe(3) // activate + receive(6) + deactivate
    unsubscribe()
  })

  it("ASU-04: id do cenário ativo fica só nesta aba (sessionStorage) e é validado", () => {
    activateScenario(view(), REAL)
    expect(window.sessionStorage.getItem(ACTIVE_SCENARIO_STORAGE_KEY)).toBe("sb_test_1")
    expect(window.localStorage.getItem(ACTIVE_SCENARIO_STORAGE_KEY)).toBeNull()
    expect(storedScenarioId()).toBe("sb_test_1")
    deactivateScenario()
    expect(storedScenarioId()).toBeNull()
    window.sessionStorage.setItem(ACTIVE_SCENARIO_STORAGE_KEY, "../cities/uid")
    expect(storedScenarioId()).toBeNull()
  })

  it("ASU-05: relógio visual 'real' segue a fonte ativa; override fixo (F4 visual) continua prevalecendo", () => {
    const start = VIRTUAL - 3_600_000
    expect(visualClockNow(start, REAL)).toBe(REAL)
    activateScenario(view({ paused: true }), REAL)
    expect(visualClockNow(start, REAL + 99_000)).toBe(VIRTUAL)
    setVisualClock({ mode: "fixed", hour: 18, minute: 0 }, REAL)
    expect(visualClockNow(start, REAL)).not.toBe(VIRTUAL)
  })
})

describe("ASU — diagnóstico de origem da integridade (sem corrigir dados)", () => {
  function orphanSubject() {
    // Residência demolida pela ação DEMOLISH do jogo: os moradores ficam com
    // homeBuildingId de uma construção que não existe mais.
    const buildings = familyTownBuildings().filter((b) => b.type !== "HOUSE")
    const citizens: Citizen[] = [1, 2, 3, 4].map((n) => citizen(`c${n}`, "fx_house_5_11"))
    return { money: 5000, buildings, citizens }
  }

  it("ASU-06: 4 cidadãos órfãos → 4 referentialIntegrity com origem OFFICIAL_CITY quando o clone os herdou", () => {
    const subject = orphanSubject()
    const issues = checkIntegrity(subject).issues
    expect(issues).toHaveLength(4)
    expect(issues.every((i) => i.code === "referentialIntegrity")).toBe(true)
    const d = diagnoseIntegrityOrigin(issues, { sandboxOrigin: "cloneOwnCity", official: subject })
    expect(d.map((x) => x.origin)).toEqual(["OFFICIAL_CITY", "OFFICIAL_CITY", "OFFICIAL_CITY", "OFFICIAL_CITY"])
    expect(d[0].invariant).not.toBe("referentialIntegrity") // rótulo legível
    // o diagnóstico NÃO altera os dados
    expect(checkIntegrity(subject).issues).toHaveLength(4)
  })

  it("ASU-07: problema ausente na oficial → SCENARIO; sem referência → UNKNOWN; cenário vazio/importado → SCENARIO", () => {
    const subject = orphanSubject()
    const issues = checkIntegrity(subject).issues
    const healthy = { money: 5000, buildings: familyTownBuildings(), citizens: [] }
    expect(diagnoseIntegrityOrigin(issues, { sandboxOrigin: "cloneOwnCity", official: healthy }).every((x) => x.origin === "SCENARIO")).toBe(true)
    expect(diagnoseIntegrityOrigin(issues, { sandboxOrigin: "cloneOwnCity", official: null }).every((x) => x.origin === "UNKNOWN")).toBe(true)
    expect(diagnoseIntegrityOrigin(issues, { sandboxOrigin: "empty", official: subject }).every((x) => x.origin === "SCENARIO")).toBe(true)
  })

  it("ASU-08 (prompt 13): relatório JSON traz TODAS as inconsistências, a origem e a contagem real da oficial (sem teto)", () => {
    const buildings = familyTownBuildings().filter((b) => b.type !== "HOUSE")
    const many: Citizen[] = Array.from({ length: 60 }, (_, n) => citizen(`o${n}`, "fx_house_5_11"))
    const official = { money: 5000, buildings, citizens: many }
    // O cenário recebe a lista guardada pelo servidor (32 itens aqui).
    const issues = checkIntegrity({ ...official, citizens: many.slice(0, 32) }).issues
    expect(issues).toHaveLength(32)
    const report = buildIntegrityReportJson({
      scenario: { id: "sb1", name: "C", origin: "cloneOwnCity", revision: 3, citizens: 32, buildings: buildings.length },
      issues,
      official,
      generatedAt: "2026-12-04T00:00:00.000Z",
    })
    expect(report.kind).toBe("polycity-integrity-report")
    expect(report.total).toBe(32)
    expect(report.issues).toHaveLength(32) // nada cortado nem filtrado
    expect(report.issues.map((i) => i.entity)).toEqual(issues.map((i) => i.entity))
    expect(report.byCode).toEqual({ referentialIntegrity: 32 })
    expect(report.byOrigin).toEqual({ OFFICIAL_CITY: 32, SCENARIO: 0, UNKNOWN: 0 })
    // Contagem REAL da oficial: 60, não o teto de 50 de checkIntegrity.
    expect(report.official).toEqual({ loaded: true, issues: 60, citizens: 60, buildings: buildings.length })
    expect(JSON.parse(JSON.stringify(report))).toEqual(report)
    const noRef = buildIntegrityReportJson({ scenario: report.scenario, issues, official: null, generatedAt: report.generatedAt })
    expect(noRef.official).toEqual({ loaded: false, issues: null, citizens: null, buildings: null })
    expect(noRef.byOrigin.UNKNOWN).toBe(32)
  })

  it("ASU-09 (prompt 14): checkIntegrity guarda até 50 itens mas informa total/truncated reais; integrityTotal aceita relatórios antigos", () => {
    const buildings = familyTownBuildings().filter((b) => b.type !== "HOUSE")
    const subject = { money: 5000, buildings, citizens: Array.from({ length: 73 }, (_, n) => citizen(`o${n}`, "fx_house_5_11")) }
    const report = checkIntegrity(subject)
    expect(INTEGRITY_STORED_LIMIT).toBe(50)
    expect(report.issues).toHaveLength(50)
    expect(report).toMatchObject({ ok: false, total: 73, truncated: true, storedLimit: 50 })
    expect(collectIntegrityIssues(subject)).toHaveLength(73)
    expect(collectIntegrityIssues(subject).slice(0, 50)).toEqual(report.issues)
    expect(integrityTotal(report)).toBe(73)
    // Relatório anterior ao prompt 14 (sem total): usa o tamanho da lista.
    expect(integrityTotal({ issues: report.issues })).toBe(50)
    // total inválido/menor que a lista nunca reduz a contagem exibida.
    expect(integrityTotal({ issues: report.issues, total: 3 })).toBe(50)
    expect(integrityTotal({ issues: [], total: Number.NaN })).toBe(0)
    const small = checkIntegrity({ ...subject, citizens: subject.citizens.slice(0, 4) })
    expect(small).toMatchObject({ ok: false, total: 4, truncated: false })
    // Diagnóstico de origem compara com a oficial COMPLETA: item 60 continua "cidade oficial".
    const tail = collectIntegrityIssues(subject).slice(60)
    expect(diagnoseIntegrityOrigin(tail, { sandboxOrigin: "cloneOwnCity", official: subject }).every((d) => d.origin === "OFFICIAL_CITY")).toBe(true)
  })
})
