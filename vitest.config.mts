import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Infraestrutura de testes do PolyCity (Sprint 00).
// Ver docs/TESTES.md para a estratégia completa e o significado de cada projeto.
//
// Projetos:
//  - unit                → lógica pura (lib/game, lib/api, services) e componentes
//                          React em DOM simulado (arquivos *.dom.test.tsx usam jsdom).
//  - integration         → rotas Next (app/api) + lib/game/server.ts reais, com o
//                          SDK firebase-admin substituído por um Firestore/Auth em
//                          memória APENAS na fronteira externa (tests/support).
//  - regression-pending  → defeitos conhecidos (IDs KD-xx) marcados com `it.fails`.
//                          Passam enquanto o defeito existir; se alguém corrigir o
//                          defeito, o teste FALHA e obriga a promoção ao gate.
//  - emulator            → testes contra o Firebase Emulator Suite (projeto demo-*).
//                          Só rodam via `pnpm test:emulator`; abortam fora do emulador.

const root = fileURLToPath(new URL("./", import.meta.url))
const alias = {
  "@": root,
  // `server-only` é resolvido internamente pelo Next. Fora do bundler do Next
  // ele não existe em node_modules; o stub vazio preserva o import real do
  // módulo sob teste (lib/game/server.ts, lib/firebase/admin.ts).
  "server-only": fileURLToPath(new URL("./tests/support/server-only.ts", import.meta.url)),
}

export default defineConfig({
  resolve: { alias },
  test: {
    // Nunca em watch quando CI=true; scripts de CI usam `vitest run`.
    watch: false,
    restoreMocks: true,
    unstubEnvs: true,
    coverage: {
      provider: "v8",
      reportsDirectory: "./coverage",
      reporter: ["text", "text-summary", "json-summary", "html", "lcov"],
      include: [
        "lib/**/*.{ts,tsx}",
        "app/api/**/*.ts",
        "services/**/*.ts",
        "hooks/**/*.{ts,tsx}",
        "components/**/*.{ts,tsx}",
        "types/**/*.ts",
      ],
      exclude: ["**/*.d.ts"],
      // Sem thresholds na Sprint 00: a baseline é medida primeiro (ver docs/TESTES.md).
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.{ts,tsx}"],
          environment: "node",
          setupFiles: ["tests/support/setup.unit.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.{ts,tsx}"],
          environment: "node",
          setupFiles: ["tests/support/setup.integration.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "regression-pending",
          include: ["tests/regression/pending/**/*.test.{ts,tsx}"],
          environment: "node",
          setupFiles: ["tests/support/setup.integration.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "emulator",
          include: ["tests/emulator/**/*.test.ts"],
          environment: "node",
          setupFiles: ["tests/support/setup.emulator.ts"],
          // Emulador real: sem paralelismo entre arquivos para não disputar dados.
          fileParallelism: false,
          // EMU-13..16 provocam disputa real de transações no mesmo documento: no
          // Firestore Emulator a transação perdedora espera o lock e o Admin SDK a
          // repete com backoff. Somado a cadastro + criação de cidade, isso passou
          // dos 5 s padrão no CI (EMU-14, run 47439282391), com as asserções
          // corretas nos outros runs. O limite cobre só latência de infraestrutura;
          // nenhuma asserção ou resultado esperado mudou.
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        // Sprint 00.1 (P-03): SOMENTE o Auth Emulator real (Node puro, sem Java).
        // firebase-admin/auth e firebase/auth são os SDKs reais; o Firestore
        // continua em memória (o Firestore Emulator exige Java).
        extends: true,
        test: {
          name: "auth-emulator",
          include: ["tests/emulator-auth/**/*.test.ts"],
          environment: "node",
          setupFiles: ["tests/support/setup.auth-emulator.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
})
