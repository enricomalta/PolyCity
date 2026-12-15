// Hooks de carregamento (module.register) para scripts administrativos em
// Node puro importarem módulos TypeScript do repositório (lib/**) SEM build e
// sem dependências novas: usa o `typescript` já presente em devDependencies.
//  - resolve: "@/x" → <raiz>/x; especificadores relativos sem extensão → .ts,
//    .tsx ou /index.ts (como o bundler do Next/Vitest).
//  - load: .ts/.tsx → JavaScript (ESM) via ts.transpileModule.
// Usado por scripts/reconcile-orphans.mjs. Não afeta o app nem os testes.
import { existsSync, readFileSync, statSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import path from "node:path"

let root = process.cwd()
let ts = null

export async function initialize(data) {
  if (data?.root) root = data.root
  ts = (await import(pathToFileURL(path.join(root, "node_modules", "typescript", "lib", "typescript.js")).href)).default
}

function candidate(base) {
  if (existsSync(base) && statSync(base).isFile()) return base
  for (const ext of [".ts", ".tsx", ".mjs", ".js"]) if (existsSync(base + ext)) return base + ext
  for (const index of ["index.ts", "index.tsx"]) if (existsSync(path.join(base, index))) return path.join(base, index)
  return null
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    throw new Error("Script administrativo não pode importar módulos 'server-only' (ex.: lib/firebase/admin.ts).")
  }
  let base = null
  if (specifier.startsWith("@/")) base = path.join(root, specifier.slice(2))
  else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier)
  }
  if (base && !/\.(c|m)?js$/.test(base)) {
    const file = candidate(base)
    if (file) return { url: pathToFileURL(file).href, shortCircuit: true }
  }
  return nextResolve(specifier, context)
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("file:") && /\.tsx?$/.test(url)) {
    const source = readFileSync(fileURLToPath(url), "utf8")
    const out = ts.transpileModule(source, {
      fileName: fileURLToPath(url),
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, verbatimModuleSyntax: false, isolatedModules: true },
    })
    return { format: "module", source: out.outputText, shortCircuit: true }
  }
  return nextLoad(url, context)
}
