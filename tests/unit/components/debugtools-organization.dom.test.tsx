// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"

const apiRequestRaw = vi.fn()
vi.mock("@/lib/api/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/client")>()
  return { ...original, apiRequestRaw: (...args: unknown[]) => apiRequestRaw(...args) }
})

import { DebugTools } from "@/components/debug/DebugTools"
import { commandPlacement } from "@/components/debug/organization"
import { COMMAND_BY_ID, MODULES, PARAMETERS } from "@/lib/debug/registry"
import { resetVisualClock } from "@/lib/debug/visualClock"
import { building, citizen, road } from "../../fixtures/cities"

// Matriz: Interface (UI-52..UI-58) — Sprint 02.1, auditoria de redundâncias do
// DebugTools. Renderiza TODAS as categorias com um cenário carregado e prova:
// nenhum comando/parâmetro repetido, nenhum seletor fora de contexto, entidade
// selecionada usada automaticamente, atalhos que só navegam e nenhum controle
// ativo para funcionalidade inexistente.

const AUTHORIZED = {
  ok: true,
  enabled: true,
  authorized: true,
  uid: "owner-uid-1",
  permissions: ["debug:read", "debug:sandbox", "debug:balance", "debug:godmode", "debug:visual", "debug:export"],
  registryVersion: "02.1.2",
  schemaVersion: 1,
  gameVersion: "0.6.0.2",
  commit: "local",
}

const buildings = [building("HOUSE", 5, 5, { occupied: true }), building("SHOP", 8, 7), road(5, 6, { maintenance: { wear: 12, status: "GOOD" } as never })]
const citizens = [
  citizen("valido", "fx_house_5_5", { name: "Válido", employed: true, workplaceBuildingId: "fx_shop_8_7", workState: "HOME" }),
  citizen("orfao", "b_demolida", { name: "Órfão", employed: true, workplaceBuildingId: "fx_shop_8_7", workState: "HOME" }),
]
const SANDBOX = {
  id: "sb_org12345",
  name: "Auditoria",
  origin: "blank",
  revision: 3,
  state: {
    money: 5000,
    population: 2,
    happiness: 60,
    energy: 10,
    water: 8,
    citizens,
    buildings,
    regions: [{ id: "r1", name: "Centro", zone: "RESIDENTIAL", citizenClass: "MIDDLE", tiles: [{ x: 5, z: 5 }] }],
    budget: { net: 12.5 },
    clock: { day: 1, hour: 9, minute: 30 },
  },
  derivedHappiness: 60,
  sim: { paused: true, speed: 1, label: "Dia 1 09:30" },
  godMode: { freeConstruction: false, unlimitedMoney: false, freezeWear: false, freezeCitizens: false },
  flowFreeze: { freezeRevenue: false, freezeExpenses: false },
  happinessOverride: null,
  balanceOverrides: {},
  history: [],
  snapshots: [{ id: "snap_initial", label: "Inicial", kind: "INITIAL", revision: 0 }],
  undoDepth: 1,
  redoDepth: 0,
  commandLogLength: 4,
  commandLogCapacity: 500,
  commandLogDropped: 0,
  integrity: { ok: true, issues: [] },
  sizeBytes: 4096,
}

function posts() {
  return apiRequestRaw.mock.calls.filter(([, o]) => (o as { method?: string } | undefined)?.method === "POST").map(([, o]) => (o as { body: { command: string; args: Record<string, unknown> } }).body)
}

beforeEach(() => {
  apiRequestRaw.mockReset()
  window.localStorage.clear()
  apiRequestRaw.mockImplementation(async (path: string, opts?: { method?: string }) => {
    if (opts?.method === "POST") return { status: 200, body: { ok: true, message: "feito", sandbox: SANDBOX } }
    if (path.startsWith("/api/debug?sandboxId=")) return { status: 200, body: { ok: true, sandbox: SANDBOX } }
    return { status: 200, body: { ...AUTHORIZED, sandboxes: [{ id: SANDBOX.id, name: SANDBOX.name, updatedAt: "", revision: 3, origin: "blank" }] } }
  })
})

afterEach(() => {
  cleanup()
  act(() => resetVisualClock())
})

async function openWithSandbox() {
  render(<DebugTools />)
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "F4" }))
  })
  fireEvent.click(await screen.findByText("Auditoria"))
  await screen.findByTestId("dbg-state-summary")
}

function openModule(id: string) {
  if (!screen.queryByTestId(`dbg-module-${id}`)) fireEvent.click(screen.getByTestId(`dbg-nav-${id}`))
  return screen.getByTestId(`dbg-module-${id}`)
}

const commandIdsIn = (el: HTMLElement) => [...el.querySelectorAll("[data-testid^='dbg-command-']")].map((n) => n.getAttribute("data-testid")!.replace("dbg-command-", ""))
const active = MODULES.filter((m) => m.status !== "LOCKED")

describe("UI — DebugTools sem redundâncias (auditoria 02.1)", () => {
  it("UI-52: em todas as categorias renderizadas, cada comando aparece uma única vez e só no módulo dono; nada interno/equivalente vira controle", async () => {
    await openWithSandbox()
    const seen = new Map<string, string[]>()
    for (const m of active) {
      const view = openModule(m.id)
      for (const id of commandIdsIn(view)) seen.set(id, [...(seen.get(id) ?? []), m.id])
    }
    for (const [id, where] of seen) {
      expect(where, id).toHaveLength(1)
      expect(where[0], id).toBe(COMMAND_BY_ID.get(id)?.moduleId)
      expect(commandPlacement(id).kind, id).toBe("form")
    }
    // Funcionalidades preservadas: todo comando com formulário continua renderizado.
    for (const c of [...COMMAND_BY_ID.values()].filter((x) => commandPlacement(x.id).kind === "form")) expect(seen.has(c.id), c.id).toBe(true)
    for (const hidden of ["game.action", "traffic.completeTrips", "time.step", "scenario.applyPreset", "history.undo", "history.redo"]) expect(seen.has(hidden), hidden).toBe(false)
    // O caso relatado: Recursos não repete os comandos de Construções.
    expect(commandIdsIn(openModule("utilities.resources"))).toEqual([])
  })

  it("UI-53: cada módulo tem no máximo o seletor da própria entidade — sem abas Cidadãos/Construções/Vias/Bairros/Chunks", async () => {
    await openWithSandbox()
    const expected: Record<string, RegExp> = { "population.core": /Cidadãos/, "buildings.core": /Construções/, "roads.maintenance": /Vias/, "regions.neighborhoods": /Bairros/ }
    for (const m of active) {
      const view = openModule(m.id)
      const inspectors = within(view).queryAllByTestId("dbg-inspector")
      if (!expected[m.id]) {
        expect(inspectors, m.id).toHaveLength(0)
        continue
      }
      expect(inspectors, m.id).toHaveLength(1)
      expect(inspectors[0].textContent, m.id).toMatch(expected[m.id])
      for (const tab of ["Cidadãos", "Construções", "Vias", "Bairros", "Chunks"]) expect(within(inspectors[0]).queryByRole("button", { name: tab }), `${m.id}: aba ${tab}`).toBeNull()
      const items = within(within(inspectors[0]).getByTestId("dbg-inspector-list")).queryAllByRole("button").map((b) => b.textContent ?? "")
      if (m.id === "population.core") expect(items.map((t) => t.split(" · ")[0])).toEqual(["Válido", "Órfão"])
      if (m.id === "roads.maintenance") expect(items.every((t) => t.includes("(5,6)"))).toBe(true)
      if (m.id === "regions.neighborhoods") expect(items).toEqual(["Centro"])
      if (m.id === "buildings.core") expect(items).toHaveLength(3)
      // Nenhum botão de comando dentro do inspetor (nada de "Demolir…", "Focar câmera…", "Despejar…").
      expect(within(inspectors[0]).queryByRole("button", { name: /…$/ })).toBeNull()
    }
  })

  it("UI-54: a entidade selecionada é usada automaticamente pelos comandos do módulo, sem digitar identificador", async () => {
    await openWithSandbox()
    // Construções → Demolir / Fechar
    let view = openModule("buildings.core")
    const demolish = within(view).getByRole<HTMLButtonElement>("button", { name: "Executar Demolir" })
    expect(demolish.disabled).toBe(true)
    expect(demolish.title).toContain("Selecione uma construção")
    expect(within(view).queryByLabelText(/^X$/, { selector: "#buildings\\.demolish-x" })).toBeNull()
    fireEvent.click(within(within(view).getByTestId("dbg-inspector-list")).getByRole("button", { name: /\(8,7\)/ }))
    fireEvent.click(within(view).getByRole("button", { name: "Executar Demolir" }))
    await waitFor(() => expect(posts().at(-1)).toMatchObject({ command: "buildings.demolish", args: { x: 8, z: 7 } }))
    const closeForm = within(view).getByTestId("dbg-command-buildings.setClosed")
    expect(closeForm.querySelector("#buildings\\.setClosed-x")).toBeNull()
    fireEvent.click(within(closeForm).getByRole("button", { name: "Fechar/abrir construção" }))
    expect(within(closeForm).getByTestId("dbg-bound-target").textContent).toContain("(8,7)")
    fireEvent.click(within(closeForm).getByRole("button", { name: /^Executar/ }))
    await waitFor(() => expect(posts().at(-1)).toMatchObject({ command: "buildings.setClosed", args: { x: 8, z: 7, closed: true } }))

    // Vias e manutenção → desgaste da via selecionada
    view = openModule("roads.maintenance")
    fireEvent.click(within(within(view).getByTestId("dbg-inspector-list")).getByRole("button", { name: /\(5,6\)/ }))
    const wear = within(view).getByTestId("dbg-command-roads.setWear")
    expect(wear.querySelector("#roads\\.setWear-buildingId")).toBeNull()
    fireEvent.click(within(wear).getByRole("button", { name: /^Executar/ }))
    await waitFor(() => expect(posts().at(-1)).toMatchObject({ command: "roads.setWear", args: { buildingId: "fx_road_5_6", wear: 12 } }))

    // População → desocupar a residência do cidadão selecionado; órfão (KD-22) é recusado na interface.
    view = openModule("population.core")
    const list = within(view).getByTestId("dbg-inspector-list")
    fireEvent.click(within(list).getByRole("button", { name: /Órfão/ }))
    const evictOrphan = within(view).getByRole<HTMLButtonElement>("button", { name: "Executar Desocupar residência" })
    expect(evictOrphan.disabled).toBe(true)
    expect(evictOrphan.title).toContain("inconsistência de integridade")
    fireEvent.click(within(list).getByRole("button", { name: /Válido/ }))
    fireEvent.click(within(view).getByRole("button", { name: "Executar Desocupar residência" }))
    await waitFor(() => expect(posts().at(-1)).toMatchObject({ command: "population.evictBuilding", args: { buildingId: "fx_house_5_5" } }))
  })

  it("UI-55: cada parâmetro aparece numa única tabela, no módulo dono; o balanceamento mostra só os seus", async () => {
    await openWithSandbox()
    const seen = new Map<string, string[]>()
    for (const m of active) {
      const view = openModule(m.id)
      for (const row of view.querySelectorAll("tbody tr")) {
        const name = row.querySelector("td")?.textContent?.replace("●", "").trim() ?? ""
        seen.set(name, [...(seen.get(name) ?? []), m.id])
      }
    }
    for (const p of PARAMETERS) expect(seen.get(p.name), p.id).toEqual([p.moduleId])
    expect([...seen.keys()]).toHaveLength(PARAMETERS.length)
  })

  it("UI-56: busca e favoritos levam ao controle original (destacado), sem cópia; equivalentes levam ao equivalente; internos não aparecem", async () => {
    window.localStorage.setItem("polycity.debugtools.favorites", JSON.stringify(["economy.adjustBalance", "time.step"]))
    await openWithSandbox()
    const search = (q: string) => fireEvent.change(screen.getByLabelText("Busca global do DebugTools"), { target: { value: q } })
    const hit = (label: string) => within(screen.getByTestId("dbg-search-results")).queryAllByRole("button").find((b) => b.textContent?.startsWith(label))

    search("Demolir")
    fireEvent.click(hit("Demolir")!)
    expect(screen.getAllByTestId("dbg-command-buildings.demolish")).toHaveLength(1)
    expect(screen.getByTestId("dbg-command-buildings.demolish").getAttribute("data-highlight")).toBe("true")

    search("Avançar ticks")
    fireEvent.click(hit("Avançar ticks")!)
    expect(screen.queryByTestId("dbg-command-time.step")).toBeNull()
    expect(screen.getByTestId("dbg-command-time.advance").getAttribute("data-highlight")).toBe("true")

    search("Êxodo")
    fireEvent.click(hit("Êxodo")!)
    expect(screen.getByTestId("dbg-command-population.evictHouseholds").getAttribute("data-highlight")).toBe("true")

    search("Ação normal do jogo")
    expect(hit("Ação normal")).toBeUndefined()

    search("")
    fireEvent.click(screen.getByTitle("Favoritos"))
    const favorites = screen.getByTestId("dbg-favorites")
    expect(within(favorites).queryAllByRole("button", { name: /^Executar/ })).toHaveLength(0)
    expect(within(favorites).queryAllByTestId(/^dbg-command-/)).toHaveLength(0)
    fireEvent.click(within(screen.getByTestId("dbg-favorite-time.step")).getByTitle(/^Abrir Avançar ticks em /))
    expect(screen.getByTestId("dbg-command-time.advance").getAttribute("data-highlight")).toBe("true")
    fireEvent.click(screen.getByTitle("Favoritos"))
    fireEvent.click(within(screen.getByTestId("dbg-favorite-economy.adjustBalance")).getByTitle(/^Abrir Ajustar saldo em /))
    expect(screen.getAllByTestId("dbg-command-economy.adjustBalance")).toHaveLength(1)
    expect(screen.getByTestId("dbg-command-economy.adjustBalance").getAttribute("data-highlight")).toBe("true")
  })

  it("UI-57: ações e indicadores com local único — desfazer/refazer, exportar, histórico/console, presets, eventos, relógio visual e resumo", async () => {
    await openWithSandbox()
    const panel = screen.getByTestId("debugtools-panel")
    // Desfazer/refazer só no rodapé.
    expect(within(panel).getAllByRole("button", { name: /^Desfazer/ })).toHaveLength(1)
    expect(within(panel).getAllByRole("button", { name: /^Refazer/ })).toHaveLength(1)
    expect(within(openModule("debug.snapshots")).queryByRole("button", { name: /Desfazer|Refazer/ })).toBeNull()
    // Exportar cenário B: um único botão (no módulo), nenhum no rodapé.
    const scenarios = openModule("debug.scenarios")
    expect(within(panel).getAllByRole("button", { name: /Exportar cenário/ })).toHaveLength(1)
    // Histórico e console: uma aba cada.
    expect(within(panel).getAllByRole("button", { name: /Histórico do cenário/ })).toHaveLength(1)
    expect(within(panel).getAllByRole("button", { name: /^Console/ })).toHaveLength(1)
    // Ocupação do registro de replay: um único indicador.
    expect(within(panel).getAllByText(/Registro de replay: 4\/500/)).toHaveLength(1)
    // Presets: a lista é o controle (sem formulário "Aplicar preset" repetindo as opções).
    expect(within(scenarios).queryByTestId("dbg-command-scenario.applyPreset")).toBeNull()
    fireEvent.click(within(scenarios).getByRole("button", { name: "Aplicar preset Insolvência" }))
    await waitFor(() => expect(posts().at(-1)).toMatchObject({ command: "scenario.applyPreset", args: { presetId: "insolvency" } }))
    // Eventos: só o que não tem equivalente; equivalentes apontam para o domínio.
    const events = openModule("debug.events")
    const select = within(events).getByLabelText<HTMLSelectElement>("Evento")
    expect([...select.options].map((o) => o.value)).toEqual(["roadDamage"])
    expect(within(within(events).getByTestId("dbg-events-equivalents")).getAllByRole("button").map((b) => b.textContent)).toEqual(["Ajustar saldo", "População sintética", "Remover famílias"])
    // Relógio visual: sem botão extra; o formulário já usa o horário do cenário.
    const daynight = openModule("visual.daynight")
    expect(within(daynight).queryByRole("button", { name: /Aplicar ao céu/ })).toBeNull()
    expect((within(daynight).getByLabelText<HTMLInputElement>("Hora")).value).toBe("9")
    // Horário simulado: só no resumo (nenhum comando de tempo o repete).
    openModule("simulation.time")
    expect(within(panel).getAllByText("Dia 1 09:30")).toHaveLength(1)
    fireEvent.click(within(screen.getByTestId("dbg-state-summary")).getAllByRole("button")[0])
    const details = screen.getByTestId("dbg-state-details")
    expect(within(details).queryByText("Simulado")).toBeNull()
    expect(within(details).queryByText("Caixa")).toBeNull()
    expect(within(details).getByText("Energia")).toBeTruthy()
    expect(within(openModule("utilities.resources")).getByTestId("dbg-resources-pointers").textContent).toContain("resumo do cenário")
  })

  it("UI-58: nenhuma funcionalidade inexistente tem controle ativo", async () => {
    await openWithSandbox()
    for (const m of MODULES.filter((x) => x.status === "LOCKED")) {
      const view = openModule(m.id)
      expect(within(view).queryAllByRole("button", { name: /Executar|Aplicar/ }), m.id).toHaveLength(0)
      expect(view.querySelectorAll("input, select, textarea"), m.id).toHaveLength(0)
    }
    // Chunks (Sprint 17.1): sem seletor ativo em nenhum módulo disponível.
    for (const m of active) expect(within(openModule(m.id)).queryByText(/^Chunks$/), m.id).toBeNull()
    // Eventos bloqueados: só listados, nunca disparáveis.
    const events = openModule("debug.events")
    const select = within(events).getByLabelText<HTMLSelectElement>("Evento")
    for (const id of ["crimeWave", "epidemic", "coup"]) expect([...select.options].some((o) => o.value === id)).toBe(false)
  })
})
