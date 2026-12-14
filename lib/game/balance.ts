import type { PublicService } from "@/types/city"
import type { BuildingType } from "@/types/game"
import { DEFAULT_GAME_CLOCK_CONFIG } from "./clock"

// ---------------------------------------------------------------------------
// Coeficientes de balanceamento da economia — Sprint 01.
//
// ÚNICO lugar para ajustar a economia. Todos os valores monetários são em $
// POR DIA DE JOGO (decisão do proprietário na Sprint 01). Status: PROPOSTA,
// sujeita à validação do proprietário (docs/sprints/SPRINT_01.md §4).
//
// Os preços que o prefeito edita no Gabinete (salários, aluguéis e consumos)
// ficam na política da cidade (`policy.prices`, defaults em economy.ts) e
// também são valores por dia de jogo. Aqui ficam só os coeficientes que o
// jogador não edita.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Limites tributários — FONTE ÚNICA (retificação da Sprint 01, proprietário).
//
// Toda alíquota vai de 0% a 100% da SUA base de cálculo. A liberdade
// administrativa do prefeito é preservada, inclusive para decisões extremas
// ou economicamente prejudiciais: não há teto "de segurança" (nem 30%, nem
// 50%). As consequências de impostos altos (descontentamento, evasão,
// emigração etc.) são das sprints de população/governança — ver
// docs/ROADMAP.md, "Diretrizes de tributação".
//
// Usado por: sanitizePolicy e migratePolicy (backend), validateRegion
// (validação da API) e MayorPanel (interface).
// ---------------------------------------------------------------------------
export const TAX_RATE_LIMITS = {
  /** Imposto de renda por classe: % do salário efetivo do trabalhador empregado. */
  income: { min: 0, max: 100 },
  /** Imposto regional: % do salário efetivo; SUBSTITUI o da classe (nunca soma). */
  regional: { min: 0, max: 100 },
  /** Impostos seletivos (consumo, energia, água, combustível): % do preço do consumo efetivo. */
  selective: { min: 0, max: 100 },
} as const

export type TaxKind = keyof typeof TAX_RATE_LIMITS

/**
 * Normaliza uma alíquota para o intervalo do seu tipo (inteiro, em %). Valores
 * não numéricos viram o mínimo; a API já recusa não-finitos antes daqui.
 */
export function clampTaxRate(value: number, kind: TaxKind): number {
  const { min, max } = TAX_RATE_LIMITS[kind]
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, Math.round(value)))
}

/**
 * Referência DOCUMENTAL para as sprints de população e governança: acima
 * deste ponto a tributação poderá gerar descontentamento progressivo. NÃO é
 * limite e não altera nenhum cálculo na Sprint 01.
 */
export const TAX_DISCONTENT_REFERENCE = 30

/** Intervalo real entre dois lançamentos no caixa (ms). Preservado da baseline. */
export const TICK_MS = 30_000

/** Duração real de um dia de jogo (ms): 24 min reais (relógio preservado). */
export const REAL_MS_PER_GAME_DAY = DEFAULT_GAME_CLOCK_CONFIG.realMinutesPerGameDay * 60_000

/** Lançamentos por dia de jogo: 24 min / 30 s = 48. Cada um lança 1/48 do saldo diário. */
export const TICKS_PER_GAME_DAY = REAL_MS_PER_GAME_DAY / TICK_MS

/**
 * Custo administrativo de cada nível de verba de cada serviço ($/dia por
 * nível). É o único custo de um serviço sem nenhum prédio em operação
 * (estrutura mínima da secretaria). Justificativa: 8 serviços no nível 1
 * custam $4/dia — irrelevante para uma cidade que gere bem, mas verbas
 * máximas sem infraestrutura ($12/dia) pesam no início.
 */
export const SERVICE_ADMIN_COST_PER_LEVEL = 0.5

/**
 * Custo de operação por morador atendido, por nível de verba ($/dia). Só é
 * cobrado quando o serviço tem pelo menos um prédio em operação
 * (`SERVICE_INFRASTRUCTURE`). Justificativa: 100 moradores no nível 1 custam
 * $10/dia por serviço — menos que o imposto de renda médio de 100 moradores
 * (~$45 trabalhadores × ~$3,6), para que serviços básicos caibam no orçamento,
 * mas o nível 3 em todos os serviços exige receita maior.
 */
export const SERVICE_OPERATION_COST_PER_RESIDENT_PER_LEVEL = 0.1

/**
 * Manutenção diária de cada equipamento municipal em operação, como fração do
 * custo de construção (categorias SERVICES e INFRASTRUCTURE; vias fechadas não
 * operam). 0,2%/dia: um hospital ($1.500) custa $3/dia; 16 trechos de rede
 * elétrica até a borda ($80 cada) custam $2,56/dia; uma estrada ($10) $0,02/dia.
 */
export const MUNICIPAL_UPKEEP_RATE_PER_DAY = 0.002

/**
 * Preço de compra de energia/água de fora da cidade ($ por unidade de déficit
 * por dia). Só redes ligadas à borda importam.
 */
export const ENERGY_IMPORT_PRICE = 0.3
export const WATER_IMPORT_PRICE = 0.25

/**
 * Preço de venda do excedente exportável ($ por unidade por dia). Menor que o
 * de importação (sem arbitragem: construir para exportar só se paga a longo
 * prazo). Uma usina (100 unidades, $1.000, manutenção $2/dia) exportando
 * 90 unidades rende $9/dia: retorno em ~143 dias de jogo (~57 h reais).
 */
export const ENERGY_EXPORT_PRICE = 0.1
export const WATER_EXPORT_PRICE = 0.08

/**
 * Prédios que caracterizam cada serviço "em operação". Sem nenhum deles, o
 * serviço custa apenas a administração.
 */
export const SERVICE_INFRASTRUCTURE: Record<PublicService, readonly BuildingType[]> = {
  education: ["ELEMENTARY_SCHOOL", "HIGH_SCHOOL", "UNIVERSITY"],
  health: ["MEDICAL_CENTER", "HOSPITAL"],
  security: ["POLICE_STATION", "POLICE_DEPARTMENT"],
  prevention: ["CIVIL_DEFENSE", "FIRE_STATION"],
  waste: ["GARBAGE_COLLECTION"],
  transit: ["BUS_STOP", "BUS_TERMINAL", "BUS_BRIDGE"],
  roads: ["ROAD", "BRIDGE"],
  sewage: ["SEWER_NETWORK", "SEWAGE_TREATMENT_PLANT"],
}

/**
 * Comércio que vende ao consumidor ("mercado"): o imposto sobre consumo só
 * incide se houver pelo menos um desses prédios com funcionário.
 */
export const MARKET_BUILDINGS: readonly BuildingType[] = [
  "SHOP",
  "GROCERY_STORE",
  "COMMERCIAL_BUILDING",
  "CLOTHING_STORE",
  "CAR_DEALERSHIP",
  "BUILDING_SUPPLY_STORE",
]

/** O imposto sobre combustível só incide se houver um posto com funcionário. */
export const FUEL_BUILDINGS: readonly BuildingType[] = ["GAS_STATION"]

// ---------------------------------------------------------------------------
// Sprint 02.1 — coeficientes do orçamento como OBJETO (interface de domínio).
//
// As constantes acima continuam sendo a fonte única dos valores padrão. Este
// objeto só os agrupa para que `computeBudget` aceite substituições EXPLÍCITAS
// (usadas exclusivamente pelos cenários experimentais do DebugTools). Sem
// substituições, o resultado é idêntico ao da Sprint 01 (BAL-01..03).
// TICK_MS / TICKS_PER_GAME_DAY NÃO entram aqui: mudam a base temporal e exigem
// reinício (patch de configuração com requiresRestart = true).
// ---------------------------------------------------------------------------
export interface BudgetCoefficients {
  serviceAdminCostPerLevel: number
  serviceOperationCostPerResidentPerLevel: number
  municipalUpkeepRatePerDay: number
  energyImportPrice: number
  waterImportPrice: number
  energyExportPrice: number
  waterExportPrice: number
}

export const DEFAULT_BUDGET_COEFFICIENTS: Readonly<BudgetCoefficients> = Object.freeze({
  serviceAdminCostPerLevel: SERVICE_ADMIN_COST_PER_LEVEL,
  serviceOperationCostPerResidentPerLevel: SERVICE_OPERATION_COST_PER_RESIDENT_PER_LEVEL,
  municipalUpkeepRatePerDay: MUNICIPAL_UPKEEP_RATE_PER_DAY,
  energyImportPrice: ENERGY_IMPORT_PRICE,
  waterImportPrice: WATER_IMPORT_PRICE,
  energyExportPrice: ENERGY_EXPORT_PRICE,
  waterExportPrice: WATER_EXPORT_PRICE,
})

/**
 * Combina os padrões com substituições explícitas. Só números finitos e não
 * negativos são aceitos; qualquer outra coisa mantém o padrão (as faixas
 * permitidas são validadas antes, no registro de parâmetros do DebugTools).
 */
export function resolveBudgetCoefficients(overrides?: Partial<BudgetCoefficients>): BudgetCoefficients {
  const out: BudgetCoefficients = { ...DEFAULT_BUDGET_COEFFICIENTS }
  if (!overrides) return out
  for (const key of Object.keys(out) as (keyof BudgetCoefficients)[]) {
    const value = overrides[key]
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) out[key] = value
  }
  return out
}

/**
 * Fluxos do caixa considerados num lançamento. Padrão: ambos (comportamento da
 * Sprint 01). Congelar receitas ou despesas só é possível em cenários
 * experimentais do DebugTools.
 */
export interface BudgetFlow {
  revenue: boolean
  expenses: boolean
}
