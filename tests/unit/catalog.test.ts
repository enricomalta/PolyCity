import { describe, expect, it } from "vitest"
import { BUILDINGS, BUILDING_LIST, CATEGORY_ORDER, getBuilding } from "@/lib/game/buildings"
import { DEFAULT_POLICY, PUBLIC_SERVICES } from "@/lib/game/economy"
import { STARTING_MONEY, GRID_SIZE, DEFAULT_CITY_ID } from "@/lib/game/constants"
import { advanceGameTime, createGameTime } from "@/lib/game/time"

// Matriz: catálogo, constantes e política padrão (CAT-xx / POL-xx parte pura).

describe("catálogo de construções", () => {
  it("CAT-01: cada entrada tem `type` igual à chave e categoria conhecida", () => {
    for (const [key, def] of Object.entries(BUILDINGS)) {
      expect(def.type).toBe(key)
      expect(CATEGORY_ORDER).toContain(def.category)
      expect(getBuilding(def.type)).toBe(def)
    }
  })

  it("CAT-02: custos positivos e valores numéricos finitos e não negativos (exceto felicidade)", () => {
    for (const def of BUILDING_LIST) {
      expect(def.cost).toBeGreaterThan(0)
      for (const field of ["population", "jobs", "energyProduction", "energyConsumption", "waterProduction", "waterConsumption"] as const) {
        expect(Number.isFinite(def[field])).toBe(true)
        expect(def[field]).toBeGreaterThanOrEqual(0)
      }
      expect(def.size).toEqual({ w: 1, d: 1 })
    }
  })

  it("CAT-03: residências têm população > 0 e nenhuma vaga de emprego", () => {
    for (const def of BUILDING_LIST.filter((item) => item.category === "RESIDENTIAL")) {
      expect(def.population).toBeGreaterThan(0)
      expect(def.jobs).toBe(0)
    }
  })

  it("CAT-04: tipos já presentes no catálogo que futuras sprints devem reutilizar", () => {
    for (const type of ["CAR_DEALERSHIP", "BUILDING_SUPPLY_STORE", "BUS_STOP", "BUS_TERMINAL", "BUS_BRIDGE", "CEMETERY", "GARBAGE_COLLECTION"] as const) {
      expect(BUILDINGS[type]).toBeDefined()
    }
  })

  it("CAT-05: [atual] getBuilding com tipo desconhecido devolve undefined (sem validação)", () => {
    expect(getBuilding("NOPE" as never)).toBeUndefined()
  })
})

describe("constantes e política padrão", () => {
  it("POL-01: constantes globais da baseline", () => {
    expect(GRID_SIZE).toBe(32)
    expect(STARTING_MONEY).toBe(5000)
    expect(DEFAULT_CITY_ID).toBe("me")
  })

  it("POL-02: política padrão dentro das faixas (alíquotas 0–50, serviços 0–3)", () => {
    for (const rate of [DEFAULT_POLICY.taxRate, ...Object.values(DEFAULT_POLICY.classTaxRates), ...Object.values(DEFAULT_POLICY.selectiveTaxes)]) {
      expect(rate).toBeGreaterThanOrEqual(0)
      expect(rate).toBeLessThanOrEqual(50)
    }
    for (const service of PUBLIC_SERVICES) expect([0, 1, 2, 3]).toContain(DEFAULT_POLICY.services[service])
    expect(PUBLIC_SERVICES).toHaveLength(8)
  })
})

describe("lib/game/time (módulo legado)", () => {
  // `gameTime` é persistido em CityDoc mas nunca avançado pelo servidor; as
  // constantes do módulo (GAME_DAY_MINUTES = 1) não correspondem ao relógio
  // real (lib/game/clock.ts). Registrado em docs/SIMULACAO.md. Aqui só se
  // verifica o que é inequívoco: conversão de ms reais em minutos de jogo.
  it("TIM-01: advanceGameTime converte ms reais em minutos inteiros (1 min real = 1 min)", () => {
    expect(createGameTime()).toEqual({ totalMinutes: 0 })
    expect(advanceGameTime(createGameTime(), 0, 59_999).elapsedGameMinutes).toBe(0)
    expect(advanceGameTime(createGameTime(), 0, 120_000).elapsedGameMinutes).toBe(2)
    expect(advanceGameTime(createGameTime(), 1000, 0).elapsedRealMs).toBe(0)
  })
})
