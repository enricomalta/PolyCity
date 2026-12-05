// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render } from "@testing-library/react"
import { BuildingMesh } from "@/components/game/Building"

// Matriz: Desempenho (PERF-xx). Sprint 00.2 / P1 — o prédio não monta mais
// PointLight própria (mudava a contagem de luzes e recompilava os shaders);
// a casa ocupada à noite acende as janelas (emissivo quente).
// Os elementos three.js viram tags desconhecidas no DOM simulado; os avisos
// do React sobre isso são silenciados neste arquivo.

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})
afterEach(() => cleanup())

const windows = (container: HTMLElement) =>
  [...container.querySelectorAll("meshstandardmaterial")].filter((el) => ["#7fd0ff", "#ffc46b"].includes(el.getAttribute("emissive") ?? ""))

describe("PERF — prédio sem luz própria (P1)", () => {
  it("PERF-20: casa ocupada à noite não cria PointLight e acende as janelas", () => {
    const { container } = render(<BuildingMesh type="HOUSE" x={4} z={4} isNight nightIntensity={1} occupied />)
    expect(container.querySelectorAll("pointlight")).toHaveLength(0)
    const lit = windows(container)
    expect(lit.length).toBeGreaterThan(0)
    expect(lit.every((el) => el.getAttribute("emissive") === "#ffc46b")).toBe(true)
    expect(Number(lit[0].getAttribute("emissiveintensity"))).toBeCloseTo(0.9)
  })

  it("PERF-21: de dia, ou vaga, ou não residencial: janelas como na baseline", () => {
    for (const props of [
      { type: "HOUSE" as const, isNight: false, nightIntensity: 0, occupied: true },
      { type: "HOUSE" as const, isNight: true, nightIntensity: 1, occupied: false },
      { type: "SMALL_APARTMENT" as const, isNight: false, nightIntensity: 0, occupied: true },
    ]) {
      const { container, unmount } = render(<BuildingMesh x={1} z={1} {...props} />)
      expect(container.querySelectorAll("pointlight")).toHaveLength(0)
      const lit = windows(container)
      expect(lit.length).toBeGreaterThan(0)
      expect(lit.every((el) => el.getAttribute("emissive") === "#7fd0ff")).toBe(true)
      unmount()
    }
    const { container } = render(<BuildingMesh type="SMALL_APARTMENT" x={1} z={1} isNight nightIntensity={1} occupied />)
    expect(windows(container).every((el) => el.getAttribute("emissive") === "#ffc46b")).toBe(true)
  })
})
