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

export function checkIntegrity(subject: InvariantSubject, ids: readonly InvariantId[] = INVARIANT_IDS): IntegrityReport {
  const issues = ids.flatMap((id) => checkInvariant(id, subject))
  return { ok: issues.length === 0, issues: issues.slice(0, 50) }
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
    ? new Set(checkIntegrity(input.official).issues.map(issueKey))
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
