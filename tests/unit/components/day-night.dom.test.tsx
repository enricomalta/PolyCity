// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, renderHook } from "@testing-library/react"
import { useDayNightVisual } from "@/hooks/useDayNightVisual"
import { BuildingMesh } from "@/components/game/Building"
import { REAL_SECOND, T0 } from "../../support/clock"

// Matriz: UI e navegador (UI-xx). Sprint 02 — aparência dos prédios derivada
// do mesmo relógio do céu, verificada a 1 Hz e sem re-render por segundo.

const at = (hh: number, mm = 0, day = 1) => T0 + ((day - 1) * 1440 + hh * 60 + mm - 420) * REAL_SECOND

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("UI — useDayNightVisual (Sprint 02)", () => {
  it("UI-41: anoitece sem resposta do servidor e re-renderiza só nos degraus (17:59 → 20:00)", () => {
    vi.setSystemTime(at(17, 59))
    let renders = 0
    const { result } = renderHook(() => {
      renders += 1
      return useDayNightVisual(T0)
    })
    expect(result.current).toEqual({ stage: "DAY", isNight: false, nightIntensity: 0 })
    const initialRenders = renders
    act(() => {
      vi.advanceTimersByTime(REAL_SECOND) // 18:00
    })
    expect(result.current.isNight).toBe(true)
    expect(result.current.nightIntensity).toBe(0)
    act(() => {
      vi.advanceTimersByTime(60 * REAL_SECOND) // 19:00
    })
    expect(result.current.nightIntensity).toBe(0.5)
    act(() => {
      vi.advanceTimersByTime(60 * REAL_SECOND) // 20:00
    })
    expect(result.current.nightIntensity).toBe(1)
    // 121 verificações (1 por segundo), mas só 1 troca de estágio + 4 degraus.
    expect(renders - initialRenders).toBeLessThanOrEqual(6)
  })

  it("UI-42: após F5 (montagem nova) o estado é igual ao da cena que ficou aberta", () => {
    vi.setSystemTime(at(17, 0))
    const open = renderHook(() => useDayNightVisual(T0))
    act(() => {
      vi.advanceTimersByTime(150 * REAL_SECOND) // 19:30
    })
    const reloaded = renderHook(() => useDayNightVisual(T0))
    expect(reloaded.result.current).toEqual(open.result.current)
    expect(reloaded.result.current.nightIntensity).toBe(0.75)
  })

  it("UI-43: sem cidade (clockStartedAt ausente ou inválido) fica no dia, como na baseline", () => {
    vi.setSystemTime(at(23))
    expect(renderHook(() => useDayNightVisual(null)).result.current).toEqual({ stage: "DAY", isNight: false, nightIntensity: 0 })
    expect(renderHook(() => useDayNightVisual("inválido")).result.current.isNight).toBe(false)
    expect(renderHook(() => useDayNightVisual(new Date(T0).toISOString())).result.current.nightIntensity).toBe(1)
  })
})

describe("UI — janelas no entardecer (Sprint 02)", () => {
  it("UI-44: brilho das janelas segue o degrau de intensidade; noite plena igual à baseline (0,9)", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    const emissive = (nightIntensity: number) => {
      const { container, unmount } = render(<BuildingMesh type="HOUSE" x={1} z={1} isNight nightIntensity={nightIntensity} occupied />)
      const lit = [...container.querySelectorAll("meshstandardmaterial")].filter((el) => el.getAttribute("emissive") === "#ffc46b")
      const value = lit.length > 0 ? Number(lit[0].getAttribute("emissiveintensity")) : 0
      unmount()
      return value
    }
    expect(emissive(1)).toBeCloseTo(0.9)
    expect(emissive(0.5)).toBeCloseTo(0.45)
    expect(emissive(0)).toBe(0)
  })
})
