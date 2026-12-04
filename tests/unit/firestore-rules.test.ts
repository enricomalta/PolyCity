import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

// P-04 (Sprint 00.1) — auditoria ESTÁTICA de firestore.rules contra a arquitetura.
// Não substitui a execução das regras no Firestore Emulator (EMU-05..EMU-12 em
// tests/emulator/api-firestore.test.ts, pendentes por falta de Java no sandbox):
// estes testes provam (1) a forma do arquivo de regras e (2) a premissa de
// arquitetura que torna o deny-all seguro — nenhum código de cliente acessa o
// Firestore diretamente; todo acesso passa pelas rotas /api com Admin SDK.

const root = process.cwd()
const rules = readFileSync(join(root, "firestore.rules"), "utf8")
// /\r?\n/: em checkouts Windows com core.autocrlf=true o arquivo vem com CRLF.
const code = rules
  .split(/\r?\n/)
  .map((line) => line.replace(/\/\/.*$/, ""))
  .join("\n")

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return entry === "node_modules" ? [] : sourceFiles(path)
    return /\.(ts|tsx|js|jsx|mjs)$/.test(entry) ? [path] : []
  })
}

describe("firestore.rules — auditoria estática (P-04)", () => {
  it("RUL-01: rules_version 2 e um único bloco service cloud.firestore", () => {
    expect(code).toMatch(/rules_version\s*=\s*'2'\s*;/)
    expect(code.match(/service\s+cloud\.firestore/g)).toHaveLength(1)
  })

  it("RUL-02: a única permissão é `allow read, write: if false` no curinga recursivo", () => {
    const allows = [...code.matchAll(/allow\s+([^:]+):\s*if\s+([^;]+);/g)].map((m) => ({ ops: m[1].trim(), cond: m[2].trim() }))
    expect(allows).toEqual([{ ops: "read, write", cond: "false" }])
    expect(code).toMatch(/match\s+\/databases\/\{database\}\/documents\s*\{\s*match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;/)
  })

  it("RUL-03: nenhuma condição permissiva (if true, request.auth != null sozinho, funções auxiliares)", () => {
    expect(code).not.toMatch(/if\s+true/)
    expect(code).not.toMatch(/request\.auth/)
    expect(code).not.toMatch(/\bfunction\b/)
  })

  it("RUL-04: firebase.json aponta o emulador para este arquivo de regras", () => {
    const config = JSON.parse(readFileSync(join(root, "firebase.json"), "utf8")) as { firestore?: { rules?: string } }
    expect(config.firestore?.rules).toBe("firestore.rules")
  })

  it("RUL-07: código das regras é idêntico às regras de produção informadas pelo proprietário (só comentários diferem)", () => {
    // Referência: regras de produção confirmadas pelo proprietário em 2026-12-04 (Sprint 00.1).
    const production = `rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}`
    const normalize = (text: string) => text.split(/\r?\n/).map((line) => line.replace(/\/\/.*$/, "")).join(" ").replace(/\s+/g, " ").trim()
    expect(normalize(rules)).toBe(normalize(production))
  })

  it("RUL-05: premissa de arquitetura — nenhum código de app importa SDK cliente de dados (firebase/firestore, database, storage)", () => {
    const offenders = ["app", "components", "hooks", "lib", "services", "types"]
      .flatMap((dir) => sourceFiles(join(root, dir)))
      .filter((file) => /from\s+["']firebase\/(firestore|database|storage)(\/[a-z-]+)?["']/.test(readFileSync(file, "utf8")))
      .map((file) => relative(root, file))
    expect(offenders).toEqual([])
  })

  it("RUL-06: Admin SDK (que ignora as regras) só em módulos server-only, nunca 'use client'", () => {
    const users = ["app", "components", "hooks", "lib", "services"]
      .flatMap((dir) => sourceFiles(join(root, dir)))
      .filter((file) => /from\s+["']firebase-admin(\/[a-z-]+)?["']/.test(readFileSync(file, "utf8")))
      .map((file) => relative(root, file))
    expect(users.length).toBeGreaterThan(0)
    for (const file of users) {
      const source = readFileSync(join(root, file), "utf8")
      expect(source, `${file} não pode ser módulo de cliente`).not.toMatch(/^\s*["']use client["']/m)
      expect(source, `${file} deve importar server-only`).toMatch(/^import\s+["']server-only["']/m)
    }
  })
})
