import {
  DEFAULT_TOLERANCES,
  FORMAT_CONFIG_PATCH,
  FORMAT_REGRESSION,
  type ConfigPatchFile,
  type RegressionProfileFile,
  type ScenarioFile,
} from "./contracts"
import { INVARIANT_IDS } from "./invariants"
import { PARAMETER_BY_ID } from "./registry/parameters"
import { DEBUGTOOLS_REGISTRY_VERSION, DEBUGTOOLS_SCHEMA_VERSION, GAME_VERSION } from "./version"

// Construtores dos arquivos A e C (puros; usados pelo painel). O formato B é
// montado no servidor, que guarda o estado inicial do cenário.

export function buildConfigPatch(input: {
  overrides: Record<string, number>
  baseCommit: string
  profileName: string
  description: string
  reason: string
  authority: string
  exportedAt?: string
}): ConfigPatchFile {
  const changes = Object.entries(input.overrides)
    .map(([parameterId, newValue]) => ({ def: PARAMETER_BY_ID.get(parameterId), newValue }))
    .filter((c): c is { def: NonNullable<typeof c.def>; newValue: number } => Boolean(c.def) && c.newValue !== c.def?.defaultValue)
    .map(({ def, newValue }) => ({
      parameterId: def.id,
      sourceFile: def.sourceFile,
      sourceSymbol: def.sourceSymbol,
      previousValue: Number(def.defaultValue),
      newValue,
      unit: def.unit,
      reason: input.reason,
      authority: input.authority,
      requiresRestart: def.requiresRestart,
    }))
  return {
    format: FORMAT_CONFIG_PATCH,
    schemaVersion: DEBUGTOOLS_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    baseCommit: input.baseCommit,
    registryVersion: DEBUGTOOLS_REGISTRY_VERSION,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    profileName: input.profileName,
    description: input.description,
    changes,
  }
}

export function buildRegressionProfile(input: {
  scenario: ScenarioFile
  testId: string
  description: string
  render: Record<string, number | null> | null
  viewport: string | null
  exportedAt?: string
}): RegressionProfileFile {
  const { scenario } = input
  return {
    format: FORMAT_REGRESSION,
    schemaVersion: DEBUGTOOLS_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    baseCommit: scenario.baseCommit,
    registryVersion: DEBUGTOOLS_REGISTRY_VERSION,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    testId: input.testId,
    commit: scenario.baseCommit,
    description: input.description,
    initialScenario: scenario,
    configs: scenario.configs,
    commands: scenario.commands,
    events: scenario.events,
    expectedResults: scenario.expectedFinalState ?? {},
    invariants: [...INVARIANT_IDS],
    metrics: { server: scenario.expectedFinalState ?? {}, render: input.render },
    tolerances: { ...DEFAULT_TOLERANCES },
    environment: { runtime: "browser", viewport: input.viewport, gameVersion: GAME_VERSION, registryVersion: DEBUGTOOLS_REGISTRY_VERSION },
  }
}
