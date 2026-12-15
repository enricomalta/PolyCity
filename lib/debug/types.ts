// ---------------------------------------------------------------------------
// DebugTools (Sprint 02.1) — tipos compartilhados entre cliente e servidor.
//
// Nada aqui importa código de servidor: o registro é público (descreve o que
// existe), mas a EXECUÇÃO de qualquer comando acontece somente no backend
// (app/api/debug + lib/debug/server), depois de autorização explícita.
// ---------------------------------------------------------------------------

/** Estado de implementação de um módulo/categoria do DebugTools. */
export type ModuleStatus = "IMPLEMENTED" | "PARTIAL" | "LOCKED"

/** Permissões verificadas no servidor (lib/debug/server/access.ts). */
export type DebugPermission =
  | "debug:read" // ver o registro, os cenários e o histórico
  | "debug:sandbox" // criar/alterar/excluir cenários experimentais
  | "debug:godmode" // suspender regras dentro de um cenário
  | "debug:balance" // substituir parâmetros de balanceamento num cenário
  | "debug:visual" // controles locais de visualização (relógio visual, câmera)

export const ALL_DEBUG_PERMISSIONS: readonly DebugPermission[] = [
  "debug:read",
  "debug:sandbox",
  "debug:godmode",
  "debug:balance",
  "debug:visual",
]

/** Natureza do que um parâmetro representa (o proprietário pediu a distinção). */
export type ParameterKind =
  | "BALANCING" // coeficiente de balanceamento (balance.ts)
  | "SIMULATION_STATE" // estado da simulação de um cenário (caixa, política…)
  | "TIME" // relógio do cenário
  | "GRAPHICS" // parâmetros visuais locais
  | "ENGINE_LIMIT" // limite técnico do motor (somente leitura)

export type ParameterValueType = "number" | "integer" | "boolean" | "select" | "string"

export interface ParameterDef {
  id: string
  moduleId: string
  name: string
  description: string
  kind: ParameterKind
  valueType: ParameterValueType
  unit: string
  /** Arquivo e símbolo de origem (rastreabilidade do patch de configuração). */
  sourceFile: string
  sourceSymbol: string
  /** Valor original (padrão do código). */
  defaultValue: number | boolean | string
  min?: number
  max?: number
  step?: number
  options?: readonly { value: string; label: string }[]
  /** Pode ser substituído dentro de um cenário experimental (sem reinício). */
  sandboxOverridable: boolean
  /** Exige alteração de código + reinício para valer (só exportável em patch). */
  requiresRestart: boolean
  /** Sprint de origem. */
  originSprint: string
}

export type ArgType = "number" | "integer" | "boolean" | "select" | "string" | "json"

export interface ArgDef {
  name: string
  label: string
  type: ArgType
  required: boolean
  min?: number
  max?: number
  step?: number
  maxLength?: number
  unit?: string
  options?: readonly { value: string; label: string }[]
  defaultValue?: number | boolean | string
  help?: string
}

/** Onde o comando executa. "server" = rota autorizada; "client" = só visual local. */
export type CommandExecutor = "server" | "client"

export type CommandScope =
  | "GLOBAL" // não depende de cenário (ex.: criar cenário)
  | "SANDBOX" // exige um cenário experimental
  | "LOCAL_VIEW" // afeta só a visualização deste navegador

export interface CommandDef {
  id: string
  moduleId: string
  label: string
  description: string
  executor: CommandExecutor
  scope: CommandScope
  permission: DebugPermission
  args: readonly ArgDef[]
  /** Altera o estado do cenário (entra no histórico, no log e no undo). */
  mutates: boolean
  /** Pode ser desfeito por snapshot automático (somente comandos de cenário). */
  undoable: boolean
  /** Regras do jogo suspensas por este comando (God Mode deixa explícito). */
  suspendsRules?: readonly string[]
  /** Comandos que criam um cenário novo (scenario.import, regression.run…). */
  createsSandbox?: boolean
}

export interface EventDef {
  id: string
  moduleId: string
  name: string
  description: string
  status: "IMPLEMENTED" | "LOCKED"
  plannedSprint?: string
  /** Efeito real descrito (só para eventos implementados). */
  effect?: string
}

export interface EntityInspectorDef {
  id: "citizen" | "building" | "region" | "chunk" | "road"
  name: string
  description: string
  status: ModuleStatus
  plannedSprint?: string
  /** Comandos de domínio disponíveis para a entidade (nunca campos brutos). */
  commands: readonly string[]
  fields: readonly string[]
}

export interface ScenarioPresetDef {
  id: string
  name: string
  description: string
  /** Sequência de comandos REAIS aplicada a um cenário novo. */
  steps: readonly { command: string; args: Record<string, unknown> }[]
  origin: "blank" | "cloneOwnCity"
}

export interface ModuleDef {
  id: string
  category: string
  name: string
  description: string
  originSprint: string
  /** Versão planejada (para módulos bloqueados) ou a atual. */
  plannedVersion: string
  /** Sprint responsável por implementar/desbloquear. */
  responsibleSprint: string
  dependencies: readonly string[]
  status: ModuleStatus
  /** Estado da implementação em texto (o que já existe / o que falta). */
  implementationState: string
  /** Critério objetivo para desbloquear (ou o que falta para completar). */
  unlockCriteria: string
  permissions: readonly DebugPermission[]
  parameters: readonly string[]
  commands: readonly string[]
  events: readonly string[]
  entities: readonly string[]
  securityRequirements: readonly string[]
  /** Controles que dependem das Sprints 00.3/00.4 e seguem bloqueados. */
  lockedControls?: readonly { name: string; reason: string; sprint: string }[]
}

// ---------------------------------------------------------------------------
// Protocolo da rota /api/debug
// ---------------------------------------------------------------------------
export type CommandOrigin = "ui" | "import" | "replay" | "scenario"

export interface DebugCommandEnvelope {
  commandId: string
  command: string
  sandboxId?: string
  expectedRevision?: number
  args: Record<string, unknown>
  origin: CommandOrigin
}

export type DebugErrorCode =
  | "DISABLED"
  | "FORBIDDEN"
  | "UNAUTHENTICATED"
  | "INVALID"
  | "UNKNOWN_COMMAND"
  | "LOCKED"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "LIMIT"
  | "REJECTED"
  | "SERVER"

export interface HistoryEntry {
  id: string
  /** ISO do instante real. */
  at: string
  /** Instante simulado do cenário (ms virtuais) e rótulo legível. */
  simulatedAt: number
  simulatedLabel: string
  category: string
  entity: string | null
  parameter: string | null
  oldValue: unknown
  newValue: unknown
  command: string
  commandId: string
  result: "OK" | "REJECTED" | "ERROR"
  message: string
  errors: string[]
  origin: CommandOrigin
  scope: string
}

export interface SandboxSimState {
  paused: boolean
  speed: number
  anchorRealMs: number
  anchorVirtualMs: number
}

export interface GodModeState {
  freeConstruction: boolean
  unlimitedMoney: boolean
  /** Caixa salvo ao ligar o dinheiro ilimitado (restaurado ao desligar). */
  moneyBeforeUnlimited: number | null
  freezeWear: boolean
  freezeCitizens: boolean
}

export interface FlowFreezeState {
  freezeRevenue: boolean
  freezeExpenses: boolean
}

export interface SnapshotMeta {
  id: string
  label: string
  kind: "MANUAL" | "UNDO" | "REDO" | "INITIAL"
  createdAt: string
  revision: number
  simulatedAt: number
}

export interface CommandLogEntry {
  command: string
  args: Record<string, unknown>
  simulatedAt: number
}

export interface IntegrityIssue {
  code: string
  message: string
  entity?: string
}

export interface IntegrityReport {
  ok: boolean
  /** Lista ARMAZENADA (até `storedLimit` itens, por tamanho do documento). */
  issues: IntegrityIssue[]
  // Extensão ADITIVA (prompt 14). Opcional: documentos e arquivos anteriores
  // não têm estes campos e continuam válidos (sem eles, total = issues.length,
  // e o servidor recalcula a partir do estado quando precisa do número real).
  /** Quantidade REAL de inconsistências, independente do limite armazenado. */
  total?: number
  /** true quando `issues` guarda menos itens que `total`. */
  truncated?: boolean
  /** Limite de itens guardados em `issues`. */
  storedLimit?: number
}
