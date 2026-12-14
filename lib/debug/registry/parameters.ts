import {
  DEFAULT_BUDGET_COEFFICIENTS,
  TAX_DISCONTENT_REFERENCE,
  TAX_RATE_LIMITS,
  TICK_MS,
  TICKS_PER_GAME_DAY,
  type BudgetCoefficients,
} from "@/lib/game/balance"
import { DEFAULT_GAME_CLOCK_CONFIG } from "@/lib/game/clock"
import { GRID_SIZE, STARTING_MONEY } from "@/lib/game/constants"
import { DEFAULT_POLICY } from "@/lib/game/economy"
import type { ParameterDef } from "../types"

// ---------------------------------------------------------------------------
// Registro de PARÂMETROS (Sprint 02.1).
//
// Cada entrada aponta para o arquivo e o símbolo reais de onde o valor vem.
// - BALANCING com `sandboxOverridable`: pode ser substituído DENTRO de um
//   cenário experimental (efeito real via BudgetInput.coefficients).
// - `requiresRestart`: só pode ser proposto num patch de configuração (formato
//   A); o valor efetivo continua o do código até alguém alterar o arquivo.
// - ENGINE_LIMIT: somente leitura.
// Nenhum parâmetro aqui permite editar memória, arquivos ou propriedades
// desconhecidas: o servidor só aceita ids deste registro.
// ---------------------------------------------------------------------------

/** Limite de cidadãos de um cenário: documento Firestore de 1 MiB (ver DEBUGTOOLS_MODULOS.md). */
export const SANDBOX_MAX_CITIZENS = 2_500

/** Limite de ticks por comando de ciclo manual (10 dias de jogo). */
export const SANDBOX_MAX_MANUAL_TICKS = TICKS_PER_GAME_DAY * 10

/** Limite de minutos de jogo por salto de tempo (10 anos de jogo). */
export const SANDBOX_MAX_ADVANCE_MINUTES = 10 * 365 * 1440

/** Limite de passos de reconciliação por salto granular. */
export const SANDBOX_MAX_ADVANCE_STEPS = 4_000

const BAL = "lib/game/balance.ts"

function balancing(
  key: keyof BudgetCoefficients,
  sourceSymbol: string,
  name: string,
  description: string,
  unit: string,
  max: number,
  step: number,
): ParameterDef {
  return {
    id: `balance.${key}`,
    moduleId: "economy.balancing",
    name,
    description,
    kind: "BALANCING",
    valueType: "number",
    unit,
    sourceFile: BAL,
    sourceSymbol,
    defaultValue: DEFAULT_BUDGET_COEFFICIENTS[key],
    min: 0,
    max,
    step,
    sandboxOverridable: true,
    requiresRestart: false,
    originSprint: "01",
  }
}

export const PARAMETERS: readonly ParameterDef[] = [
  balancing("serviceAdminCostPerLevel", "SERVICE_ADMIN_COST_PER_LEVEL", "Custo administrativo por nível de verba", "Custo fixo de cada nível de verba de cada serviço, mesmo sem prédio em operação.", "$/dia por nível", 100, 0.05),
  balancing("serviceOperationCostPerResidentPerLevel", "SERVICE_OPERATION_COST_PER_RESIDENT_PER_LEVEL", "Custo de operação por morador e nível", "Cobrado só quando o serviço tem infraestrutura em operação.", "$/dia por morador e nível", 10, 0.01),
  balancing("municipalUpkeepRatePerDay", "MUNICIPAL_UPKEEP_RATE_PER_DAY", "Taxa de manutenção municipal", "Fração diária do custo de construção de serviços e infraestrutura em operação.", "fração/dia", 0.1, 0.0005),
  balancing("energyImportPrice", "ENERGY_IMPORT_PRICE", "Preço de importação de energia", "Preço pago por unidade de déficit de energia (redes ligadas à borda).", "$/unidade/dia", 10, 0.01),
  balancing("waterImportPrice", "WATER_IMPORT_PRICE", "Preço de importação de água", "Preço pago por unidade de déficit de água (redes ligadas à borda).", "$/unidade/dia", 10, 0.01),
  balancing("energyExportPrice", "ENERGY_EXPORT_PRICE", "Preço de exportação de energia", "Receita por unidade de excedente exportável de energia.", "$/unidade/dia", 10, 0.01),
  balancing("waterExportPrice", "WATER_EXPORT_PRICE", "Preço de exportação de água", "Receita por unidade de excedente exportável de água.", "$/unidade/dia", 10, 0.01),
  {
    id: "balance.startingMoney",
    moduleId: "economy.balancing",
    name: "Caixa inicial",
    description: "Caixa de uma cidade nova. Aplica-se só na criação; em cenários use o ajuste de saldo.",
    kind: "BALANCING",
    valueType: "number",
    unit: "$",
    sourceFile: "lib/game/constants.ts",
    sourceSymbol: "STARTING_MONEY",
    defaultValue: STARTING_MONEY,
    min: 0,
    max: 1_000_000,
    step: 100,
    sandboxOverridable: false,
    requiresRestart: true,
    originSprint: "baseline",
  },
  {
    id: "balance.taxDiscontentReference",
    moduleId: "economy.balancing",
    name: "Referência documental de descontentamento tributário",
    description: "Não altera cálculo na Sprint 01; reservado às sprints de população e governança.",
    kind: "BALANCING",
    valueType: "number",
    unit: "%",
    sourceFile: BAL,
    sourceSymbol: "TAX_DISCONTENT_REFERENCE",
    defaultValue: TAX_DISCONTENT_REFERENCE,
    min: 0,
    max: 100,
    step: 1,
    sandboxOverridable: false,
    requiresRestart: true,
    originSprint: "01",
  },
  {
    id: "time.tickMs",
    moduleId: "simulation.time",
    name: "Intervalo entre lançamentos",
    description: "Base temporal do caixa. Mudar exige reinício e revisão da 00.4 (somente leitura).",
    kind: "ENGINE_LIMIT",
    valueType: "integer",
    unit: "ms reais",
    sourceFile: BAL,
    sourceSymbol: "TICK_MS",
    defaultValue: TICK_MS,
    sandboxOverridable: false,
    requiresRestart: true,
    originSprint: "01",
  },
  {
    id: "time.ticksPerGameDay",
    moduleId: "simulation.time",
    name: "Lançamentos por dia de jogo",
    description: "Derivado de 24 min reais ÷ 30 s (somente leitura).",
    kind: "ENGINE_LIMIT",
    valueType: "integer",
    unit: "ticks/dia",
    sourceFile: BAL,
    sourceSymbol: "TICKS_PER_GAME_DAY",
    defaultValue: TICKS_PER_GAME_DAY,
    sandboxOverridable: false,
    requiresRestart: true,
    originSprint: "01",
  },
  {
    id: "time.realMinutesPerGameDay",
    moduleId: "simulation.time",
    name: "Minutos reais por dia de jogo",
    description: "Relógio do jogo (1 s real = 1 min de jogo). Somente leitura; a sincronização autoritativa é da 00.4.",
    kind: "ENGINE_LIMIT",
    valueType: "integer",
    unit: "min reais",
    sourceFile: "lib/game/clock.ts",
    sourceSymbol: "DEFAULT_GAME_CLOCK_CONFIG.realMinutesPerGameDay",
    defaultValue: DEFAULT_GAME_CLOCK_CONFIG.realMinutesPerGameDay,
    sandboxOverridable: false,
    requiresRestart: true,
    originSprint: "baseline",
  },
  {
    id: "economy.taxLimitMax",
    moduleId: "economy.treasury",
    name: "Alíquota máxima",
    description: "TAX_RATE_LIMITS (0–100%) — decisão do proprietário; não alterar (somente leitura).",
    kind: "ENGINE_LIMIT",
    valueType: "integer",
    unit: "%",
    sourceFile: BAL,
    sourceSymbol: "TAX_RATE_LIMITS.income.max",
    defaultValue: TAX_RATE_LIMITS.income.max,
    sandboxOverridable: false,
    requiresRestart: true,
    originSprint: "01",
  },
  {
    id: "economy.defaultIncomeTaxMiddle",
    moduleId: "economy.treasury",
    name: "Imposto de renda padrão (classe média)",
    description: "Valor inicial da política de uma cidade nova. Em cenários, altere pelo comando de alíquota (estado, não balanceamento).",
    kind: "SIMULATION_STATE",
    valueType: "integer",
    unit: "%",
    sourceFile: "lib/game/economy.ts",
    sourceSymbol: "DEFAULT_POLICY.classTaxRates.MIDDLE",
    defaultValue: DEFAULT_POLICY.classTaxRates.MIDDLE,
    min: 0,
    max: 100,
    sandboxOverridable: false,
    requiresRestart: true,
    originSprint: "01",
  },
  {
    id: "population.maxSandboxCitizens",
    moduleId: "population.core",
    name: "Limite de cidadãos por cenário",
    description: "Documento único do Firestore (1 MiB). 10 mil a 100 mil exigem a 00.3 (PostgreSQL) e chunks.",
    kind: "ENGINE_LIMIT",
    valueType: "integer",
    unit: "cidadãos",
    sourceFile: "lib/debug/registry/parameters.ts",
    sourceSymbol: "SANDBOX_MAX_CITIZENS",
    defaultValue: SANDBOX_MAX_CITIZENS,
    sandboxOverridable: false,
    requiresRestart: true,
    originSprint: "02.1",
  },
  {
    id: "world.gridSize",
    moduleId: "buildings.core",
    name: "Tamanho do mapa",
    description: "Grade de tiles da cidade (somente leitura; território/chunks na 0.8.0).",
    kind: "ENGINE_LIMIT",
    valueType: "integer",
    unit: "tiles por lado",
    sourceFile: "lib/game/constants.ts",
    sourceSymbol: "GRID_SIZE",
    defaultValue: GRID_SIZE,
    sandboxOverridable: false,
    requiresRestart: true,
    originSprint: "baseline",
  },
]

export const PARAMETER_BY_ID: ReadonlyMap<string, ParameterDef> = new Map(PARAMETERS.map((p) => [p.id, p]))

/** Converte o id do parâmetro de balanceamento na chave de BudgetCoefficients. */
export function coefficientKeyFor(parameterId: string): keyof BudgetCoefficients | null {
  const def = PARAMETER_BY_ID.get(parameterId)
  if (!def || !def.sandboxOverridable || !parameterId.startsWith("balance.")) return null
  const key = parameterId.slice("balance.".length) as keyof BudgetCoefficients
  return key in DEFAULT_BUDGET_COEFFICIENTS ? key : null
}

/** Valida um valor para um parâmetro (tipo, faixa, passo). */
export function validateParameterValue(parameterId: string, value: unknown): { ok: true; value: number } | { ok: false; message: string } {
  const def = PARAMETER_BY_ID.get(parameterId)
  if (!def) return { ok: false, message: `Parâmetro desconhecido: ${parameterId}.` }
  if (def.valueType !== "number" && def.valueType !== "integer") return { ok: false, message: `${def.name}: tipo não numérico.` }
  if (typeof value !== "number" || !Number.isFinite(value)) return { ok: false, message: `${def.name}: valor deve ser um número finito.` }
  if (def.valueType === "integer" && !Number.isInteger(value)) return { ok: false, message: `${def.name}: valor deve ser inteiro.` }
  if (def.min !== undefined && value < def.min) return { ok: false, message: `${def.name}: mínimo ${def.min}.` }
  if (def.max !== undefined && value > def.max) return { ok: false, message: `${def.name}: máximo ${def.max}.` }
  return { ok: true, value }
}
