#!/usr/bin/env node
// KD-22 — reconciliação de cidadãos órfãos em UM save (operação do proprietário).
//
// Uso (na raiz do repositório, após `pnpm install`):
//   1) Diagnóstico (padrão; não grava NADA no banco):
//        node scripts/reconcile-orphans.mjs --uid <UID>
//      → mostra identificação do save, órfãos, o que seria removido/preservado,
//        o sha256 do documento e grava um backup JSON local integral em
//        ./admin-backups/ (pasta ignorada pelo Git).
//   2) Execução (só depois de conferir o diagnóstico):
//        node scripts/reconcile-orphans.mjs --uid <UID> --execute --confirm <SHA256_DO_DIAGNÓSTICO>
//      → UMA transação: backup integral em adminBackups/{op}, atualização de
//        citizens/updatedAt em cities/{UID} e auditoria em adminAudit/{op}.
//        Se o save mudou desde o diagnóstico, NADA é gravado.
//   3) Recuperação:
//        node scripts/reconcile-orphans.mjs --uid <UID> --restore <OPERATION_ID> --confirm <SHA256_ATUAL>
//
// Opções: --allowlist <arquivo.json> (padrão scripts/data/kd22-authorized-orphans.json),
//         --backup-dir <pasta> (padrão ./admin-backups), --json (saída em JSON).
//
// Credenciais (NUNCA no repositório nem em argumentos de linha de comando):
//   - FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY no
//     ambiente (as mesmas do servidor, ver .env.example), ou
//   - GOOGLE_APPLICATION_CREDENTIALS / Application Default Credentials
//     (`gcloud auth application-default login`) + FIREBASE_PROJECT_ID.
//   - FIRESTORE_EMULATOR_HOST + projeto demo-* para ensaiar no emulador.
// O script usa o Admin SDK diretamente (lib/firebase/admin.ts é "server-only").
// firestore.rules não muda: adminBackups/ e adminAudit/ seguem negadas a clientes.
import { register } from "node:module"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { userInfo } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
register(pathToFileURL(path.join(root, "scripts", "lib", "ts-loader-hooks.mjs")).href, { data: { root } })

function parseArgs(argv) {
  const args = { execute: false, json: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      const v = argv[++i]
      if (!v || v.startsWith("--")) fail(`${a} exige um valor.`)
      return v
    }
    if (a === "--uid") args.uid = value()
    else if (a === "--execute") args.execute = true
    else if (a === "--confirm") args.confirm = value()
    else if (a === "--restore") args.restore = value()
    else if (a === "--allowlist") args.allowlist = value()
    else if (a === "--backup-dir") args.backupDir = value()
    else if (a === "--json") args.json = true
    else if (a === "--help" || a === "-h") args.help = true
    else fail(`Opção desconhecida: ${a}`)
  }
  return args
}

function fail(message, code = 2) {
  console.error(`ERRO: ${message}`)
  process.exit(code)
}

async function openFirestore() {
  const { cert, getApps, initializeApp, applicationDefault } = await import("firebase-admin/app")
  const { getFirestore } = await import("firebase-admin/firestore")
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT
  if (!projectId) fail("Defina FIREBASE_PROJECT_ID no ambiente.")
  if (process.env.FIRESTORE_EMULATOR_HOST && !projectId.startsWith("demo-")) {
    fail("FIRESTORE_EMULATOR_HOST definido com projeto real: use um projeto demo-* no emulador.")
  }
  const app = getApps()[0] ?? initializeApp(
    process.env.FIRESTORE_EMULATOR_HOST
      ? { projectId }
      : process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY
        ? { projectId, credential: cert({ projectId, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n") }) }
        : { projectId, credential: applicationDefault() },
  )
  return { db: getFirestore(app), projectId }
}

function printPlan(plan, projectId) {
  const s = plan.save
  console.log("== Save ==")
  console.log(`  projeto: ${projectId}`)
  console.log(`  caminho: ${s.path}   dono: ${s.ownerId ?? "(sem ownerId)"}   nome: ${s.name ?? "(sem nome)"}`)
  console.log(`  updatedAt: ${s.updatedAt ?? "-"}   construções: ${s.buildings}   cidadãos: ${s.citizens}`)
  console.log(`  sha256: ${s.sha256}`)
  console.log("== Diagnóstico ==")
  console.log(`  cidadãos com residência válida (preservados): ${plan.validCitizens}`)
  console.log(`  órfãos identificados: ${plan.orphans.total}`)
  for (const g of plan.orphans.byHome) console.log(`    ${g.homeBuildingId}: ${g.citizenIds.length}`)
  console.log(`  autorizados e ainda órfãos (SERÃO removidos): ${plan.toRemove.length}`)
  console.log(`  autorizados NÃO removidos (divergência): ${plan.preserved.length}`)
  for (const p of plan.preserved) console.log(`    ${p.citizenId}: ${p.reason}${p.currentHome ? ` (mora em ${p.currentHome})` : ""}`)
  console.log(`  órfãos fora da autorização (só relatados): ${plan.unauthorizedOrphans.length}`)
  for (const o of plan.unauthorizedOrphans) console.log(`    ${o.citizenId} → ${o.homeBuildingId}`)
  console.log(`  depois: ${plan.after.citizens} cidadãos, ${plan.after.orphans} órfão(s)`)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 28).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"))
    return
  }
  if (!args.uid) fail("Informe --uid <UID> (um único save; não há modo global).")
  const rec = await import(pathToFileURL(path.join(root, "lib", "admin", "orphanReconciliation.ts")).href)
  const operator = `cli:${userInfo().username}`
  const { db, projectId } = await openFirestore()

  if (args.restore) {
    if (!args.confirm) fail("--restore exige --confirm <sha256 atual do save> (mostrado pelo diagnóstico).")
    const result = await rec.restoreCityFromBackup(db, { uid: args.uid, backupId: args.restore, expectedCurrentSha256: args.confirm, operator })
    console.log(args.json ? JSON.stringify(result, null, 2) : `Save restaurado de ${result.restoredFrom}; estado anterior guardado em ${result.preRestoreBackup ?? "(não havia documento)"}.`)
    return
  }

  const allowlistPath = path.resolve(args.allowlist ?? path.join(root, "scripts", "data", "kd22-authorized-orphans.json"))
  const authorization = rec.validateAuthorization(JSON.parse(readFileSync(allowlistPath, "utf8")))

  // Backup local integral ANTES de qualquer alteração (também no diagnóstico).
  const snap = await db.collection("cities").doc(args.uid).get()
  if (!snap.exists) fail(`Save cities/${args.uid} não encontrado no projeto ${projectId}.`, 3)
  const doc = snap.data()
  const backupDir = path.resolve(args.backupDir ?? path.join(root, "admin-backups"))
  mkdirSync(backupDir, { recursive: true })
  const sha = rec.sha256Of(doc)
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const localBackup = path.join(backupDir, `cities_${args.uid}_${stamp}_${sha.slice(0, 12)}.json`)
  writeFileSync(localBackup, JSON.stringify({ projectId, path: `cities/${args.uid}`, readAt: new Date().toISOString(), sha256: sha, city: doc }, null, 2), { mode: 0o600 })

  const result = await rec.reconcileOrphanCitizens(db, {
    uid: args.uid,
    authorization,
    mode: args.execute ? "execute" : "dry-run",
    expectedSha256: args.confirm,
    operator,
  })
  if (result.plan.save.sha256 !== sha) {
    console.error("AVISO: o save mudou entre a cópia local e a leitura transacional (jogo aberto?). Feche o jogo e repita o diagnóstico.")
    if (result.status === "DRY_RUN") process.exitCode = 4
  }
  if (args.json) console.log(JSON.stringify({ ...result, projectId, localBackup }, null, 2))
  else {
    printPlan(result.plan, projectId)
    console.log(`== Backup local == ${localBackup}`)
    if (result.status === "DRY_RUN") {
      console.log("\nDIAGNÓSTICO apenas — nada foi gravado no banco.")
      console.log(`Para executar: node scripts/reconcile-orphans.mjs --uid ${args.uid} --execute --confirm ${result.plan.save.sha256}`)
    } else if (result.status === "NOOP") console.log("\nNada a remover (já reconciliado). Nenhuma escrita.")
    else {
      console.log(`\nAPLICADO. Operação: ${result.operationId}`)
      console.log(`  backup no banco: ${result.backupPath}   auditoria: ${result.auditPath}`)
      console.log(`  sha256 novo: ${result.afterSha256}`)
      console.log(`Desfazer: node scripts/reconcile-orphans.mjs --uid ${args.uid} --restore ${result.operationId} --confirm ${result.afterSha256}`)
    }
  }
}

main().catch((error) => {
  console.error(`ERRO${error?.code ? ` [${error.code}]` : ""}: ${error?.message ?? error}`)
  process.exit(1)
})
