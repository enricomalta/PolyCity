import { COMMANDS } from "./registry/commands"
import { PARAMETERS } from "./registry/parameters"
import { DEBUGTOOLS_REGISTRY_VERSION } from "./version"

// ---------------------------------------------------------------------------
// Tabela EXPLÍCITA de compatibilidade retroativa do registro (Sprint 02.1,
// prompt 18 — decisão C do proprietário). Política permanente em
// docs/PROMPT_MESTRE.md ("Compatibilidade de contratos do DebugTools").
//
// Cada versão do registro lista o que ENTROU nela em relação à anterior. O
// perfil de uma versão antiga = registro atual MENOS tudo o que entrou depois.
// Um arquivo exportado por uma versão antiga é validado comando a comando,
// parâmetro a parâmetro e argumento a argumento pelas regras DAQUELA versão:
// um comando que ainda não existia nela é recusado (o arquivo não pode tê-lo
// gerado). Versões fora da tabela são recusadas (nunca aceitas por padrão).
//
// Regras para editar (obrigatórias):
//  - novo comando/parâmetro/opção → nova linha com a versão incrementada;
//  - argumento cujo formato MUDA → registrar em `argumentChanges` da versão
//    em que mudou o esquema antigo é deixado de aceitar (incompatível); nesse
//    caso a versão anterior deixa de ser "SUPPORTED" até existir conversão;
//  - remover um comando/parâmetro → incompatível: marcar as versões que o
//    usam como "UNSUPPORTED" (com motivo) em vez de apagá-las.
// ---------------------------------------------------------------------------

export type CompatStatus = "CURRENT" | "SUPPORTED" | "UNSUPPORTED"

export interface RegistryRevision {
  version: string
  /** Origem da mudança (sprint/prompt). */
  origin: string
  summary: string
  addedCommands: readonly string[]
  addedParameters: readonly string[]
  /** Comandos cujo esquema de argumentos mudou de forma incompatível nesta versão. */
  argumentChanges: readonly string[]
  /** UNSUPPORTED exige motivo; CURRENT só na última linha. */
  status: CompatStatus
  unsupportedReason?: string
}

export const REGISTRY_HISTORY: readonly RegistryRevision[] = [
  {
    version: "02.1.0",
    origin: "Sprint 02.1 (commit ca3166e, registro inicial)",
    summary: "Registro inicial do DebugTools (42 comandos).",
    addedCommands: [],
    addedParameters: [],
    argumentChanges: [],
    status: "SUPPORTED",
  },
  {
    version: "02.1.1",
    origin: "Sprint 02.1 (commit 327efde, cenário ativo integrado)",
    summary: "Novo comando game.action (ação normal do jogo no cenário ativo).",
    addedCommands: ["game.action"],
    addedParameters: [],
    argumentChanges: [],
    status: "SUPPORTED",
  },
  {
    version: "02.1.2",
    origin: "Sprint 02.1, prompt 17 (commit efd6d45) + versão formalizada no prompt 18 (opção C)",
    summary: "Novo comando traffic.completeTrips (lote de chegadas do tráfego no cenário ativo).",
    addedCommands: ["traffic.completeTrips"],
    addedParameters: [],
    argumentChanges: [],
    status: "CURRENT",
  },
]

export interface RegistryProfile {
  version: string
  status: Exclude<CompatStatus, "UNSUPPORTED">
  commands: ReadonlySet<string>
  parameters: ReadonlySet<string>
}

export type ProfileLookup =
  | { ok: true; profile: RegistryProfile }
  | { ok: false; message: string }

/**
 * Perfil (comandos e parâmetros válidos) da versão do registro declarada por
 * um arquivo. Versões desconhecidas, malformadas ou sem suporte são recusadas.
 */
export function registryProfile(version: unknown): ProfileLookup {
  const supported = REGISTRY_HISTORY.filter((r) => r.status !== "UNSUPPORTED").map((r) => r.version).join(", ")
  if (typeof version !== "string") return { ok: false, message: `registryVersion ausente (suportadas: ${supported}).` }
  const index = REGISTRY_HISTORY.findIndex((r) => r.version === version)
  if (index === -1) return { ok: false, message: `Registro ${version} desconhecido (suportadas: ${supported}).` }
  const revision = REGISTRY_HISTORY[index]
  if (revision.status === "UNSUPPORTED") return { ok: false, message: `Registro ${version} sem compatibilidade: ${revision.unsupportedReason ?? "incompatível"}.` }
  const later = REGISTRY_HISTORY.slice(index + 1)
  // Mudança incompatível de argumentos posterior = versão não pode ser lida.
  const broken = later.flatMap((r) => r.argumentChanges)
  if (broken.length) return { ok: false, message: `Registro ${version} incompatível: argumentos de ${broken.join(", ")} mudaram depois.` }
  const laterCommands = new Set(later.flatMap((r) => r.addedCommands))
  const laterParameters = new Set(later.flatMap((r) => r.addedParameters))
  return {
    ok: true,
    profile: {
      version,
      status: revision.status,
      commands: new Set(COMMANDS.map((c) => c.id).filter((id) => !laterCommands.has(id))),
      parameters: new Set(PARAMETERS.map((p) => p.id).filter((id) => !laterParameters.has(id))),
    },
  }
}

/** Perfil da versão atual (sempre existe — garantido por DBG-26). */
export function currentRegistryProfile(): RegistryProfile {
  const lookup = registryProfile(DEBUGTOOLS_REGISTRY_VERSION)
  if (!lookup.ok) throw new Error(lookup.message)
  return lookup.profile
}

/** Posição da versão na tabela (-1 = desconhecida). Usada para ordenar versões. */
export function registryVersionIndex(version: unknown): number {
  return REGISTRY_HISTORY.findIndex((r) => r.version === version)
}

/** Versões aceitas na importação (para mensagens e documentação). */
export function supportedRegistryVersions(): string[] {
  return REGISTRY_HISTORY.filter((r) => r.status !== "UNSUPPORTED").map((r) => r.version)
}

/** Sanidade da tabela (testada em DBG-26): a última linha é a versão atual. */
export function registryHistoryIssues(): string[] {
  const issues: string[] = []
  const last = REGISTRY_HISTORY[REGISTRY_HISTORY.length - 1]
  if (last.version !== DEBUGTOOLS_REGISTRY_VERSION || last.status !== "CURRENT") issues.push(`última linha deve ser ${DEBUGTOOLS_REGISTRY_VERSION} (CURRENT)`)
  if (REGISTRY_HISTORY.filter((r) => r.status === "CURRENT").length !== 1) issues.push("exatamente uma versão CURRENT")
  const versions = new Set<string>()
  const commandIds = new Set(COMMANDS.map((c) => c.id))
  const parameterIds = new Set(PARAMETERS.map((p) => p.id))
  const added = new Set<string>()
  for (const r of REGISTRY_HISTORY) {
    if (versions.has(r.version)) issues.push(`versão repetida ${r.version}`)
    versions.add(r.version)
    if (r.status === "UNSUPPORTED" && !r.unsupportedReason) issues.push(`${r.version}: UNSUPPORTED sem motivo`)
    for (const id of r.addedCommands) {
      if (!commandIds.has(id)) issues.push(`${r.version}: comando ${id} não existe no registro`)
      if (added.has(id)) issues.push(`${r.version}: comando ${id} adicionado duas vezes`)
      added.add(id)
    }
    for (const id of r.addedParameters) if (!parameterIds.has(id)) issues.push(`${r.version}: parâmetro ${id} não existe no registro`)
  }
  return issues
}
