// ESLint do PolyCity (Sprint 00.1 — KD-16). Flat config, ESLint 9.
// Ver docs/TESTES.md, seção "Lint", para a justificativa de cada bloco.
import { defineConfig, globalIgnores } from "eslint/config"
import js from "@eslint/js"
import nextCoreWebVitals from "eslint-config-next/core-web-vitals"
import nextTypescript from "eslint-config-next/typescript"
import globals from "globals"
import tseslint from "typescript-eslint"

export default defineConfig([
  // Artefatos gerados — nunca são código-fonte.
  globalIgnores([
    ".next/**",
    "node_modules/**",
    "coverage/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
    "next-env.d.ts",
    "public/**",
  ]),

  // Erros de programação da linguagem (no-undef é coberto pelo TypeScript).
  js.configs.recommended,

  // Next.js + React + React Hooks + jsx-a11y + import + TypeScript (preset oficial do Next 16).
  ...nextCoreWebVitals,
  ...nextTypescript,

  // Regras com informação de tipos (erros de programação assíncronos etc.).
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    languageOptions: {
      parserOptions: {
        // vitest.config.mts fica fora do tsconfig (o `include` cobre só .ts/.tsx); é analisado pelo projeto padrão.
        projectService: { allowDefaultProject: ["vitest.config.mts"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "no-undef": "off", // o compilador TypeScript já verifica (recomendação oficial do typescript-eslint)
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-expect-error": "allow-with-description" }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports", disallowTypeAnnotations: false }],
    },
  },

  // Qualidade e segurança (regras do núcleo, sem falsos positivos sistemáticos).
  {
    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",
      "no-proto": "error",
      "no-extend-native": "error",
      "no-caller": "error",
      "no-debugger": "error",
      "no-var": "error",
      "prefer-const": "error",
      eqeqeq: ["error", "smart"],
      "no-self-compare": "error",
      "no-unmodified-loop-condition": "error",
      "no-unreachable-loop": "error",
      "no-promise-executor-return": "error",
      "no-constructor-return": "error",
    },
  },
  {
    // Mesmo padrão de arquivos em que o preset do Next registra os plugins import/react.
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "import/no-duplicates": "error", // entende `import type`, ao contrário de no-duplicate-imports
      "react/jsx-no-target-blank": "error",
      "react/no-danger": "error",
      "react/jsx-no-script-url": "error",
    },
  },

  // Scripts Node (CommonJS/ESM) e arquivos de configuração.
  {
    files: ["scripts/**/*.mjs", "*.config.{mjs,mts,ts}", "tests/support/**/*.cjs"],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ["**/*.cjs"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node } },
    rules: { "@typescript-eslint/no-require-imports": "off" }, // CommonJS legítimo (mock de fontes do Next)
  },

  // Testes: mesmas regras; apenas o ambiente Node/Vitest.
  {
    files: ["tests/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.node } },
  },
  // Arquivos JavaScript não participam do programa TypeScript: sem regras tipadas.
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [tseslint.configs.disableTypeChecked],
  },
])
