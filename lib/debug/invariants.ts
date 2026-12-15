import { BUILDINGS } from "@/lib/game/buildings"
import { GRID_SIZE } from "@/lib/game/constants"
import type { Building, Citizen } from "@/types/city"
import type { IntegrityIssue, IntegrityReport } from "./types"
import { SANDBOX_MAX_CITIZENS } from "./registry/parameters"

// ---------------------------------------------------------------------------
// Invariantes verificados pelo DebugTools (Sprint 02.1) após cada comando de
// cenário e nos perfis de regressão. Puro: não acessa banco nem relógio.
// ---------------------------------------------------------------------------

export const INVARIANT_IDS = [
  "referentialIntegrity",
  "noDuplicateIds",
  "occupiedHomesHaveCitizens",
  "moneyFinite",
  "citizensWithinLimit",
  "buildingsInsideMap",
] as const

export type InvariantId = (typeof INVARIANT_IDS)[number]

export const INVARIANT_LABELS: Record<InvariantId, string> = {
  referentialIntegrity: "Todo cidadão mora numa residência existente e ocupada; locais de trabalho existem",
  noDuplicateIds: "Ids de construções e de cidadãos são únicos",
  occupiedHomesHaveCitizens: "Toda residência ocupada tem moradores",
  moneyFinite: "Caixa é um número finito",
  citizensWithinLimit: `Cidadãos ≤ ${SANDBOX_MAX_CITIZENS} (limite do documento)`,
  buildingsInsideMap: "Construções dentro do mapa e com tipo conhecido",
}

export interface InvariantSubject {
  money: number
  buildings: Building[]
  citizens: Citizen[]
}

export function checkInvariant(id: InvariantId, subject: InvariantSubject): IntegrityIssue[] {
  const issues: IntegrityIssue[] = []
  const byId = new Map(subject.buildings.map((b) => [b.id, b]))
  switch (id) {
    case "referentialIntegrity":
      for (const c of subject.citizens) {
        const home = byId.get(c.homeBuildingId)
        if (!home) issues.push({ code: id, message: `Cidadão ${c.id} mora em construção inexistente (${c.homeBuildingId}).`, entity: c.id })
        else if (BUILDINGS[home.type]?.category !== "RESIDENTIAL") issues.push({ code: id, message: `Cidadão ${c.id} mora em construção não residencial.`, entity: c.id })
        else if (!home.occupied) issues.push({ code: id, message: `Cidadão ${c.id} mora em residência marcada como vazia.`, entity: c.id })
        if (c.workplaceBuildingId && !byId.has(c.workplaceBuildingId)) issues.push({ code: id, message: `Cidadão ${c.id} trabalha em construção inexistente.`, entity: c.id })
      }
      break
    case "noDuplicateIds": {
      const seenB = new Set<string>()
      for (const b of subject.buildings) {
        if (seenB.has(b.id)) issues.push({ code: id, message: `Id de construção duplicado: ${b.id}.`, entity: b.id })
        seenB.add(b.id)
      }
      const seenC = new Set<string>()
      for (const c of subject.citizens) {
        if (seenC.has(c.id)) issues.push({ code: id, message: `Id de cidadão duplicado: ${c.id}.`, entity: c.id })
        seenC.add(c.id)
      }
      break
    }
    case "occupiedHomesHaveCitizens": {
      const homes = new Set(subject.citizens.map((c) => c.homeBuildingId))
      for (const b of subject.buildings) {
        if (b.occupied && BUILDINGS[b.type]?.category === "RESIDENTIAL" && !homes.has(b.id)) {
          issues.push({ code: id, message: `Residência ${b.id} ocupada sem moradores.`, entity: b.id })
        }
      }
      break
    }
    case "moneyFinite":
      if (!Number.isFinite(subject.money)) issues.push({ code: id, message: "Caixa não finito." })
      break
    case "citizensWithinLimit":
      if (subject.citizens.length > SANDBOX_MAX_CITIZENS) issues.push({ code: id, message: `${subject.citizens.length} cidadãos acima do limite ${SANDBOX_MAX_CITIZENS}.` })
      break
    case "buildingsInsideMap":
      for (const b of subject.buildings) {
        if (!BUILDINGS[b.type]) issues.push({ code: id, message: `Tipo desconhecido: ${String(b.type)}.`, entity: b.id })
        if (!Number.isInteger(b.x) || !Number.isInteger(b.z) || b.x < 0 || b.z < 0 || b.x >= GRID_SIZE || b.z >= GRID_SIZE) {
          issues.push({ code: id, message: `Construção ${b.id} fora do mapa (${b.x}, ${b.z}).`, entity: b.id })
        }
      }
      break
  }
  return issues
}

/** Itens guardados em `IntegrityReport.issues` (tamanho do documento). */
export const INTEGRITY_STORED_LIMIT = 50

/** TODAS as inconsistências, sem limite (cálculo sob demanda). */
export function collectIntegrityIssues(subject: InvariantSubject, ids: readonly InvariantId[] = INVARIANT_IDS): IntegrityIssue[] {
  return ids.flatMap((id) => checkInvariant(id, subject))
}

/**
 * Relatório armazenável: lista limitada a INTEGRITY_STORED_LIMIT itens, mas
 * `total`/`ok`/`truncated` refletem a quantidade REAL (prompt 14).
 */
export function checkIntegrity(subject: InvariantSubject, ids: readonly InvariantId[] = INVARIANT_IDS): IntegrityReport {
  const all = collectIntegrityIssues(subject, ids)
  return {
    ok: all.length === 0,
    issues: all.slice(0, INTEGRITY_STORED_LIMIT),
    total: all.length,
    truncated: all.length > INTEGRITY_STORED_LIMIT,
    storedLimit: INTEGRITY_STORED_LIMIT,
  }
}

/**
 * Quantidade real para EXIBIÇÃO de um relatório recebido. Relatórios antigos
 * (sem `total`) usam o tamanho da lista. Nunca use isto para decidir se um
 * comando piorou a integridade: o servidor recalcula do estado
 * (collectIntegrityIssues), sem depender de nada armazenado.
 */
export function integrityTotal(report: Pick<IntegrityReport, "issues" | "total">): number {
  return typeof report.total === "number" && Number.isFinite(report.total) ? Math.max(report.total, report.issues.length) : report.issues.length
}

// ---------------------------------------------------------------------------
// Diagnóstico de ORIGEM dos problemas de integridade (02.1 — integração).
// Não corrige nem oculta nada: só diz se o problema do cenário já existe na
// cidade oficial (copiado como está) ou se surgiu no cenário. O serviço já
// recusa qualquer comando que AUMENTE o número de problemas.
// ---------------------------------------------------------------------------
export type IntegrityOrigin = "OFFICIAL_CITY" | "SCENARIO" | "UNKNOWN"

export interface IntegrityDiagnosis {
  issue: IntegrityIssue
  invariant: string
  origin: IntegrityOrigin
  explanation: string
}

function issueKey(issue: IntegrityIssue) {
  return `${issue.code}|${issue.entity ?? ""}|${issue.message}`
}

export function diagnoseIntegrityOrigin(
  issues: readonly IntegrityIssue[],
  input: { sandboxOrigin: string; official: InvariantSubject | null },
): IntegrityDiagnosis[] {
  const officialKeys = input.official && input.sandboxOrigin === "cloneOwnCity"
    ? new Set(collectIntegrityIssues(input.official).map(issueKey)) // oficial COMPLETA (sem o limite de 50)
    : null
  return issues.map((issue) => {
    const invariant = INVARIANT_LABELS[issue.code as InvariantId] ?? issue.code
    if (input.sandboxOrigin !== "cloneOwnCity") {
      return { issue, invariant, origin: "SCENARIO", explanation: `Cenário de origem "${input.sandboxOrigin}" (não é cópia da cidade oficial): o problema nasceu no próprio cenário ou no arquivo importado.` }
    }
    if (!officialKeys) {
      return { issue, invariant, origin: "UNKNOWN", explanation: "Cidade oficial não carregada nesta aba; sem referência para comparar." }
    }
    return officialKeys.has(issueKey(issue))
      ? { issue, invariant, origin: "OFFICIAL_CITY", explanation: "Já existe na cidade oficial: a cópia trouxe o dado como está (a clonagem não corrige nem cria problemas)." }
      : { issue, invariant, origin: "SCENARIO", explanation: "Não existe na cidade oficial atual: surgiu no cenário (ou a cidade oficial mudou depois da cópia)." }
  })
}

// ---------------------------------------------------------------------------
// Relatório COMPLETO de integridade para copiar como JSON (02.1 — prompt 13).
// Puro: recebe tudo pronto (o instante vem de quem chama, no clique). Inclui
// TODAS as inconsistências de `sandbox.integrity.issues`, sem limite nem
// filtro, e a contagem atual da cidade oficial carregada nesta aba — o dado
// que distingue "o cenário acumulou" de "a cidade oficial já tinha".
// ---------------------------------------------------------------------------
export interface IntegrityReportJson {
  kind: "polycity-integrity-report"
  version: 1
  generatedAt: string
  scenario: { id: string; name: string; origin: string; revision: number; citizens: number; buildings: number }
  /** Quantidade REAL no cenário (do servidor; independe do limite armazenado). */
  total: number
  /** Itens presentes em `issues` (= total quando `complete`). */
  listed: number
  /** true quando `issues` contém todas as inconsistências. */
  complete: boolean
  byCode: Record<string, number>
  byOrigin: Record<IntegrityOrigin, number>
  official: { loaded: boolean; issues: number | null; citizens: number | null; buildings: number | null }
  issues: { code: string; invariant: string; entity: string | null; message: string; origin: IntegrityOrigin; explanation: string }[]
}

export function buildIntegrityReportJson(input: {
  scenario: { id: string; name: string; origin: string; revision: number; citizens: number; buildings: number }
  issues: readonly IntegrityIssue[]
  /** Quantidade real (relatório do servidor); padrão = issues.length. */
  total?: number
  official: InvariantSubject | null
  generatedAt: string
}): IntegrityReportJson {
  const official = input.official
  const rows = diagnoseIntegrityOrigin(input.issues, { sandboxOrigin: input.scenario.origin, official })
  const byCode: Record<string, number> = {}
  const byOrigin: Record<IntegrityOrigin, number> = { OFFICIAL_CITY: 0, SCENARIO: 0, UNKNOWN: 0 }
  for (const row of rows) {
    byCode[row.issue.code] = (byCode[row.issue.code] ?? 0) + 1
    byOrigin[row.origin] += 1
  }
  return {
    kind: "polycity-integrity-report",
    version: 1,
    generatedAt: input.generatedAt,
    scenario: input.scenario,
    total: Math.max(input.total ?? rows.length, rows.length),
    listed: rows.length,
    complete: rows.length >= (input.total ?? rows.length),
    byCode,
    byOrigin,
    // Contagem SEM o teto de 50 de checkIntegrity: o número real da oficial.
    official: official
      ? { loaded: true, issues: collectIntegrityIssues(official).length, citizens: official.citizens.length, buildings: official.buildings.length }
      : { loaded: false, issues: null, citizens: null, buildings: null },
    issues: rows.map((row) => ({
      code: row.issue.code,
      invariant: row.invariant,
      entity: row.issue.entity ?? null,
      message: row.issue.message,
      origin: row.origin,
      explanation: row.explanation,
    })),
  }
}
