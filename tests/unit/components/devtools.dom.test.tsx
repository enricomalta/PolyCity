// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { DevToolsPanel } from "@/components/ui/DevTools"
import { recordFrame, resetPerformanceStats } from "@/lib/game/performance/performance"
import { TRACKER_REVISION } from "@/lib/game/performance/tracker"

// Matriz: Desempenho (PERF-xx). Sprint 00.2 — o painel F3 mostra "—" (sem
// amostras) em vez de 0, e mantém os congelamentos entre as atualizações.

afterEach(() => {
  cleanup()
  resetPerformanceStats()
})

const sample = (programs: number) => ({ calls: 1168, triangles: 16295, points: 0, lines: 0, geometries: 845, textures: 5, programs })

describe("PERF — painel DevTools", () => {
  it("PERF-31: sem quadros mostra '—' e o estado, não FPS 0", () => {
    vi.useFakeTimers()
    render(<DevToolsPanel onClose={() => undefined} />)
    expect(screen.getByTestId("devtools-fps").textContent).toBe("—")
    expect(screen.getByTestId("devtools-status").textContent).toContain("Aguardando o primeiro quadro")
  })

  it("PERF-32: congelamento continua listado após várias atualizações de 250 ms", () => {
    vi.useFakeTimers()
    const t0 = performance.now()
    let now = t0
    vi.spyOn(performance, "now").mockImplementation(() => now)
    resetPerformanceStats()
    render(<DevToolsPanel onClose={() => undefined} />)
    act(() => {
      recordFrame(sample(11))
      for (let i = 0; i < 30; i += 1) {
        now += 16
        recordFrame(sample(11))
      }
      now += 800
      recordFrame(sample(20))
    })
    // 8 atualizações do painel (2 s) com quadros normais entre elas.
    for (let i = 0; i < 8; i += 1) {
      act(() => {
        for (let f = 0; f < 15; f += 1) {
          now += 16
          recordFrame(sample(20))
        }
        vi.advanceTimersByTime(250)
      })
    }
    const list = screen.getByTestId("devtools-freezes")
    expect(list.querySelectorAll("li")).toHaveLength(1)
    expect(list.textContent).toContain("800.0 ms")
    expect(list.textContent).toContain("+9 shaders")
    expect(list.textContent).toContain("sem long task")
  })
})

describe("PERF — painel DevTools e visibilidade da aba", () => {
  it("PERF-54: visibilitychange real: 11 s oculto viram suspensão, não congelamento nem frame de 11 s; revisão visível", () => {
    vi.useFakeTimers()
    let now = performance.now()
    vi.spyOn(performance, "now").mockImplementation(() => now)
    let visibility: DocumentVisibilityState = "visible"
    const descriptor = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState")
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility })
    try {
      resetPerformanceStats()
      render(<DevToolsPanel onClose={() => undefined} />)
      act(() => {
        recordFrame(sample(11))
        for (let i = 0; i < 75 * 3; i += 1) {
          now += 1000 / 75
          recordFrame(sample(11))
        }
        // Troca de aba: evento real do documento, e um último rAF já oculto.
        visibility = "hidden"
        document.dispatchEvent(new Event("visibilitychange"))
        now += 3
        recordFrame(sample(11))
        now += 11_050
        visibility = "visible"
        document.dispatchEvent(new Event("visibilitychange"))
        for (let i = 0; i < 75 * 3; i += 1) {
          now += 1000 / 75
          recordFrame(sample(11))
        }
        vi.advanceTimersByTime(250)
      })
      expect(screen.queryByTestId("devtools-freezes")).toBeNull()
      expect(screen.getByTestId("devtools-suspensions").textContent).toContain("11063.3 ms")
      expect(screen.getByTestId("devtools-revision").textContent).toBe(TRACKER_REVISION)
      expect(screen.getByText(/de 4\d\d$/).textContent).toMatch(/^0 de/)
    } finally {
      if (descriptor) Object.defineProperty(document, "visibilityState", descriptor)
      else Reflect.deleteProperty(document, "visibilityState")
    }
  })
})
