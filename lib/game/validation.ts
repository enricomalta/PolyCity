// Validação estrutural das intenções enviadas pelo cliente (Sprint 00.1 —
// KD-07, KD-08, KD-09, KD-11). Roda ANTES de qualquer acesso ao Firestore:
// uma ação estruturalmente inválida nunca abre transação, nunca cobra e nunca
// persiste nada.
//
// Escopo: forma e domínio dos campos (tipos, inteiros, limites do grid, listas
// fechadas, números finitos, tamanhos). As REGRAS DE JOGO (terreno permitido,
// dinheiro, ocupação, conexão viária etc.) continuam em lib/game/server.ts e
// continuam respondendo HTTP 200 com success:false.
//
// Contrato preservado: corpo que não é objeto ou `type` desconhecido seguem
// para o servidor, que responde 200 success:false "Ação desconhecida."
// (teste API-M-01).

import { BUILDINGS } from "./buildings"
import { GRID_SIZE } from "./constants"
import { TAX_RATE_LIMITS } from "./balance"
import type { BuildingType, GameAction, TerrainType } from "@/types/game"
import type { CitizenClass, CityPolicy, CityRegion, RegionZone } from "@/types/city"

export type ActionValidation =
  | { kind: "valid"; action: GameAction }
  | { kind: "invalid"; message: string }
  | { kind: "unknown" }

export const KNOWN_ACTION_TYPES = [
  "BUILD",
  "DEMOLISH",
  "SET_TERRAIN",
  "SET_TERRAIN_BATCH",
  "ROTATE",
  "MOVE",
  "SET_POLICY",
  "DEMARCATE_REGION",
  "RENAME_CITY",
  "DELETE_REGION",
  "OCCUPY",
  "ARRIVE_WORK",
  "ARRIVE_HOME",
  "SYNC_TIME_STAGE",
  "VACATE",
  "CLOSE",
  "OPEN",
] as const satisfies ReadonlyArray<GameAction["type"]>

const TERRAINS: readonly TerrainType[] = ["GRASS", "WATER", "ROCK", "FOREST", "SAND"]
const REGION_ZONES: readonly RegionZone[] = ["RESIDENTIAL", "COMMERCIAL", "INDUSTRIAL", "MIXED", "PARK"]
const CITIZEN_CLASSES: readonly CitizenClass[] = ["LOW", "MIDDLE", "HIGH"]
const ECONOMIC_MODELS: ReadonlyArray<CityPolicy["economicModel"]> = ["SANDBOX", "SOCIAL_MARKET", "FREE_MARKET", "PLANNED_ECONOMY", "WELFARE_STATE"]
const IDEOLOGIES: ReadonlyArray<CityPolicy["ideology"]> = [
  "SOCIAL_DEMOCRACY",
  "LIBERALISM",
  "CONSERVATISM",
  "ECOLOGISM",
  "LIBERTARIANISM",
  "SOCIALISM",
  "NEOLIBERALISM",
  "WELFARE_STATE",
  "FISCAL_AUSTERITY",
  "DEVELOPMENTALISM",
  "ECO_SOCIALISM",
  "STATE_CAPITALISM",
  "PROGRESSIVISM",
  "TECHNOCRACY",
]

/** Maior seleção possível de tiles (o grid inteiro). */
export const MAX_TILES_PER_ACTION = GRID_SIZE * GRID_SIZE
/** Teto defensivo para valores monetários da política (salário, aluguel, consumo). */
export const MAX_POLICY_MONEY = 1_000_000
/** Rotação aceita em ROTATE/MOVE (o servidor normaliza para 0–3). */
const MAX_ABS_ROTATION = 1000
const MAX_ABS_COORDINATE = 1_000_000
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

class ValidationError extends Error {}

function fail(message: string): never {
  throw new ValidationError(message)
}

type Obj = Record<string, unknown>

function isObject(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

// Coordenada de ação: inteiro (KD-08). Inteiros fora do grid continuam sendo
// recusados pelas regras do servidor com a mensagem de jogo atual (ex.: BUILD
// → "Não é possível construir aqui.", GRD-I-04), sem débito nem escrita.
function coordinate(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || Math.abs(value) > MAX_ABS_COORDINATE) fail(`Coordenada inválida (${field}).`)
  return value
}

// Coordenada que precisa estar DENTRO do grid já na validação (tiles de
// região: o servidor não tem outra checagem — KD-11).
function gridCoord(value: unknown, field: string): number {
  const coord = coordinate(value, field)
  if (coord < 0 || coord >= GRID_SIZE) fail(`Coordenada fora do mapa (${field}).`)
  return coord
}

function integer(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) fail(`Valor inválido (${field}).`)
  return value
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], message: string): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) fail(message)
  return value as T
}

function buildingType(value: unknown): BuildingType {
  if (typeof value !== "string" || !Object.prototype.hasOwnProperty.call(BUILDINGS, value)) fail("Tipo de construção inválido.")
  return value as BuildingType
}

function identifier(value: unknown, field: string): string {
  if (typeof value !== "string" || !ID_PATTERN.test(value)) fail(`Identificador inválido (${field}).`)
  return value
}

function tileList(value: unknown, field: string, requireInGrid: boolean): Array<{ x: number; z: number }> {
  if (!Array.isArray(value)) fail(`Lista de tiles inválida (${field}).`)
  if (value.length === 0 || value.length > MAX_TILES_PER_ACTION) fail(`Quantidade de tiles inválida (${field}).`)
  const seen = new Set<string>()
  const tiles: Array<{ x: number; z: number }> = []
  for (const item of value as unknown[]) {
    if (!isObject(item)) fail(`Tile inválido (${field}).`)
    const read = requireInGrid ? gridCoord : coordinate
    const tile = { x: read(item.x, `${field}.x`), z: read(item.z, `${field}.z`) }
    const key = `${tile.x}:${tile.z}`
    if (seen.has(key)) continue // duplicatas não mudam o resultado; descartadas
    seen.add(key)
    tiles.push(tile)
  }
  return tiles
}

function finiteNumber(value: unknown, field: string, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(`Valor numérico inválido (${field}).`)
  if (value < min || value > max) fail(`Valor fora do intervalo permitido (${field}).`)
}

// Valida os campos PRESENTES da política. Faixas como 0–100 (alíquotas,
// TAX_RATE_LIMITS) e 0–3 (verbas) são normalizadas pelo servidor (POL-I-02);
// aqui só se recusa o que não é um número finito, enums desconhecidos, mapas
// malformados e valores monetários absurdos.
function validatePolicy(value: unknown): CityPolicy {
  if (!isObject(value)) fail("Política inválida.")
  if (value.economicModel !== undefined) oneOf(value.economicModel, ECONOMIC_MODELS, "Modelo econômico inválido.")
  if (value.ideology !== undefined) oneOf(value.ideology, IDEOLOGIES, "Ideologia inválida.")
  if (value.taxRate !== undefined) finiteNumber(value.taxRate, "taxRate", -1e6, 1e6)

  const numericMap = (map: unknown, field: string, min: number, max: number) => {
    if (map === undefined) return
    if (!isObject(map)) fail(`Política inválida (${field}).`)
    for (const [key, item] of Object.entries(map)) {
      if (item !== undefined) finiteNumber(item, `${field}.${key}`, min, max)
    }
  }
  numericMap(value.classTaxRates, "classTaxRates", -1e6, 1e6)
  numericMap(value.selectiveTaxes, "selectiveTaxes", -1e6, 1e6)
  numericMap(value.services, "services", -1e6, 1e6)
  numericMap(value.utilityFunding, "utilityFunding", -1e6, 1e6)

  if (value.prices !== undefined) {
    if (!isObject(value.prices)) fail("Política inválida (prices).")
    numericMap(value.prices.salary, "prices.salary", -MAX_POLICY_MONEY, MAX_POLICY_MONEY)
    numericMap(value.prices.rent, "prices.rent", -MAX_POLICY_MONEY, MAX_POLICY_MONEY)
    numericMap(value.prices.consumption, "prices.consumption", -MAX_POLICY_MONEY, MAX_POLICY_MONEY)
    if (value.prices.jobs !== undefined && !Array.isArray(value.prices.jobs)) fail("Política inválida (prices.jobs).")
  }
  // sanitizePolicy (server.ts) lê apenas os campos conhecidos; extras são ignorados.
  return value as unknown as CityPolicy
}

function validateRegion(value: unknown): CityRegion {
  if (!isObject(value)) fail("Região inválida.")
  const id = identifier(value.id, "region.id")
  if (typeof value.name !== "string") fail("Nome de região inválido.")
  const name = value.name.trim()
  if (!name) fail("A região precisa de nome e pelo menos um tile.")
  const zone = oneOf(value.zone, REGION_ZONES, "Zona inválida.")
  const citizenClass = value.citizenClass === undefined ? undefined : oneOf(value.citizenClass, CITIZEN_CLASSES, "Classe social inválida.")
  const tiles = tileList(value.tiles, "region.tiles", true)
  if (value.taxRate !== undefined) finiteNumber(value.taxRate, "region.taxRate", TAX_RATE_LIMITS.regional.min, TAX_RATE_LIMITS.regional.max)
  if (value.createdAt !== undefined && (typeof value.createdAt !== "string" || value.createdAt.length > 64)) fail("Data da região inválida.")
  const createdAt = typeof value.createdAt === "string" && Number.isFinite(Date.parse(value.createdAt)) ? value.createdAt : ""

  // Objeto reconstruído campo a campo: nenhum campo extra do cliente é persistido.
  return {
    id,
    name,
    zone,
    ...(citizenClass ? { citizenClass } : {}),
    tiles,
    ...(typeof value.taxRate === "number" ? { taxRate: value.taxRate } : {}),
    createdAt,
  }
}

function validateKnown(input: Obj, type: GameAction["type"]): GameAction {
  switch (type) {
    case "BUILD":
      return {
        type,
        buildingType: buildingType(input.buildingType),
        x: coordinate(input.x, "x"),
        z: coordinate(input.z, "z"),
        rotation: integer(input.rotation, "rotation", 0, 3),
      }
    case "DEMOLISH":
      return {
        type,
        x: coordinate(input.x, "x"),
        z: coordinate(input.z, "z"),
        ...(input.buildingType === undefined ? {} : { buildingType: buildingType(input.buildingType) }),
      }
    case "SET_TERRAIN":
      return { type, x: coordinate(input.x, "x"), z: coordinate(input.z, "z"), terrain: oneOf(input.terrain, TERRAINS, "Tipo de terreno inválido.") }
    case "SET_TERRAIN_BATCH":
      return { type, tiles: tileList(input.tiles, "tiles", false), terrain: oneOf(input.terrain, TERRAINS, "Tipo de terreno inválido.") }
    case "ROTATE":
      return { type, x: coordinate(input.x, "x"), z: coordinate(input.z, "z"), rotation: integer(input.rotation, "rotation", -MAX_ABS_ROTATION, MAX_ABS_ROTATION) }
    case "MOVE":
      return {
        type,
        x: coordinate(input.x, "x"),
        z: coordinate(input.z, "z"),
        toX: coordinate(input.toX, "toX"),
        toZ: coordinate(input.toZ, "toZ"),
        rotation: integer(input.rotation, "rotation", -MAX_ABS_ROTATION, MAX_ABS_ROTATION),
      }
    case "SET_POLICY":
      return { type, policy: validatePolicy(input.policy) }
    case "DEMARCATE_REGION":
      return { type, region: validateRegion(input.region) }
    case "RENAME_CITY":
      if (typeof input.name !== "string" || input.name.length > 200) fail("Nome da cidade inválido.")
      return { type, name: input.name }
    case "DELETE_REGION":
      return { type, regionId: identifier(input.regionId, "regionId") }
    case "ARRIVE_WORK":
    case "ARRIVE_HOME":
      return { type, citizenId: identifier(input.citizenId, "citizenId") }
    case "SYNC_TIME_STAGE":
      return { type }
    case "OCCUPY":
    case "VACATE":
    case "CLOSE":
    case "OPEN":
      return { type, x: coordinate(input.x, "x"), z: coordinate(input.z, "z") }
  }
}

export function validateGameAction(input: unknown): ActionValidation {
  if (!isObject(input) || typeof input.type !== "string" || !(KNOWN_ACTION_TYPES as readonly string[]).includes(input.type)) {
    return { kind: "unknown" }
  }
  try {
    return { kind: "valid", action: validateKnown(input, input.type as GameAction["type"]) }
  } catch (error) {
    if (error instanceof ValidationError) return { kind: "invalid", message: error.message }
    throw error
  }
}
