import { createHash } from "node:crypto"
import type { Building, Citizen } from "@/types/city"
import { findOrphanCitizens, removeCitizensById } from "../game/residents"

// ---------------------------------------------------------------------------
// KD-22 — reconciliação administrativa de cidadãos órfãos em UM save.
//
// Órfão = cidadão cujo homeBuildingId aponta para construção inexistente
// (deixado pelo DEMOLISH antes da correção do KD-22). Esta operação:
//  - nunca é global: recebe UM uid (cities/{uid}) e uma AUTORIZAÇÃO explícita
//    (lista fechada de cidadãos por residência inexistente);
//  - só remove quem está na autorização E continua órfão da MESMA residência
//    no momento da execução; quem tiver residência válida é preservado e
//    relatado como divergência; órfãos fora da autorização só são relatados;
//  - tem modo diagnóstico (dry-run) sem nenhuma gravação;
//  - grava, numa ÚNICA transação: o backup integral do documento
//    (adminBackups/{id}), a cidade reconciliada e o registro de auditoria
//    (adminAudit/{id}) — tudo ou nada;
//  - exige a impressão digital (sha256) do documento vista no dry-run: se o
//    save mudou desde então (jogo aberto, outra execução), nada é gravado;
//  - é idempotente: sem órfãos autorizados restantes → nenhuma escrita;
//  - pode ser desfeita por restoreCityFromBackup (que também faz backup).
//
// Módulo PURO em relação à persistência: recebe um objeto com a interface
// mínima de Firestore (collection/doc/runTransaction), o que vale para o
// Admin SDK, para o Firestore em memória dos testes e, na migração para
// PostgreSQL (Sprint 00.3), para um adaptador transacional equivalente.
// Os coleções adminBackups/ e adminAudit/ ficam cobertas pelo deny-all de
// firestore.rules (só o Admin SDK as alcança); as regras NÃO mudam.
// ---------------------------------------------------------------------------

export const RECONCILIATION_OPERATION = "KD22_ORPHAN_RECONCILIATION"
export const RESTORE_OPERATION = "KD22_RESTORE_FROM_BACKUP"
export const RECONCILIATION_FORMAT_VERSION = 1
export const BACKUP_COLLECTION = "adminBackups"
export const AUDIT_COLLECTION = "adminAudit"

export interface AuthorizedOrphanGroup {
  homeBuildingId: string
  citizenIds: string[]
}

export interface OrphanAuthorization {
  /** Identificador da autorização (ex.: "kd22-prompt21"). */
  id: string
  /** Quem autorizou e quando (texto livre, sem dados sensíveis). */
  authorizedBy: string
  /** Total declarado (conferido contra a soma dos grupos). */
  total: number
  groups: AuthorizedOrphanGroup[]
}

export interface CityDocLike {
  id?: string
  ownerId?: string
  name?: string
  updatedAt?: string
  buildings: Building[]
  citizens: Citizen[]
  [key: string]: unknown
}

export interface SaveIdentity {
  path: string
  uid: string
  ownerId: string | null
  name: string | null
  updatedAt: string | null
  citizens: number
  buildings: number
  sha256: string
}

export interface ReconciliationPlan {
  operation: typeof RECONCILIATION_OPERATION
  formatVersion: number
  authorizationId: string
  save: SaveIdentity
  orphans: { total: number; byHome: { homeBuildingId: string; citizenIds: string[] }[] }
  /** Autorizados que continuam órfãos da mesma residência → serão removidos. */
  toRemove: { citizenId: string; homeBuildingId: string }[]
  /** Autorizados que NÃO serão removidos (divergências). */
  preserved: { citizenId: string; authorizedHome: string; reason: "HAS_VALID_HOME" | "NOT_FOUND" | "DIFFERENT_MISSING_HOME"; currentHome: string | null }[]
  /** Órfãos fora da autorização: só relatados, nunca removidos. */
  unauthorizedOrphans: { citizenId: string; homeBuildingId: string }[]
  /** Cidadãos com residência válida (preservados sempre). */
  validCitizens: number
  after: { citizens: number; orphans: number }
}

export class ReconciliationError extends Error {
  constructor(
    readonly code: "INVALID_AUTHORIZATION" | "SAVE_NOT_FOUND" | "OWNER_MISMATCH" | "CONCURRENT_MODIFICATION" | "CONFIRMATION_REQUIRED" | "ALREADY_RECORDED" | "BACKUP_NOT_FOUND" | "BACKUP_MISMATCH",
    message: string,
  ) {
    super(message)
    this.name = "ReconciliationError"
  }
}

// ----------------------------- Utilidades puras -----------------------------

/** JSON canônico (chaves ordenadas) — base da impressão digital do documento. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null"
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item === undefined ? null : item)).join(",")}]`
  const entries = Object.keys(value as Record<string, unknown>)
    .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`)
  return `{${entries.join(",")}}`
}

export function sha256Of(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex")
}

export function validateAuthorization(raw: unknown): OrphanAuthorization {
  const fail = (message: string): never => {
    throw new ReconciliationError("INVALID_AUTHORIZATION", message)
  }
  if (!raw || typeof raw !== "object") fail("Autorização ausente.")
  const auth = raw as Partial<OrphanAuthorization>
  if (typeof auth.id !== "string" || !auth.id.trim()) fail("Autorização sem id.")
  if (typeof auth.authorizedBy !== "string" || !auth.authorizedBy.trim()) fail("Autorização sem responsável.")
  if (!Array.isArray(auth.groups) || auth.groups.length === 0) fail("Autorização sem grupos.")
  const seen = new Set<string>()
  for (const group of auth.groups!) {
    if (!group || typeof group.homeBuildingId !== "string" || !group.homeBuildingId) fail("Grupo sem homeBuildingId.")
    if (!Array.isArray(group.citizenIds) || group.citizenIds.length === 0) fail(`Grupo ${group.homeBuildingId} sem cidadãos.`)
    for (const id of group.citizenIds) {
      if (typeof id !== "string" || !id) fail(`Id de cidadão inválido em ${group.homeBuildingId}.`)
      if (seen.has(id)) fail(`Cidadão ${id} repetido na autorização.`)
      seen.add(id)
    }
  }
  if (typeof auth.total !== "number" || auth.total !== seen.size) fail(`Total declarado (${String(auth.total)}) difere da soma dos grupos (${seen.size}).`)
  return auth as OrphanAuthorization
}

function saveIdentity(uid: string, doc: CityDocLike): SaveIdentity {
  return {
    path: `cities/${uid}`,
    uid,
    ownerId: typeof doc.ownerId === "string" ? doc.ownerId : null,
    name: typeof doc.name === "string" ? doc.name : null,
    updatedAt: typeof doc.updatedAt === "string" ? doc.updatedAt : null,
    citizens: doc.citizens.length,
    buildings: doc.buildings.length,
    sha256: sha256Of(doc),
  }
}

function assertCityShape(doc: unknown): asserts doc is CityDocLike {
  const d = doc as Partial<CityDocLike> | undefined
  if (!d || !Array.isArray(d.buildings) || !Array.isArray(d.citizens)) {
    throw new ReconciliationError("SAVE_NOT_FOUND", "Documento da cidade sem buildings/citizens.")
  }
}

/** Diagnóstico (dry-run) puro: nada é alterado. */
export function planReconciliation(uid: string, doc: CityDocLike, authorization: OrphanAuthorization): ReconciliationPlan {
  assertCityShape(doc)
  const auth = validateAuthorization(authorization)
  const buildingIds = new Set(doc.buildings.map((b) => b.id))
  const orphans = findOrphanCitizens(doc.citizens, doc.buildings)
  const byId = new Map(doc.citizens.map((c) => [c.id, c]))
  const authorizedHome = new Map<string, string>()
  for (const group of auth.groups) for (const id of group.citizenIds) authorizedHome.set(id, group.homeBuildingId)

  const toRemove: ReconciliationPlan["toRemove"] = []
  const preserved: ReconciliationPlan["preserved"] = []
  for (const [citizenId, home] of authorizedHome) {
    const citizen = byId.get(citizenId)
    if (!citizen) preserved.push({ citizenId, authorizedHome: home, reason: "NOT_FOUND", currentHome: null })
    else if (buildingIds.has(citizen.homeBuildingId)) preserved.push({ citizenId, authorizedHome: home, reason: "HAS_VALID_HOME", currentHome: citizen.homeBuildingId })
    else if (citizen.homeBuildingId !== home) preserved.push({ citizenId, authorizedHome: home, reason: "DIFFERENT_MISSING_HOME", currentHome: citizen.homeBuildingId })
    else toRemove.push({ citizenId, homeBuildingId: home })
  }
  const unauthorizedOrphans = orphans.filter((c) => !authorizedHome.has(c.id)).map((c) => ({ citizenId: c.id, homeBuildingId: c.homeBuildingId }))

  const groups = new Map<string, string[]>()
  for (const c of orphans) groups.set(c.homeBuildingId, [...(groups.get(c.homeBuildingId) ?? []), c.id])

  return {
    operation: RECONCILIATION_OPERATION,
    formatVersion: RECONCILIATION_FORMAT_VERSION,
    authorizationId: auth.id,
    save: saveIdentity(uid, doc),
    orphans: { total: orphans.length, byHome: [...groups].map(([homeBuildingId, citizenIds]) => ({ homeBuildingId, citizenIds })) },
    toRemove,
    preserved,
    unauthorizedOrphans,
    validCitizens: doc.citizens.length - orphans.length,
    after: { citizens: doc.citizens.length - toRemove.length, orphans: orphans.length - toRemove.length },
  }
}

/** Aplica o plano a uma CÓPIA do documento (regra única de lib/game/residents.ts). */
export function applyReconciliationPlan(doc: CityDocLike, plan: ReconciliationPlan): CityDocLike {
  const ids = new Set(plan.toRemove.map((r) => r.citizenId))
  const next = structuredClone(doc)
  next.citizens = removeCitizensById(next.citizens, next.buildings, ids).citizens
  return next
}

export function operationIdFor(plan: ReconciliationPlan): string {
  return `kd22_${createHash("sha256").update(`${plan.save.uid}|${plan.save.sha256}|${plan.toRemove.map((r) => r.citizenId).sort().join(",")}`).digest("hex").slice(0, 24)}`
}

// ------------------------- Persistência (transacional) -------------------------

/** Interface mínima comum ao Admin SDK e ao Firestore em memória dos testes. */
export interface DocRefLike {
  readonly id: string
}
export interface SnapshotLike {
  readonly exists: boolean
  data(): unknown
}
export interface TransactionLike {
  get(ref: DocRefLike): Promise<SnapshotLike>
  set(ref: DocRefLike, data: Record<string, unknown>): unknown
  update(ref: DocRefLike, data: Record<string, unknown>): unknown
}
export interface DbLike {
  collection(name: string): { doc(id: string): DocRefLike }
  runTransaction<T>(fn: (tx: TransactionLike) => Promise<T>): Promise<T>
}

export interface ReconcileOptions {
  uid: string
  authorization: OrphanAuthorization
  mode: "dry-run" | "execute"
  /** sha256 do documento mostrado no dry-run (obrigatório para executar). */
  expectedSha256?: string
  /** Quem executa (ex.: "cli:<usuário do SO>"); vai para a auditoria. */
  operator: string
  now?: number
}

export interface ReconcileResult {
  mode: "dry-run" | "execute"
  status: "DRY_RUN" | "NOOP" | "APPLIED"
  plan: ReconciliationPlan
  operationId: string | null
  backupPath: string | null
  auditPath: string | null
  afterSha256: string | null
}

export async function reconcileOrphanCitizens(db: DbLike, options: ReconcileOptions): Promise<ReconcileResult> {
  const authorization = validateAuthorization(options.authorization)
  const cityRef = db.collection("cities").doc(options.uid)
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(cityRef)
    if (!snap.exists) throw new ReconciliationError("SAVE_NOT_FOUND", `Save cities/${options.uid} não encontrado.`)
    const doc = snap.data() as CityDocLike
    assertCityShape(doc)
    if (doc.ownerId !== undefined && doc.ownerId !== options.uid) {
      throw new ReconciliationError("OWNER_MISMATCH", `Proprietário do save (${String(doc.ownerId)}) difere do uid informado.`)
    }
    const plan = planReconciliation(options.uid, doc, authorization)
    if (options.mode === "dry-run") return { mode: "dry-run", status: "DRY_RUN", plan, operationId: null, backupPath: null, auditPath: null, afterSha256: null }

    if (!options.expectedSha256) throw new ReconciliationError("CONFIRMATION_REQUIRED", "Execução exige o sha256 do documento mostrado no dry-run.")
    if (options.expectedSha256 !== plan.save.sha256) {
      throw new ReconciliationError("CONCURRENT_MODIFICATION", `O save mudou desde o dry-run (sha256 ${plan.save.sha256.slice(0, 12)}… ≠ ${options.expectedSha256.slice(0, 12)}…). Refaça o dry-run.`)
    }
    if (plan.toRemove.length === 0) return { mode: "execute", status: "NOOP", plan, operationId: null, backupPath: null, auditPath: null, afterSha256: plan.save.sha256 }

    const operationId = operationIdFor(plan)
    const backupRef = db.collection(BACKUP_COLLECTION).doc(operationId)
    const auditRef = db.collection(AUDIT_COLLECTION).doc(operationId)
    // Leituras antes das escritas (regra das transações do Firestore).
    const [backupSnap, auditSnap] = [await tx.get(backupRef), await tx.get(auditRef)]
    if (backupSnap.exists || auditSnap.exists) throw new ReconciliationError("ALREADY_RECORDED", `Operação ${operationId} já registrada; nada foi gravado.`)

    const next = applyReconciliationPlan(doc, plan)
    const nowIso = new Date(options.now ?? Date.now()).toISOString()
    next.updatedAt = nowIso
    const afterSha256 = sha256Of(next)
    const remainingOrphans = findOrphanCitizens(next.citizens, next.buildings)

    tx.set(backupRef, {
      operation: RECONCILIATION_OPERATION,
      formatVersion: RECONCILIATION_FORMAT_VERSION,
      uid: options.uid,
      path: plan.save.path,
      createdAt: nowIso,
      operator: options.operator,
      sha256: plan.save.sha256,
      // Documento como lido (sem structuredClone: valores especiais do SDK,
      // se existirem, são gravados com o mesmo tipo).
      city: doc,
    })
    // Só os campos alterados: os demais dados da cidade não são reescritos.
    tx.update(cityRef, { citizens: next.citizens, updatedAt: nowIso })
    tx.set(auditRef, {
      operation: RECONCILIATION_OPERATION,
      formatVersion: RECONCILIATION_FORMAT_VERSION,
      uid: options.uid,
      path: plan.save.path,
      createdAt: nowIso,
      operator: options.operator,
      authorizationId: plan.authorizationId,
      backupPath: `${BACKUP_COLLECTION}/${operationId}`,
      beforeSha256: plan.save.sha256,
      afterSha256,
      removed: plan.toRemove,
      preserved: plan.preserved,
      unauthorizedOrphans: plan.unauthorizedOrphans,
      counts: { citizensBefore: plan.save.citizens, citizensAfter: next.citizens.length, orphansBefore: plan.orphans.total, orphansAfter: remainingOrphans.length, validCitizens: plan.validCitizens },
    })
    return { mode: "execute", status: "APPLIED", plan, operationId, backupPath: `${BACKUP_COLLECTION}/${operationId}`, auditPath: `${AUDIT_COLLECTION}/${operationId}`, afterSha256 }
  })
}

export interface RestoreOptions {
  uid: string
  backupId: string
  /** sha256 do documento ATUAL (o restore também é protegido contra concorrência). */
  expectedCurrentSha256: string
  operator: string
  now?: number
}

/** Recuperação: devolve o save ao conteúdo do backup (e faz backup do estado atual antes). */
export async function restoreCityFromBackup(db: DbLike, options: RestoreOptions) {
  const cityRef = db.collection("cities").doc(options.uid)
  const backupRef = db.collection(BACKUP_COLLECTION).doc(options.backupId)
  return db.runTransaction(async (tx) => {
    const current = await tx.get(cityRef)
    const backup = await tx.get(backupRef)
    if (!backup.exists) throw new ReconciliationError("BACKUP_NOT_FOUND", `Backup ${options.backupId} não encontrado.`)
    const data = backup.data() as { uid?: string; city?: CityDocLike; sha256?: string }
    if (data.uid !== options.uid || !data.city) throw new ReconciliationError("BACKUP_MISMATCH", "O backup não pertence a este save.")
    if (sha256Of(data.city) !== data.sha256) throw new ReconciliationError("BACKUP_MISMATCH", "Impressão digital do backup não confere (backup corrompido).")
    const currentDoc = current.exists ? (current.data() as CityDocLike) : null
    const currentSha = currentDoc ? sha256Of(currentDoc) : "ausente"
    if (currentSha !== options.expectedCurrentSha256) throw new ReconciliationError("CONCURRENT_MODIFICATION", "O save mudou; confira o sha256 atual antes de restaurar.")
    const nowIso = new Date(options.now ?? Date.now()).toISOString()
    const preRestoreId = `${options.backupId}_pre_restore_${(options.now ?? Date.now()).toString(36)}`
    const preRef = db.collection(BACKUP_COLLECTION).doc(preRestoreId)
    const auditRef = db.collection(AUDIT_COLLECTION).doc(preRestoreId)
    const [preSnap, auditSnap] = [await tx.get(preRef), await tx.get(auditRef)]
    if (preSnap.exists || auditSnap.exists) throw new ReconciliationError("ALREADY_RECORDED", `Restauração ${preRestoreId} já registrada.`)
    if (currentDoc) {
      tx.set(preRef, { operation: RESTORE_OPERATION, formatVersion: RECONCILIATION_FORMAT_VERSION, uid: options.uid, path: `cities/${options.uid}`, createdAt: nowIso, operator: options.operator, sha256: currentSha, city: currentDoc })
    }
    // set (sem merge): o save volta EXATAMENTE ao conteúdo do backup.
    tx.set(cityRef, data.city)
    tx.set(auditRef, { operation: RESTORE_OPERATION, formatVersion: RECONCILIATION_FORMAT_VERSION, uid: options.uid, path: `cities/${options.uid}`, createdAt: nowIso, operator: options.operator, restoredFrom: `${BACKUP_COLLECTION}/${options.backupId}`, preRestoreBackup: currentDoc ? `${BACKUP_COLLECTION}/${preRestoreId}` : null, beforeSha256: currentSha, afterSha256: data.sha256 })
    return { restoredFrom: `${BACKUP_COLLECTION}/${options.backupId}`, preRestoreBackup: currentDoc ? `${BACKUP_COLLECTION}/${preRestoreId}` : null, sha256: data.sha256 }
  })
}
