#!/usr/bin/env node
// Gera docs/MATRIZ_DE_TESTES.md a partir do resultado REAL do Vitest
// (reporter JSON), agrupando os casos por área da matriz da Sprint 00.
// Uso: pnpm test:matrix  (roda unit + integration + regression-pending)
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
// Windows: "pnpm" é pnpm.cmd e só pode ser iniciado via shell (Node ≥ 18.20.2/20.12.2
// recusa .cmd sem shell). Argumentos fixos; o caminho temporário (que pode ter
// espaços no perfil do usuário) vai entre aspas no modo shell.
const useShell = process.platform === "win32"

const out = join(mkdtempSync(join(tmpdir(), "polycity-matrix-")), "results.json")
const run = spawnSync(
  "pnpm",
  ["exec", "vitest", "run", "--project", "unit", "--project", "integration", "--project", "regression-pending", "--reporter=json", useShell ? `"--outputFile=${out}"` : `--outputFile=${out}`],
  { stdio: ["ignore", "ignore", "inherit"], shell: useShell },
)
const report = JSON.parse(readFileSync(out, "utf8"))

const AREAS = [
  ["Relógio e tempo", /^(CLK|TIM)/],
  ["Economia", /^ECO/],
  ["Grid e construção", /^(GRD|CAT)/],
  ["Vias e pontes", /^VIA/],
  ["Água/energia", /^UTL/],
  ["Cidadãos e tráfego", /^CID/],
  ["Política e serviços", /^POL/],
  // Antes de "PER" (perfil), que também casaria com "PERF".
  ["Desempenho (equivalência e regressão, Sprint 00.2)", /^PERF/],
  ["API/persistência", /^(API|PER|AEM|EMU)/],
  ["Regras do Firestore (P-04, Sprint 00.1)", /^RUL/],
  ["Concorrência e transações (KD-05, Sprint 00.1)", /^CON/],
  ["Validação de entrada (KD-07..11/18, Sprint 00.1)", /^VAL/],
  ["Perfil e renomeação (KD-17/20, Sprint 00.1)", /^PRF/],
  ["DebugTools (Sprint 02.1)", /^(DBG|ASC|ASU)/],
  ["UI e navegador", /^(UI|E2E)/],
  ["Defeitos conhecidos (expected-failure)", /^KD/],
]
const STATUS = { passed: "✅ aprovado", failed: "❌ FALHOU", skipped: "⏭️ pulado", pending: "⏭️ pendente", todo: "📝 todo" }

const rows = []
for (const file of report.testResults) {
  const path = relative(process.cwd(), file.name)
  for (const test of file.assertionResults) {
    const id = (test.title.match(/^([A-Z]+(?:-[A-Z])?-\d+[a-z]?)/) ?? test.title.match(/^(KD-\d+)/) ?? [null, "—"])[1]
    const expectedFail = path.includes("regression/pending") && /regra desejada/.test(test.title)
    let status = STATUS[test.status] ?? test.status
    if (expectedFail && test.status === "passed") status = "🟠 falha esperada (defeito presente)"
    const area = (AREAS.find(([, re]) => re.test(id)) ?? ["Outros"])[0]
    rows.push({ area, id, title: test.title.replace(/\|/g, "\\|"), path, status })
  }
}

const lines = [
  "# Matriz de testes — resultado real",
  "",
  "> Arquivo GERADO por `scripts/test-matrix.mjs` (`pnpm test:matrix`). Não editar à mão.",
  `> Gerado em ${new Date().toISOString()} · Vitest: ${report.numPassedTests} aprovados, ${report.numFailedTests} falhos, ${report.numPendingTests} pulados, ${report.numTotalTests} no total.`,
  "> Os casos de `tests/regression/pending` marcados como \"falha esperada\" usam `it.fails`: a regra desejada ainda não é atendida (ver docs/BASELINE_0.6.0.2.md).",
  "> E2E (Playwright) e emuladores (projetos `emulator` e `auth-emulator`) NÃO são executados por este comando: estão listados na última seção, com o último resultado real registrado (pendentes marcados como NÃO EXECUTADO).",
  "",
]
for (const [area] of [...AREAS, ["Outros"]]) {
  const group = rows.filter((row) => row.area === area)
  if (group.length === 0) continue
  lines.push(`## ${area} (${group.length})`, "", "| ID | Cenário / regra | Arquivo | Resultado |", "|---|---|---|---|")
  for (const row of group) lines.push(`| ${row.id} | ${row.title} | \`${row.path}\` | ${row.status} |`)
  lines.push("")
}
// Sprint de destino dos defeitos remanescentes (consolidação da baseline,
// definida pelo proprietário; KD-06 antecipado para a 00.4 em 2026-12-14, D-13). O estado vem do resultado real desta execução.
const KD_TARGET = {
  "KD-03": "03",
  "KD-04": "13",
  "KD-06": "00.4 (antecipado da 07, D-13)",
  "KD-12": "03 (todas as construções: terreno, ocupação e conectividade; sem relevo da 0.8)",
  "KD-19": "03",
}
// Corrigidos e promovidos (evidência apagada; regra desejada virou teste
// normal). O estado vem do resultado real dos testes promovidos.
const KD_PROMOTED = {
  "KD-02": { sprint: "01", ids: ["UI-20", "UI-21", "UI-22"] },
  "KD-13": { sprint: "01", ids: ["UI-30", "UI-31", "UI-32", "UI-33", "UI-34"] },
  "KD-14": { sprint: "01", ids: ["PER-06", "PER-07", "PER-08"] },
  "KD-01": { sprint: "02", ids: ["CLK-14", "CLK-15", "CLK-16"] },
  // Antecipado da Sprint 03 para a 02.1 (prompt 21). Reconciliação do save: PER-R-01..10.
  "KD-22": { sprint: "02.1 (antecipado da 03)", ids: ["CID-I-30", "CID-I-31", "CID-I-32", "CID-I-33", "CID-I-34", "CID-I-35", "CID-I-36", "CID-I-37", "CID-I-38", "CID-I-39", "CID-I-40"] },
}
lines.push(
  "## Distribuição dos defeitos remanescentes (consolidação da baseline)",
  "",
  "| KD | Sprint de destino | Regra desejada (`it.fails`) nesta execução |",
  "|---|---|---|",
)
for (const [kd, sprint] of Object.entries(KD_TARGET)) {
  const desired = rows.filter((row) => row.id === kd && /regra desejada/.test(row.title))
  const state = desired.length === 0 ? "❓ teste não encontrado" : desired.map((row) => row.status).join(" · ")
  lines.push(`| ${kd} | ${sprint} | ${state} |`)
}
lines.push(
  "",
  "### Defeitos corrigidos e promovidos",
  "",
  "| KD | Sprint | Testes promovidos | Resultado nesta execução |",
  "|---|---|---|---|",
)
for (const [kd, { sprint, ids }] of Object.entries(KD_PROMOTED)) {
  const promoted = rows.filter((row) => ids.includes(row.id))
  const pending = rows.filter((row) => row.id === kd)
  const allPass = promoted.length === ids.length && promoted.every((row) => row.status.startsWith("✅"))
  const state = pending.length > 0 ? "⚠️ ainda existe teste em regression/pending" : allPass ? "✅ aprovados" : `❌ ${promoted.length}/${ids.length} encontrados ou com falha`
  lines.push(`| ${kd} | ${sprint} | ${ids.join(", ")} | ${state} |`)
}
const untracked = [...new Set(rows.filter((row) => row.area === "Defeitos conhecidos (expected-failure)" && /regra desejada/.test(row.title)).map((row) => row.id))].filter((kd) => !(kd in KD_TARGET))
if (untracked.length > 0) lines.push("", `> ⚠️ KD com \`it.fails\` sem sprint de destino registrada: ${untracked.join(", ")}`)
lines.push("")

// Suítes que dependem de infraestrutura e NÃO são executadas por este comando.
// Os IDs são extraídos dos arquivos (fonte da verdade). O "último resultado
// registrado" é um registro MANUAL da última execução real, mantido aqui para
// não confundir casos escritos com casos executados.
const EXTERNAL = [
  {
    file: "tests/emulator-auth/auth-bridge.test.ts",
    command: "`pnpm test:emulator:auth` (Auth Emulator, sem Java)",
    last: "✅ 4/4 aprovados (validação final da Sprint 00.1, sandbox)",
  },
  {
    file: "tests/emulator/api-firestore.test.ts",
    command: "`pnpm test:emulator` (Auth + Firestore Emulator, Java 21)",
    last: "⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2",
  },
  {
    file: "tests/e2e/smoke.spec.ts",
    command: "`pnpm test:e2e` (Chromium ×3 viewports) / `pnpm test:e2e:webkit`",
    last: "✅ Chromium 12/12 (execução da Sprint 00.1); ⏳ WebKit NÃO EXECUTADO",
  },
  {
    file: "tests/e2e/full-flow.emulator.spec.ts",
    command: "E2E com emulador completo (docs/VALIDACAO_LOCAL.md §8.3)",
    last: "⏳ NÃO EXECUTADO (depende do Firestore Emulator)",
  },
]
lines.push(
  "## Fora do `pnpm test:matrix` — dependem de infraestrutura",
  "",
  "> Casos **escritos**; o resultado abaixo é o último registro manual de execução real, não deste comando.",
  "",
  "| ID | Cenário / regra | Arquivo | Comando | Último resultado registrado |",
  "|---|---|---|---|---|",
)
for (const suite of EXTERNAL) {
  const source = readFileSync(suite.file, "utf8")
  for (const match of source.matchAll(/(?:^|\s)(?:it|test)\(\s*"(((?:[A-Z][A-Z0-9]*-)+\d+)[^"]*)"/gm)) {
    lines.push(`| ${match[2]} | ${match[1].replace(/\|/g, "\\|")} | \`${suite.file}\` | ${suite.command} | ${suite.last} |`)
  }
}
lines.push("")
writeFileSync("docs/MATRIZ_DE_TESTES.md", lines.join("\n"))
console.log(`[test-matrix] docs/MATRIZ_DE_TESTES.md: ${rows.length} casos; vitest exit ${run.status}`)
process.exit(run.status ?? 1)
