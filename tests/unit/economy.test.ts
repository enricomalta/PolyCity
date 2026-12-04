import { describe, expect, it } from "vitest"
import {
  DEFAULT_POLICY,
  PUBLIC_SERVICES,
  TICK_MS,
  applyBudgetTicks,
  calculateCitizenOpinion,
  deriveBudget,
  deriveServiceIndices,
  deriveState,
} from "@/lib/game/economy"
import type { FundingLevel, PublicService } from "@/types/city"
import { T0 } from "../support/clock"
import { building, citizen, familyTownBuildings, policyWith } from "../fixtures/cities"

// Matriz: Economia (ECO-xx). Os testes descrevem a FÓRMULA ATUAL
// (lib/game/economy.ts) como baseline. Não representam a regra futura da
// Sprint 01; alterações aprovadas devem atualizar estes testes com
// rastreabilidade (ver docs/TESTES.md, "Gate permanente").

const levels = (level: FundingLevel) =>
  Object.fromEntries(PUBLIC_SERVICES.map((service) => [service, level])) as Record<PublicService, FundingLevel>

describe("deriveBudget", () => {
  it("ECO-01: alíquota zero gera receita zero para qualquer base", () => {
    const policy = policyWith({ taxRate: 0 })
    for (const [population, jobs] of [[0, 0], [10, 5], [400, 120]]) {
      expect(deriveBudget(policy, population, jobs).taxRevenue).toBe(0)
    }
  })

  it("ECO-02: receita é monotônica não-decrescente na alíquota, mesma base", () => {
    let previous = -1
    for (let taxRate = 0; taxRate <= 50; taxRate++) {
      const revenue = deriveBudget(policyWith({ taxRate }), 120, 40).taxRevenue
      expect(revenue).toBeGreaterThanOrEqual(previous)
      previous = revenue
    }
  })

  it("ECO-03: identidade net = receita − despesas", () => {
    for (const taxRate of [0, 8, 25, 50]) {
      for (const level of [0, 1, 2, 3] as FundingLevel[]) {
        for (const population of [0, 7, 99]) {
          const budget = deriveBudget(policyWith({ taxRate, services: levels(level) }), population, 13)
          expect(budget.net).toBe(budget.taxRevenue - budget.serviceExpenses)
        }
      }
    }
  })

  it("ECO-04: [atual] fórmula de receita = round((pop×9 + vagas×5) × alíquota/100)", () => {
    expect(deriveBudget(policyWith({ taxRate: 10 }), 100, 20).taxRevenue).toBe(Math.round((100 * 9 + 20 * 5) * 0.1))
  })

  it("ECO-05: [atual] despesa = Σ round(nível × (40 + pop×1,2)) por serviço", () => {
    expect(deriveBudget(policyWith({ services: levels(0) }), 50, 0).serviceExpenses).toBe(0)
    expect(deriveBudget(policyWith({ services: levels(1) }), 0, 0).serviceExpenses).toBe(8 * 40)
    expect(deriveBudget(policyWith({ services: levels(3) }), 10, 0).serviceExpenses).toBe(8 * Math.round(3 * (40 + 12)))
  })

  it("ECO-06: [atual] cidade inicial (2 casas vagas + loja) tem saldo −318 por tick com a política padrão", () => {
    // Evidência para a Sprint 01: população 0 (casas vagas), 6 vagas da loja.
    expect(deriveBudget(DEFAULT_POLICY, 0, 6)).toEqual({ taxRevenue: 2, serviceExpenses: 320, net: -318 })
  })

  it("ECO-23: [atual] cenário relatado na Sprint 01 — 2 casas ocupadas (pop 8) + loja (6 vagas) a 50% arrecadam exatamente $51", () => {
    // Evidência (não contrato): a receita de $51 é reproduzida exatamente.
    // A despesa relatada (~$500) NÃO é reproduzida exatamente: com os níveis
    // padrão (8 serviços no nível 1) é $400; com saneamento travado em 2
    // (cidade sem oferta positiva de água/energia, ver POL-I-03) é $449.
    // A Sprint 01 deve confirmar a configuração real do save do usuário.
    const at50 = policyWith({ taxRate: 50 })
    expect(deriveBudget(at50, 8, 6)).toEqual({ taxRevenue: 51, serviceExpenses: 400, net: -349 })
    const sewageLocked = policyWith({ taxRate: 50, services: { ...DEFAULT_POLICY.services, sewage: 2 } })
    expect(deriveBudget(sewageLocked, 8, 6)).toEqual({ taxRevenue: 51, serviceExpenses: 449, net: -398 })
  })
})

describe("deriveServiceIndices", () => {
  it("ECO-07: sem população o índice é a cobertura nominal do nível (0/30/50/100)", () => {
    for (const [level, expected] of [[0, 0], [1, 30], [2, 50], [3, 100]] as const) {
      const indices = deriveServiceIndices(policyWith({ services: levels(level) }), 0)
      for (const service of PUBLIC_SERVICES) expect(indices[service]).toBe(expected)
    }
  })

  it("ECO-08: com população o índice é limitado pela capacidade e fica em 0..100", () => {
    const indices = deriveServiceIndices(policyWith({ services: levels(3) }), 1000)
    for (const service of PUBLIC_SERVICES) {
      expect(indices[service]).toBeGreaterThanOrEqual(0)
      expect(indices[service]).toBeLessThanOrEqual(100)
    }
    // education: 3 × 45 / 1000 = 13,5% → 14
    expect(indices.education).toBe(14)
  })
})

describe("applyBudgetTicks", () => {
  const buildings = familyTownBuildings({ occupied: true })
  const policy = DEFAULT_POLICY
  const net = deriveBudget(policy, 4, 6 + 8 + 2).net // casa ocupada (4), loja (6), usina (8), caixa (2)

  it("ECO-09: TICK_MS atual é 30 s reais", () => {
    expect(TICK_MS).toBe(30_000)
  })

  it("ECO-10: limite temporal — 29.999 ms não aplica tick; 30.000 ms aplica 1", () => {
    expect(applyBudgetTicks(5000, buildings, policy, T0, T0 + TICK_MS - 1)).toEqual({ money: 5000, lastTickAt: T0 })
    expect(applyBudgetTicks(5000, buildings, policy, T0, T0 + TICK_MS)).toEqual({ money: 5000 + net, lastTickAt: T0 + TICK_MS })
  })

  it("ECO-11: o resto parcial é preservado em lastTickAt (sem cobrança fracionada)", () => {
    const result = applyBudgetTicks(5000, buildings, policy, T0, T0 + 2 * TICK_MS + 12_345)
    expect(result).toEqual({ money: 5000 + 2 * net, lastTickAt: T0 + 2 * TICK_MS })
  })

  it("ECO-12: reconciliação é idempotente — repetir no mesmo instante não muda nada", () => {
    const first = applyBudgetTicks(5000, buildings, policy, T0, T0 + 7 * TICK_MS + 1)
    const second = applyBudgetTicks(first.money, buildings, policy, first.lastTickAt, T0 + 7 * TICK_MS + 1)
    expect(second).toEqual(first)
  })

  it("ECO-13: dividir o período em leituras intermediárias dá o mesmo saldo (sem piso atingido)", () => {
    const end = T0 + 10 * TICK_MS + 5_000
    const single = applyBudgetTicks(100_000, buildings, policy, T0, end)
    let state = { money: 100_000, lastTickAt: T0 }
    for (const at of [T0 + 31_000, T0 + 95_000, T0 + 200_000, end]) {
      state = applyBudgetTicks(state.money, buildings, policy, state.lastTickAt, at)
    }
    expect(state).toEqual(single)
  })

  it("ECO-14: [atual] o tesouro nunca fica negativo (piso em 0)", () => {
    const result = applyBudgetTicks(100, [], policyWith({ services: levels(3) }), T0, T0 + 50 * TICK_MS)
    expect(result.money).toBe(0)
  })

  it("ECO-15: casas vagas não contam população no tick; ocupadas contam", () => {
    const rich = policyWith({ taxRate: 50, services: levels(0) })
    const vacant = applyBudgetTicks(0, [building("HOUSE", 1, 1, { occupied: false })], rich, T0, T0 + TICK_MS)
    const occupied = applyBudgetTicks(0, [building("HOUSE", 1, 1, { occupied: true })], rich, T0, T0 + TICK_MS)
    expect(vacant.money).toBe(0)
    expect(occupied.money).toBe(Math.round(4 * 9 * 0.5))
  })
})

describe("deriveState", () => {
  it("ECO-16: população só soma residências ocupadas", () => {
    const state = deriveState(
      [building("HOUSE", 1, 1, { occupied: true }), building("HOUSE", 2, 1, { occupied: false }), building("SMALL_APARTMENT", 3, 1, { occupied: true })],
      0,
      DEFAULT_POLICY,
      T0,
      T0,
    )
    expect(state.population).toBe(4 + 14)
  })

  it("ECO-17: energia/água: produção conectada menos consumo conectado", () => {
    const state = deriveState(familyTownBuildings({ occupied: true }), 0, DEFAULT_POLICY, T0, T0)
    // Energia: usina +100 (rede alimentada pela fonte). Consumo conectado: casa 2.
    // A loja (6,11) e a caixa d'água (4,9) não tocam o tile com ELECTRIC_GRID.
    // Água: caixa +100. Consumo conectado ao saneamento: casa 2 + usina 4.
    expect(state.energy).toBe(100 - 2)
    expect(state.water).toBe(100 - 2 - 4)
  })

  it("ECO-18: excedente exportável exige rede ligada à borda", () => {
    const local = deriveState(familyTownBuildings({ occupied: true }), 0, DEFAULT_POLICY, T0, T0)
    expect(local.energyExport).toBe(0)
    expect(local.waterExport).toBe(0)
  })

  it("ECO-19: dinheiro arredondado, relógio e estágio derivados do timestamp", () => {
    const state = deriveState([], 10.6, DEFAULT_POLICY, T0, T0 + 660_000)
    expect(state.money).toBe(11)
    expect(state.clock.stage).toBe("NIGHT")
    expect(state.timeStage).toBe("NIGHT")
  })

  it("ECO-20: felicidade fica em 0..100 e cai com a alíquota (mesma cidade)", () => {
    const low = deriveState([], 0, policyWith({ taxRate: 0 }), T0, T0).happiness
    const high = deriveState([], 0, policyWith({ taxRate: 50 }), T0, T0).happiness
    expect(low).toBeGreaterThan(high)
    for (const value of [low, high]) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(100)
    }
  })
})

describe("calculateCitizenOpinion (campos atualmente retornados)", () => {
  it("ECO-21: dimensões retornadas ficam em 0..100", () => {
    const services = deriveServiceIndices(DEFAULT_POLICY, 4)
    const opinion = calculateCitizenOpinion(citizen("c1", "h1"), DEFAULT_POLICY, services)
    for (const key of ["score", "government", "economy", "services", "taxes", "housing"] as const) {
      expect(opinion[key]).toBeGreaterThanOrEqual(0)
      expect(opinion[key]).toBeLessThanOrEqual(100)
    }
  })

  it("ECO-22: impostos maiores não melhoram a dimensão `taxes`", () => {
    const services = deriveServiceIndices(DEFAULT_POLICY, 4)
    const low = calculateCitizenOpinion(citizen("c1", "h1"), policyWith({ classTaxRates: { LOW: 0, MIDDLE: 0, HIGH: 0 } }), services)
    const high = calculateCitizenOpinion(citizen("c1", "h1"), policyWith({ classTaxRates: { LOW: 40, MIDDLE: 40, HIGH: 40 } }), services)
    expect(high.taxes).toBeLessThanOrEqual(low.taxes)
  })
})
