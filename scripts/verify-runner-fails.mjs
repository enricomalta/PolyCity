#!/usr/bin/env node
// Prova (critério de aceite 2 da Sprint 00) de que o runner FALHA diante de uma
// assertiva incorreta: cria um teste temporário com expect(1).toBe(2), executa
// o Vitest e exige código de saída ≠ 0. O arquivo é removido em qualquer caso,
// então nenhum teste artificialmente quebrado fica no repositório.
import { spawnSync } from "node:child_process"
import { rmSync, writeFileSync } from "node:fs"
// Windows: "pnpm" é pnpm.cmd e só pode ser iniciado via shell (Node ≥ 18.20.2/20.12.2
// recusa .cmd sem shell). Argumentos fixos, sem espaços nem entrada do usuário.
const useShell = process.platform === "win32"

const file = "tests/unit/__runner_canary__.test.ts"
writeFileSync(
  file,
  'import { expect, it } from "vitest"\nit("canário: assertiva propositalmente incorreta", () => { expect(1).toBe(2) })\n',
)
let code
try {
  const run = spawnSync("pnpm", ["exec", "vitest", "run", "--project", "unit", file], { stdio: "inherit", shell: useShell })
  code = run.status
} finally {
  rmSync(file, { force: true })
}
if (code === 0) {
  console.error("[runner-canary] ERRO: o Vitest terminou com 0 diante de uma assertiva falsa.")
  process.exit(1)
}
console.log(`[runner-canary] OK: o Vitest falhou como esperado (exit ${code}). Arquivo temporário removido.`)
