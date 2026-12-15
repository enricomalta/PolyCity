import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import { postAction } from "../support/api"
import { freezeTime, T0 } from "../support/clock"
import { fakeDb } from "../support/firebaseAdminFake"
import { seedMathRandom } from "../support/rng"
import { readCity, seedCity } from "../support/seed"
import { building, citizen, familyTownBuildings } from "../fixtures/cities"
import {
  AUDIT_COLLECTION,
  BACKUP_COLLECTION,
  ReconciliationError,
  planReconciliation,
  reconcileOrphanCitizens,
  restoreCityFromBackup,
  sha256Of,
  validateAuthorization,
  type CityDocLike,
  type DbLike,
  type OrphanAuthorization,
} from "@/lib/admin/orphanReconciliation"
import { checkIntegrity } from "@/lib/debug/invariants"
import { findOrphanCitizens } from "@/lib/game/residents"
import type { Building, Citizen } from "@/types/city"

// KD-22 — reconciliação administrativa dos órfãos de UM save
// (lib/admin/orphanReconciliation.ts + scripts/reconcile-orphans.mjs).
// O Firestore em memória tem as mesmas garantias usadas aqui: transação
// tudo-ou-nada, leituras antes das escritas e detecção de conflito.

const ROOT = process.cwd()
const AUTH_FILE = path.join(ROOT, "scripts", "data", "kd22-authorized-orphans.json")
const AUTHORIZATION = JSON.parse(readFileSync(AUTH_FILE, "utf8")) as OrphanAuthorization
const OWNER = "owner-official"
const db = fakeDb as unknown as DbLike
type Doc = CityDocLike & { money: number; buildings: Building[]; citizens: Citizen[] }

beforeEach(() => {
  seedMathRandom(21)
  freezeTime(T0)
})

/** Save no formato do oficial: 28 moradores válidos + os 36 órfãos autorizados. */
function seedOfficialLike(extra: { citizens?: Citizen[] } = {}) {
  const buildings: Building[] = [...familyTownBuildings({ occupied: true }), building("LOW_INCOME_APARTMENT", 4, 11, { occupied: true })]
  const valid = [
    ...[1, 2, 3, 4].map((n) => citizen(`h${n}`, "fx_house_5_11")),
    ...Array.from({ length: 24 }, (_, n) => citizen(`a${n}`, "fx_low_income_apartment_4_11")),
  ]
  // Órfãos legados seguram as vagas (como no save real): empregados em construções existentes.
  const orphans = AUTHORIZATION.groups.flatMap((g) => g.citizenIds.map((id) => citizen(id, g.homeBuildingId, { employed: true, workplaceBuildingId: "fx_power_plant_5_9" })))
  const seeded = seedCity(OWNER, {
    name: "Cidade Oficial",
    money: 12_345,
    buildings,
    citizens: [...valid, ...orphans, ...(extra.citizens ?? [])],
  })
  return { ...seeded, before: readCity<Doc>(OWNER)!, validIds: valid.map((c) => c.id) }
}

function adminDocs() {
  return [...fakeDb.pathsWithPrefix(`${BACKUP_COLLECTION}/`), ...fakeDb.pathsWithPrefix(`${AUDIT_COLLECTION}/`)]
}

describe("KD-22 — reconciliação de órfãos do save (operação administrativa)", () => {
  it("PER-R-01: a autorização versionada tem EXATAMENTE os 36 cidadãos do prompt (24 + 4 + 4 + 4), sem repetição; validação recusa listas malformadas", () => {
    const auth = validateAuthorization(AUTHORIZATION)
    expect(auth.total).toBe(36)
    expect(Object.fromEntries(auth.groups.map((g) => [g.homeBuildingId, g.citizenIds.length]))).toEqual({ b_vkb4jw21: 24, b_bfdryauc: 4, b_04jfnxw4: 4, b_hkljefzt: 4 })
    expect(new Set(auth.groups.flatMap((g) => g.citizenIds)).size).toBe(36)
    const bad = (mutate: (a: OrphanAuthorization) => unknown) => () => validateAuthorization(mutate(structuredClone(AUTHORIZATION)))
    expect(bad((a) => ({ ...a, total: 35 }))).toThrow(ReconciliationError)
    expect(bad((a) => ({ ...a, groups: [] }))).toThrow(/sem grupos/)
    expect(bad((a) => ({ ...a, groups: [...a.groups, { homeBuildingId: "b_x", citizenIds: ["c_0jqgm95a"] }], total: 37 }))).toThrow(/repetido/)
    expect(bad((a) => ({ ...a, authorizedBy: "" }))).toThrow(/responsável/)
    expect(bad(() => null)).toThrow(/ausente/)
  })

  it("PER-R-02: dry-run identifica o save, conta 36 órfãos e 28 válidos — e NÃO grava nada", async () => {
    const { before } = seedOfficialLike()
    const writes = fakeDb.writesTo(`cities/${OWNER}`).length
    const result = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })
    expect(result.status).toBe("DRY_RUN")
    expect(result.plan.save).toMatchObject({ path: `cities/${OWNER}`, uid: OWNER, ownerId: OWNER, name: "Cidade Oficial", citizens: 64, sha256: sha256Of(before) })
    expect(result.plan.orphans.total).toBe(36)
    expect(result.plan.toRemove).toHaveLength(36)
    expect(result.plan.validCitizens).toBe(28)
    expect(result.plan.preserved).toEqual([])
    expect(result.plan.unauthorizedOrphans).toEqual([])
    expect(result.plan.after).toEqual({ citizens: 28, orphans: 0 })
    expect(readCity(OWNER)).toEqual(before)
    expect(fakeDb.writesTo(`cities/${OWNER}`).length).toBe(writes)
    expect(adminDocs()).toEqual([])
  })

  it("PER-R-03: execução remove os 36 numa única transação com backup integral e auditoria; demais dados da cidade preservados; integridade íntegra", async () => {
    const { before, validIds } = seedOfficialLike()
    const dry = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })
    const commits = fakeDb.transactionStats.commits
    const result = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "execute", expectedSha256: dry.plan.save.sha256, operator: "test", now: T0 })
    expect(result.status).toBe("APPLIED")
    expect(fakeDb.transactionStats.commits - commits).toBe(1)
    const after = readCity<Doc>(OWNER)!
    // Só os válidos ficam, na mesma ordem.
    expect(after.citizens.map((c) => c.id)).toEqual(validIds)
    expect(findOrphanCitizens(after.citizens, after.buildings)).toEqual([])
    expect(checkIntegrity({ money: after.money, buildings: after.buildings, citizens: after.citizens }).ok).toBe(true)
    // Vagas liberadas pelos órfãos voltam para moradores válidos (mesma regra do motor).
    expect(after.citizens.filter((c) => c.employed).length).toBeGreaterThan(0)
    for (const c of after.citizens) if (c.workplaceBuildingId) expect(after.buildings.some((b) => b.id === c.workplaceBuildingId)).toBe(true)
    // Outros dados da cidade intactos (só citizens e updatedAt mudam).
    const { citizens: _a, updatedAt: _b, ...restAfter } = after
    const { citizens: _c, updatedAt: _d, ...restBefore } = before
    expect(restAfter).toEqual(restBefore)
    expect(after.updatedAt).toBe(new Date(T0).toISOString())
    // Backup integral (documento exato antes da operação) e auditoria.
    const backup = fakeDb.read<{ city: Doc; sha256: string; uid: string }>(result.backupPath!)!
    expect(backup.city).toEqual(before)
    expect(backup.sha256).toBe(sha256Of(before))
    const audit = fakeDb.read<{ removed: unknown[]; counts: Record<string, number>; beforeSha256: string; afterSha256: string; authorizationId: string; operator: string }>(result.auditPath!)!
    expect(audit.removed).toHaveLength(36)
    expect(audit.counts).toEqual({ citizensBefore: 64, citizensAfter: 28, orphansBefore: 36, orphansAfter: 0, validCitizens: 28 })
    expect(audit).toMatchObject({ beforeSha256: sha256Of(before), afterSha256: sha256Of(after), authorizationId: AUTHORIZATION.id, operator: "test" })
  })

  it("PER-R-04: idempotência — rodar de novo não encontra órfãos autorizados e não grava nada", async () => {
    seedOfficialLike()
    const dry = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })
    await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "execute", expectedSha256: dry.plan.save.sha256, operator: "test" })
    const reconciled = readCity(OWNER)
    const writes = fakeDb.writesTo(`cities/${OWNER}`).length
    const admin = adminDocs()
    const again = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })
    expect(again.plan.toRemove).toEqual([])
    expect(again.plan.orphans.total).toBe(0)
    expect(again.plan.preserved.every((p) => p.reason === "NOT_FOUND")).toBe(true)
    const rerun = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "execute", expectedSha256: again.plan.save.sha256, operator: "test" })
    expect(rerun.status).toBe("NOOP")
    expect(readCity(OWNER)).toEqual(reconciled)
    expect(fakeDb.writesTo(`cities/${OWNER}`).length).toBe(writes)
    expect(adminDocs()).toEqual(admin)
  })

  it("PER-R-05: só remove quem CONTINUA órfão da residência autorizada; com casa válida é preservado e relatado; órfão fora da lista só é relatado", async () => {
    // c_0jqgm95a (autorizado) foi realojado; c_extra é órfão sem autorização.
    const buildings: Building[] = familyTownBuildings({ occupied: true })
    const auth = structuredClone(AUTHORIZATION)
    const citizens = [
      citizen("h1", "fx_house_5_11"),
      citizen("c_0jqgm95a", "fx_house_5_11"),
      citizen("c_k2uo9ky8", "b_hkljefzt"),
      citizen("c_n7aj7asz", "b_outra_inexistente"),
      citizen("c_extra", "b_bfdryauc"),
    ]
    seedCity(OWNER, { buildings, citizens })
    const plan = planReconciliation(OWNER, readCity<Doc>(OWNER)!, auth)
    expect(plan.toRemove).toEqual([{ citizenId: "c_k2uo9ky8", homeBuildingId: "b_hkljefzt" }])
    expect(plan.preserved.find((p) => p.citizenId === "c_0jqgm95a")).toEqual({ citizenId: "c_0jqgm95a", authorizedHome: "b_hkljefzt", reason: "HAS_VALID_HOME", currentHome: "fx_house_5_11" })
    expect(plan.preserved.find((p) => p.citizenId === "c_n7aj7asz")?.reason).toBe("DIFFERENT_MISSING_HOME")
    expect(plan.preserved.filter((p) => p.reason === "NOT_FOUND")).toHaveLength(33)
    expect(plan.unauthorizedOrphans).toEqual([{ citizenId: "c_extra", homeBuildingId: "b_bfdryauc" }])
    const result = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: auth, mode: "execute", expectedSha256: plan.save.sha256, operator: "test" })
    expect(result.status).toBe("APPLIED")
    expect(readCity<Doc>(OWNER)!.citizens.map((c) => c.id)).toEqual(["h1", "c_0jqgm95a", "c_n7aj7asz", "c_extra"])
  })

  it("PER-R-06: concorrência — se o save mudou desde o dry-run (jogo aberto), nada é gravado; execução sem confirmação é recusada", async () => {
    const { authorization } = seedOfficialLike()
    const dry = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })
    await expect(reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "execute", operator: "test" })).rejects.toMatchObject({ code: "CONFIRMATION_REQUIRED" })
    expect((await postAction(authorization, { type: "RENAME_CITY", name: "Mudou" })).body.success).toBe(true)
    const changed = readCity(OWNER)
    const writes = fakeDb.writesTo(`cities/${OWNER}`).length
    await expect(reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "execute", expectedSha256: dry.plan.save.sha256, operator: "test" })).rejects.toMatchObject({ code: "CONCURRENT_MODIFICATION" })
    expect(readCity(OWNER)).toEqual(changed)
    expect(fakeDb.writesTo(`cities/${OWNER}`).length).toBe(writes)
    expect(adminDocs()).toEqual([])
  })

  it("PER-R-07: falha de persistência — nenhuma remoção parcial, nenhum backup/auditoria órfão", async () => {
    const { before } = seedOfficialLike()
    const dry = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })
    fakeDb.failNextTransactionCommits(50)
    await expect(reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "execute", expectedSha256: dry.plan.save.sha256, operator: "test" })).rejects.toThrow(/ABORTED/)
    fakeDb.failNextTransactionCommits(0)
    expect(readCity(OWNER)).toEqual(before)
    expect(adminDocs()).toEqual([])
  })

  it("PER-R-08: recuperação — restaura o save exatamente como no backup (guardando antes o estado atual); protegido por sha256", async () => {
    const { before } = seedOfficialLike()
    const dry = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })
    const applied = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "execute", expectedSha256: dry.plan.save.sha256, operator: "test" })
    const reconciled = readCity<Doc>(OWNER)!
    await expect(restoreCityFromBackup(db, { uid: OWNER, backupId: applied.operationId!, expectedCurrentSha256: "errado", operator: "test" })).rejects.toMatchObject({ code: "CONCURRENT_MODIFICATION" })
    await expect(restoreCityFromBackup(db, { uid: "outro", backupId: applied.operationId!, expectedCurrentSha256: "ausente", operator: "test" })).rejects.toMatchObject({ code: "BACKUP_MISMATCH" })
    const restored = await restoreCityFromBackup(db, { uid: OWNER, backupId: applied.operationId!, expectedCurrentSha256: applied.afterSha256!, operator: "test", now: T0 + 1 })
    expect(readCity(OWNER)).toEqual(before)
    expect(fakeDb.read<{ city: Doc }>(restored.preRestoreBackup!)!.city).toEqual(reconciled)
  })

  it("PER-R-09: escopo — um único save por uid; save inexistente e dono divergente são recusados; outros saves não são lidos nem alterados", async () => {
    seedOfficialLike()
    const other = seedCity("outro-jogador", { buildings: familyTownBuildings({ occupied: false }), citizens: [citizen("c_mso12qz8", "b_bfdryauc")] })
    const otherBefore = readCity("outro-jogador")
    await expect(reconcileOrphanCitizens(db, { uid: "nao-existe", authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })).rejects.toMatchObject({ code: "SAVE_NOT_FOUND" })
    fakeDb.seed("cities/trocado", { ...readCity<Doc>(OWNER)!, ownerId: "alguem" })
    await expect(reconcileOrphanCitizens(db, { uid: "trocado", authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })).rejects.toMatchObject({ code: "OWNER_MISMATCH" })
    const dry = await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "dry-run", operator: "test" })
    await reconcileOrphanCitizens(db, { uid: OWNER, authorization: AUTHORIZATION, mode: "execute", expectedSha256: dry.plan.save.sha256, operator: "test" })
    // O mesmo id de cidadão órfão em OUTRO save não é tocado.
    expect(readCity("outro-jogador")).toEqual(otherBefore)
    expect(other.path).toBe("cities/outro-jogador")
  })

  it("PER-R-10: script do proprietário — exige --uid, nunca roda sem projeto, e carrega o módulo TypeScript em Node puro", () => {
    const run = (args: string[], env: Record<string, string | undefined> = {}) =>
      spawnSync(process.execPath, ["scripts/reconcile-orphans.mjs", ...args], { cwd: ROOT, encoding: "utf8", env: { ...process.env, FIREBASE_PROJECT_ID: "", GOOGLE_CLOUD_PROJECT: "", FIRESTORE_EMULATOR_HOST: "", ...env } })
    const noUid = run([])
    expect(noUid.status).toBe(2)
    expect(noUid.stderr).toContain("--uid")
    const noProject = run(["--uid", "x"])
    expect(noProject.status).toBe(2)
    expect(noProject.stderr).toContain("FIREBASE_PROJECT_ID")
    const emulatorReal = run(["--uid", "x"], { FIREBASE_PROJECT_ID: "projeto-real", FIRESTORE_EMULATOR_HOST: "127.0.0.1:1" })
    expect(emulatorReal.status).toBe(2)
    expect(emulatorReal.stderr).toContain("demo-")
    expect(run(["--uid", "x", "--global"]).stderr).toContain("Opção desconhecida")
    // O carregador TS (sem dependências novas) resolve "@/..." e imports sem extensão.
    const probe = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import { register } from "node:module"; import { pathToFileURL } from "node:url";
         register(pathToFileURL("scripts/lib/ts-loader-hooks.mjs").href, { data: { root: process.cwd() } });
         const m = await import(pathToFileURL("lib/admin/orphanReconciliation.ts").href);
         const a = JSON.parse((await import("node:fs")).readFileSync("scripts/data/kd22-authorized-orphans.json", "utf8"));
         const p = m.planReconciliation("u", { ownerId: "u", buildings: [], citizens: [{ id: "c_0jqgm95a", homeBuildingId: "b_hkljefzt" }] }, a);
         console.log(JSON.stringify({ remove: p.toRemove.length, notFound: p.preserved.length }))`,
      ],
      { cwd: ROOT, encoding: "utf8" },
    )
    expect(probe.stderr).toBe("")
    expect(JSON.parse(probe.stdout.trim())).toEqual({ remove: 1, notFound: 35 })
    // 5 processos Node reais (carregador TS + firebase-admin): na CI com cobertura
    // passa dos 5 s padrão do Vitest. Limite explícito, sem afrouxar asserções.
  }, 60_000)
})
