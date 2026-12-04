#!/usr/bin/env node
// Gate de qualidade do PolyCity (Sprint 00) — usado por `pnpm test:ci`.
// Executa TODAS as etapas (mesmo após falhas, para relatório completo) e sai
// com código ≠ 0 se QUALQUER etapa falhar. Nenhuma etapa é opcional por padrão.
//
// Variáveis:
//   CI_GATE_BUILD=offline  → usa scripts/build-offline.mjs (sem rede p/ fontes)
//   CI_GATE_SKIP=build,lint → pula etapas EXPLICITAMENTE (aparece no relatório
//                             como SKIPPED e o gate termina com código 1; serve
//                             só para diagnóstico local, nunca para aprovar).
import { spawnSync } from "node:child_process"
// Windows: "pnpm" é pnpm.cmd e só pode ser iniciado via shell (Node ≥ 18.20.2/20.12.2
// recusa .cmd sem shell). Argumentos fixos, sem espaços nem entrada do usuário.
const useShell = process.platform === "win32"

const skip = new Set((process.env.CI_GATE_SKIP ?? "").split(",").map((item) => item.trim()).filter(Boolean))
const buildCommand = process.env.CI_GATE_BUILD === "offline" ? ["node", ["scripts/build-offline.mjs"]] : ["pnpm", ["build"]]

const steps = [
  { id: "typecheck", label: "Typecheck (tsc --noEmit)", cmd: ["pnpm", ["typecheck"]] },
  { id: "lint", label: "Lint (eslint .)", cmd: ["pnpm", ["lint"]] },
  { id: "tests", label: "Unit + integração com cobertura", cmd: ["pnpm", ["test:coverage"]] },
  { id: "regression", label: "Regressões pendentes (expected-failure)", cmd: ["pnpm", ["test:regression"]] },
  { id: "build", label: "Build de produção (next build)", cmd: buildCommand },
]

const results = []
for (const step of steps) {
  if (skip.has(step.id)) {
    results.push({ ...step, status: "SKIPPED", code: null, ms: 0 })
    continue
  }
  console.log(`\n=== [ci-gate] ${step.label} ===`)
  const started = Date.now()
  const run = spawnSync(step.cmd[0], step.cmd[1], { stdio: "inherit", shell: useShell, env: { ...process.env, CI: process.env.CI ?? "1" } })
  const code = run.status ?? 1
  results.push({ ...step, status: code === 0 ? "PASS" : "FAIL", code, ms: Date.now() - started })
}

console.log("\n=== [ci-gate] Resumo ===")
for (const result of results) {
  console.log(`${result.status.padEnd(8)} ${result.label}${result.code === null ? "" : ` (exit ${result.code}, ${(result.ms / 1000).toFixed(1)}s)`}`)
}
const failed = results.filter((result) => result.status !== "PASS")
if (failed.length > 0) {
  console.log(`\n[ci-gate] REPROVADO: ${failed.map((result) => result.id).join(", ")}`)
  process.exit(1)
}
console.log("\n[ci-gate] APROVADO")
