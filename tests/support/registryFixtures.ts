import { readFileSync } from "node:fs"

// Arquivos A/B/C EXPORTADOS DE VERDADE pelos builds de cada versão do registro
// (02.1.0 = ca3166e, 02.1.1 = 327efde, 02.1.2 = Sprint 02.1 prompt 18), usados
// pelos testes de compatibilidade retroativa (DBG-26..29, DBG-I-47..50).

export type JsonObject = Record<string, unknown>
export interface RegistryFixture { scenario: JsonObject; patch: JsonObject; profile: JsonObject }

export const COMPAT_VERSIONS = ["02.1.0", "02.1.1", "02.1.2"] as const

export function loadRegistryFixture(version: string): RegistryFixture {
  return JSON.parse(readFileSync(`tests/fixtures/debugtools/registry-${version}.json`, "utf8")) as RegistryFixture
}
