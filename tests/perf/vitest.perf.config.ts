import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Configuração isolada do ensaio de desempenho. Não faz parte de `pnpm test`.
// Usa os mesmos dublês de firebase-admin do projeto `integration`.
const root = fileURLToPath(new URL("../../", import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      "@": root,
      "server-only": fileURLToPath(new URL("../support/server-only.ts", import.meta.url)),
    },
  },
  test: {
    root,
    watch: false,
    include: ["tests/perf/**/*.perf.ts"],
    environment: "node",
    setupFiles: ["tests/support/setup.integration.ts"],
    testTimeout: 60 * 60 * 1000,
  },
})
