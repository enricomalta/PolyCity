// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useEffect, useState } from "react"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"

// ---------------------------------------------------------------------------
// Matriz: Integração do CENÁRIO ATIVO com o jogo (ASC-xx) — Sprint 02.1.
//
// Ponta a ponta dentro do processo: a ÁRVORE REAL do jogo (GameProvider,
// GameHUD, DebugTools/F4, indicador, Gabinete) em DOM simulado, com o
// transporte HTTP (lib/api/client) ligado aos ROUTE HANDLERS REAIS
// (/api/debug, /api/cities/*) + lib/game/server.ts + lib/debug/server/* sobre
// o Firestore em memória. Nenhuma resposta de API é simulada: cada valor que o
// HUD/cena mostra vem do motor real. Só o Canvas WebGL fica de fora; no lugar
// dele, a sonda abaixo calcula EXATAMENTE o que a cena consome (mesmas
// funções: getDayNightState(start, visualClockNow(start, frameNow)),
// useDayNightVisual, roadStatus de lib/game/roadRender e o `build` chamado
// pelo clique do Canvas).
// ---------------------------------------------------------------------------

import { GET as debugGet, POST as debugPost } from "@/app/api/debug/route"
import { GET as cityGet, POST as cityPost } from "@/app/api/cities/[cityId]/route"
import { POST as actionPost } from "@/app/api/cities/[cityId]/actions/route"

interface NetEntry {
  method: string
  path: string
}

const net = {
  auth: "",
  log: [] as NetEntry[],
  /** Segura a PRÓXIMA leitura GET /api/debug?sandboxId até `release()`. */
  hold: null as null | { promise: Promise<void>; release: () => void; started: boolean },
}

function holdNextScenarioRead() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  net.hold = { promise, release, started: false }
  return net.hold
}

async function routeRequest(path: string, options: { method?: string; body?: unknown } = {}) {
  const method = options.method ?? "GET"
  net.log.push({ method, path })
  const url = new URL(path, "http://polycity.test")
  if (method === "GET" && url.pathname === "/api/debug" && url.searchParams.has("sandboxId") && net.hold && !net.hold.started) {
    const gate = net.hold
    gate.started = true
    // A leitura acontece AGORA (estado deste instante) e a resposta só chega
    // depois: exatamente uma requisição pendente/atrasada.
    const early = await doRoute(url, method, options)
    await gate.promise
    return early
  }
  return doRoute(url, method, options)
}

async function doRoute(url: URL, method: string, options: { body?: unknown }) {
  const init: RequestInit = { method, headers: { authorization: net.auth, "content-type": "application/json" } }
  if (options.body !== undefined) init.body = JSON.stringify(options.body)
  const request = new Request(url.toString(), init)
  let response: Response
  if (url.pathname === "/api/debug") response = method === "GET" ? await debugGet(request) : await debugPost(request)
  else if (/^\/api\/cities\/[^/]+\/actions$/.test(url.pathname)) response = await actionPost(request)
  else if (/^\/api\/cities\/[^/]+$/.test(url.pathname)) response = method === "GET" ? await cityGet(request) : await cityPost(request)
  else throw new Error(`rota não mapeada no teste: ${url.pathname}`)
  const text = await response.text()
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null }
}

vi.mock("@/lib/api/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/client")>()
  return {
    ...original,
    apiRequestRaw: (path: string, options?: { method?: string; body?: unknown }) => routeRequest(path, options),
    apiRequest: async (path: string, options?: { method?: string; body?: unknown }) => {
      const res = await routeRequest(path, options)
      if (res.status >= 400) throw new original.ApiError("SERVER", res.status, String((res.body as { message?: string } | null)?.message ?? res.status))
      return res.body
    },
  }
})

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "owner-asc-1", isAnonymous: false, displayName: "Prefeita", email: null, photoURL: null, isRenamed: true },
    logout: vi.fn(),
    renameProfile: vi.fn(),
    linkGoogleAccount: vi.fn(),
  }),
}))

import { GameProvider, useGame } from "@/hooks/useGame"
import { useDayNightVisual } from "@/hooks/useDayNightVisual"
import { GameHUD } from "@/components/hud/GameHUD"
import { ActiveScenarioIndicator } from "@/components/hud/ActiveScenarioIndicator"
import { DebugTools } from "@/components/debug/DebugTools"
import { MayorPanel } from "@/components/mayor/MayorPanel"
import { deactivateScenario, getActiveScenario } from "@/lib/debug/activeScenario"
import { resetVisualClock, subscribeVisualClock, visualClockNow } from "@/lib/debug/visualClock"
import { resetRateLimits } from "@/lib/debug/server/rateLimit"
import { getDayNightState, normalizeClockStart } from "@/lib/game/dayNight"
import { roadStatus } from "@/lib/game/roadRender"
import { postDebug } from "../support/api"
import { fakeDb } from "../support/firebaseAdminFake"
import { T0 } from "../support/clock"
import { seedCity } from "../support/seed"
import { citizen, familyTownBuildings } from "../fixtures/cities"
import type { CityState } from "@/types/city"

const OWNER = "owner-asc-1"
const ROAD_ID = "fx_road_3_10"

// ---------------------------------------------------------------------------
// Sonda da CENA: o que o Canvas desenharia, calculado pelas mesmas funções.
// ---------------------------------------------------------------------------
function SceneProbe() {
  const g = useGame()
  // O Canvas reavalia o céu a cada quadro (useFrame); a sonda, a cada 1 s.
  const [frameNow, setFrameNow] = useState(() => Date.now())
  useEffect(() => {
    const frame = () => setFrameNow(Date.now())
    const id = window.setInterval(frame, 1000)
    const unsubscribe = subscribeVisualClock(frame)
    return () => {
      window.clearInterval(id)
      unsubscribe()
    }
  }, [])
  const start = normalizeClockStart(g.city?.clockStartedAt)
  const visual = useDayNightVisual(g.city?.clockStartedAt ?? null)
  const sky = start === null ? null : getDayNightState(start, visualClockNow(start, frameNow))
  const road = g.state?.buildings.find((b) => b.id === ROAD_ID)
  const [trips, setTrips] = useState("")
  const sourceKey = g.source.kind === "scenario" ? g.source.id : "official"
  const sendTrips = (key: string) => {
    void g.completeTrips([{ key: "occupy:fx_house_5_11", purpose: "OCCUPY", x: 5, z: 11 }], key).then((d) => setTrips(d.delivered.join(",") || "none"))
  }
  return (
    <div
      data-testid="scene-probe"
      data-trips={trips}
      data-population={String(g.state?.population ?? "")}
      data-source={g.source.kind}
      data-city={g.city?.name ?? ""}
      data-money={String(g.state?.money ?? "")}
      data-buildings={String(g.state?.buildings.length ?? 0)}
      data-road-status={road ? roadStatus(road) : "none"}
      data-road-closed={road?.closed ? "true" : "false"}
      data-sky-minute={sky ? String(Math.floor(sky.minuteOfDay)) : ""}
      data-sky-stage={sky?.stage ?? ""}
      data-visual-stage={visual.stage}
      data-tax={String(g.state?.policy.classTaxRates.LOW ?? "")}
    >
      <button type="button" onClick={() => g.selectBuildingType("SHOP")}>sonda: escolher loja</button>
      <button type="button" onClick={() => void g.build(7, 11, g.selectedBuilding ?? "SHOP", g.buildRotation)}>sonda: clique no canvas (7,11)</button>
      <button type="button" onClick={() => void g.occupyHouse(5, 11)}>sonda: carro chegou (OCCUPY)</button>
      <button type="button" onClick={() => void g.arriveWork("c1")}>sonda: chegou ao trabalho</button>
      <button type="button" onClick={() => void g.arriveHome("c1")}>sonda: chegou em casa</button>
      <button type="button" onClick={() => sendTrips(sourceKey)}>sonda: lote de chegadas (TrafficSystem)</button>
      <button type="button" onClick={() => sendTrips("outra-fonte")}>sonda: lote de outra fonte</button>
    </div>
  )
}

function GameTree() {
  return (
    <GameProvider>
      <GameHUD />
      <SceneProbe />
      <DebugTools />
      <ActiveScenarioIndicator />
    </GameProvider>
  )
}

function probe() {
  return screen.getByTestId("scene-probe").dataset
}

/** Valor exibido pelo ResourceBar do HUD para um rótulo ("Dinheiro"…). */
function hud(label: string) {
  const el = screen.getAllByText(label).find((node) => node.className.includes("uppercase"))
  return el?.previousElementSibling?.textContent ?? null
}

/** Relógio do HUD ("Dia N" + "HH:MM"). */
function hudClock() {
  const dayEl = screen.getAllByText(/^Dia \d+$/).find((node) => node.tagName === "P")!
  return `${dayEl.textContent} ${dayEl.nextElementSibling?.textContent ?? ""}`
}

function formatMoney(n: number) {
  const abs = Math.abs(n)
  const value = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: Number.isInteger(abs) ? 0 : 2, maximumFractionDigits: 2 }).format(abs)
  return `${n < 0 ? "-" : ""}$${value}`
}

function view() {
  const active = getActiveScenario()
  if (!active) throw new Error("nenhum cenário ativo")
  return active.view
}

function officialState(): CityState {
  return fakeDb.read<CityState>(`cities/${OWNER}`)!
}

function officialWrites() {
  return fakeDb.writesTo(`cities/${OWNER}`).length
}

function cityRequests() {
  return net.log.filter((e) => e.path.startsWith("/api/cities/"))
}

async function settle(rounds = 30) {
  for (let i = 0; i < rounds; i++) {
    await act(async () => {
      await new Promise<void>((resolve) => {
        setImmediate(resolve)
      })
    })
  }
}

async function tick(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms)
  })
  await settle()
}

function pressF4() {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "F4" }))
  })
}

/** Executa um comando pelo FORMULÁRIO REAL do F4. */
async function runCommand(moduleId: string, commandId: string, fields: Record<string, string> = {}) {
  if (!screen.queryByTestId(`dbg-module-${moduleId}`)) fireEvent.click(screen.getByTestId(`dbg-nav-${moduleId}`))
  const form = screen.getByTestId(`dbg-command-${commandId}`)
  const toggle = within(form).queryAllByRole("button").find((b) => b.getAttribute("aria-expanded") === "false")
  if (toggle && Object.keys(fields).length) fireEvent.click(toggle)
  for (const [label, value] of Object.entries(fields)) {
    const inputs = within(form).getAllByLabelText(new RegExp(`^${label}`)).filter((el) => !el.getAttribute("aria-label")?.includes("deslizante"))
    expect(inputs).toHaveLength(1)
    fireEvent.change(inputs[0], { target: { value } })
  }
  fireEvent.click(within(form).getByRole("button", { name: /Executar/ }))
  await settle()
}

/** Seleciona a entidade no inspetor do próprio módulo (os comandos ligados a ela a usam sem digitar id). */
function selectEntity(moduleId: string, label: RegExp) {
  if (!screen.queryByTestId(`dbg-module-${moduleId}`)) fireEvent.click(screen.getByTestId(`dbg-nav-${moduleId}`))
  const list = within(screen.getByTestId(`dbg-module-${moduleId}`)).getByTestId("dbg-inspector-list")
  const item = within(list).getByRole("button", { name: label })
  if (item.getAttribute("aria-pressed") !== "true") fireEvent.click(item)
}

/** Via oficial da fixture, selecionada no inspetor de Vias e manutenção. */
async function setRoadWear(wear: string) {
  selectEntity("roads.maintenance", /\(3,10\)/)
  await runCommand("roads.maintenance", "roads.setWear", { Desgaste: wear })
}

async function boot(options: { buildings?: ReturnType<typeof familyTownBuildings>; citizens?: ReturnType<typeof citizen>[] } = {}) {
  vi.stubEnv("DEBUGTOOLS_ENABLED", "true")
  vi.stubEnv("DEBUGTOOLS_ALLOWED_UIDS", OWNER)
  resetRateLimits()
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] })
  vi.setSystemTime(T0 + 60_000) // cidade oficial às 08:00 do dia 1
  const seeded = seedCity(OWNER, { buildings: options.buildings ?? familyTownBuildings(), citizens: options.citizens ?? [], money: 5000 })
  net.auth = seeded.authorization
  render(<GameTree />)
  await settle()
  expect(probe().source).toBe("official")
}

async function createClone(name = "Teste de integração") {
  pressF4()
  await settle()
  fireEvent.change(screen.getByLabelText("Nome do novo cenário"), { target: { value: name } })
  fireEvent.change(screen.getByLabelText("Origem do cenário"), { target: { value: "cloneOwnCity" } })
  fireEvent.click(screen.getByRole("button", { name: "Criar cenário" }))
  await settle()
}

beforeEach(() => {
  net.log = []
  net.hold = null
  window.sessionStorage.clear()
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  act(() => {
    deactivateScenario()
    resetVisualClock()
  })
})

describe("ASC — cenário ativo integrado ao jogo (UI real → rotas reais → motor real)", () => {
  it("ASC-01 (1, 2): criar/selecionar carrega o cenário no jogo; ajuste de caixa aparece no HUD", async () => {
    await boot()
    const officialMoney = Number(probe().money)
    const officialName = probe().city
    await createClone("Cenário HUD")
    expect(probe().source).toBe("scenario")
    expect(probe().city).toBe("Cenário HUD")
    expect(screen.getAllByText("Cenário HUD").length).toBeGreaterThan(0) // TopBar + indicador + F4
    expect(screen.getByTestId("active-scenario-indicator").dataset.scenarioId).toBe(view().id)
    // HUD = cenário (não a cidade oficial)
    expect(hud("Dinheiro")).toBe(formatMoney(view().state.money))
    expect(probe().city).not.toBe(officialName)

    const before = view().state.money
    await runCommand("economy.treasury", "economy.adjustBalance", { Valor: "1000" })
    expect(view().state.money).toBeCloseTo(before + 1000, 2)
    expect(hud("Dinheiro")).toBe(formatMoney(view().state.money))
    expect(Number(probe().money)).toBeCloseTo(before + 1000, 2)
    // Cidade oficial intacta.
    expect(officialState().money).toBe(officialMoney)
  })

  it("ASC-02 (3, 4, 5): pausado para o relógio do HUD e o céu; retomar continua; velocidade acelera", async () => {
    await boot()
    await createClone()
    expect(view().sim.paused).toBe(true)
    const clockPaused = hudClock()
    const skyPaused = probe().skyMinute
    const indicatorClock = () => screen.getByTestId("active-scenario-clock").textContent
    expect(indicatorClock()).toBe(clockPaused) // HUD e indicador mostram o mesmo instante
    await tick(60_000) // 1 min real = 60 min de jogo na cidade oficial
    expect(hudClock()).toBe(clockPaused)
    expect(indicatorClock()).toBe(clockPaused)
    expect(probe().skyMinute).toBe(skyPaused)
    expect(screen.getByTestId("active-scenario-indicator").dataset.paused).toBe("true")

    await runCommand("simulation.time", "time.resume")
    expect(view().sim.paused).toBe(false)
    const m0 = Number(probe().skyMinute)
    await tick(10_000) // 10 s reais = 10 min de jogo a 1×
    expect(Number(probe().skyMinute) - m0).toBe(10)
    expect(hudClock()).not.toBe(clockPaused)

    await runCommand("simulation.time", "time.setSpeed", { Velocidade: "10" })
    expect(view().sim.speed).toBe(10)
    const m1 = Number(probe().skyMinute)
    await tick(6_000) // 6 s reais × 10 = 60 min de jogo
    expect(Number(probe().skyMinute) - m1).toBe(60)
    expect(indicatorClock()).toBe(hudClock())
    expect(screen.getByTestId("active-scenario-speed").textContent).toContain("10×")

    await runCommand("simulation.time", "time.pause")
    const frozen = probe().skyMinute
    await tick(30_000)
    expect(probe().skyMinute).toBe(frozen)
  })

  it("ASC-03 (6): preset Entardecer leva céu, luz dos prédios e relógio do HUD às 18:00 do cenário", async () => {
    await boot()
    await createClone()
    expect(probe().visualStage).toBe("DAY")
    // Presets: a lista do módulo é o único controle (auditoria de redundâncias 02.1).
    if (!screen.queryByTestId("dbg-module-debug.scenarios")) fireEvent.click(screen.getByTestId("dbg-nav-debug.scenarios"))
    fireEvent.click(screen.getByRole("button", { name: "Aplicar preset Entardecer (18:00)" }))
    await settle()
    expect(view().state.clock.hour).toBe(18)
    expect(Number(probe().skyMinute)).toBe(18 * 60)
    expect(hudClock()).toMatch(/18:00$/)
    expect(probe().skyStage).toBe(view().state.timeStage)
    await tick(1_000)
    expect(probe().visualStage).toBe(getDayNightState(view().city.clockStartedAt, view().sim.virtualNow).stage)
  })

  it("ASC-04 (7, 8, 10): desgaste 100 interdita a via na cena; 0 restaura; snapshot devolve o estado renderizado", async () => {
    await boot()
    await createClone()
    expect(probe().roadStatus).toBe("REGULAR")
    if (!screen.queryByTestId("dbg-module-debug.snapshots")) fireEvent.click(screen.getByTestId("dbg-nav-debug.snapshots"))
    fireEvent.change(screen.getByLabelText("Rótulo do snapshot"), { target: { value: "antes do desgaste" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    await settle()

    await setRoadWear("100")
    expect(probe().roadStatus).toBe("CLOSED")
    expect(probe().roadClosed).toBe("true")
    expect(view().state.buildings.find((b) => b.id === ROAD_ID)?.maintenance?.wear).toBe(100)

    await setRoadWear("0")
    expect(probe().roadStatus).toBe("REGULAR")
    expect(probe().roadClosed).toBe("false")

    await setRoadWear("100")
    expect(probe().roadStatus).toBe("CLOSED")
    if (!screen.queryByTestId("dbg-module-debug.snapshots")) fireEvent.click(screen.getByTestId("dbg-nav-debug.snapshots"))
    fireEvent.click(screen.getByRole("button", { name: /Restaurar antes do desgaste/ }))
    await settle()
    expect(probe().roadStatus).toBe("REGULAR")
    expect(view().sim.paused).toBe(true)
    // A via oficial nunca foi tocada.
    expect(officialState().buildings.find((b) => b.id === ROAD_ID)?.maintenance?.wear ?? 0).toBeLessThan(85)
  })

  it("ASC-05 (9): construir pelo menu normal vai para o cenário (game.action), nunca para a cidade oficial", async () => {
    await boot()
    await createClone()
    const before = Number(probe().buildings)
    const writes = officialWrites()
    const requests = cityRequests().length
    fireEvent.click(screen.getByText("sonda: escolher loja"))
    fireEvent.click(screen.getByText("sonda: clique no canvas (7,11)"))
    await settle()
    expect(Number(probe().buildings)).toBe(before + 1)
    expect(view().state.buildings.some((b) => b.type === "SHOP" && b.x === 7 && b.z === 11)).toBe(true)
    expect(view().history[0]).toMatchObject({ command: "game.action", result: "OK" })
    expect(hud("Dinheiro")).toBe(formatMoney(view().state.money))
    expect(cityRequests().length).toBe(requests)
    expect(officialWrites()).toBe(writes)
    expect(officialState().buildings.some((b) => b.x === 7 && b.z === 11)).toBe(false)
  })

  it("ASC-06 (Gabinete): salvar impostos com cenário ativo altera só o cenário", async () => {
    await boot()
    await createClone()
    cleanup() // troca para a página do Gabinete na mesma aba (MayorShell)
    render(
      <GameProvider>
        <MayorPanel />
        <ActiveScenarioIndicator />
        <SceneProbe />
      </GameProvider>,
    )
    await settle()
    expect(probe().source).toBe("scenario")
    const officialTax = officialState().policy.classTaxRates.LOW
    const writes = officialWrites()
    fireEvent.change(screen.getByLabelText("Alíquota de imposto"), { target: { value: "20" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar políticas" }))
    await settle()
    expect(view().state.policy.classTaxRates.LOW).toBe(20)
    expect(probe().tax).toBe("20")
    expect(officialState().policy.classTaxRates.LOW).toBe(officialTax)
    expect(officialWrites()).toBe(writes)
  })

  it("ASC-07 (11, 12): sair do cenário volta à cidade oficial intacta; nada experimental foi gravado nela", async () => {
    await boot()
    const officialBefore = officialState()
    await createClone("Para sair")
    const writesDuring = officialWrites()
    await runCommand("economy.treasury", "economy.adjustBalance", { Valor: "777" })
    await setRoadWear("100")
    fireEvent.click(screen.getByText("sonda: escolher loja"))
    fireEvent.click(screen.getByText("sonda: clique no canvas (7,11)"))
    await settle()
    await tick(16_000) // sincronizações periódicas do cenário
    expect(officialWrites()).toBe(writesDuring)
    expect(cityRequests().filter((e) => e.method === "POST")).toEqual([])

    // Fechar o F4 NÃO descarrega o cenário.
    pressF4()
    await settle()
    expect(screen.queryByTestId("debugtools-panel")).toBeNull()
    expect(probe().source).toBe("scenario")
    expect(screen.getByTestId("active-scenario-indicator")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Sair do cenário experimental" }))
    await settle()
    expect(probe().source).toBe("official")
    expect(screen.queryByTestId("active-scenario-indicator")).toBeNull()
    expect(window.sessionStorage.getItem("polycity.activeScenario")).toBeNull()
    expect(probe().city).toBe((officialBefore as unknown as { name: string }).name)
    expect(probe().roadStatus).not.toBe("CLOSED")
    const official = officialState()
    expect(official.buildings.some((b) => b.x === 7 && b.z === 11)).toBe(false)
    expect(official.buildings.length).toBe(officialBefore.buildings.length)
    // HUD = estado oficial relido do servidor (sem o +777 do cenário).
    expect(Number(probe().money)).toBeCloseTo(officialState().money, 2)
    expect(hud("Dinheiro")).toBe(formatMoney(officialState().money))
    expect(Math.abs(officialState().money - (officialBefore.money + 777))).toBeGreaterThan(1)
    // O relógio volta a ser o real (oficial): 1 s real = 1 min de jogo.
    const m = Number(probe().skyMinute)
    await tick(5_000)
    expect(Number(probe().skyMinute) - m).toBe(5)
  })

  it("ASC-08 (13): requisição pendente antiga é descartada; resposta após sair não reativa o cenário", async () => {
    await boot()
    await createClone()
    await runCommand("simulation.time", "time.resume")
    const gate = holdNextScenarioRead()
    await tick(5_000) // dispara a sincronização periódica (fica pendente)
    expect(gate.started).toBe(true)
    await runCommand("economy.treasury", "economy.adjustBalance", { Valor: "500" })
    const revAfterCommand = view().revision
    const moneyAfterCommand = view().state.money
    gate.release()
    await settle()
    expect(view().revision).toBe(revAfterCommand) // a leitura antiga (revisão menor) foi descartada
    expect(view().state.money).toBeCloseTo(moneyAfterCommand, 2)
    expect(hud("Dinheiro")).toBe(formatMoney(view().state.money))

    const gate2 = holdNextScenarioRead()
    await tick(5_000)
    expect(gate2.started).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Sair do cenário experimental" }))
    await settle()
    gate2.release()
    await settle()
    expect(getActiveScenario()).toBeNull()
    expect(probe().source).toBe("official")
  })

  it("ASC-09 (13): outra aba altera o cenário → esta aba sincroniza; comando com revisão velha é recusado (409) sem aplicar duas vezes", async () => {
    await boot()
    await createClone()
    const id = view().id
    const rev = view().revision
    const money = view().state.money
    // "Outra aba": mesmo usuário, mesma rota real.
    const other = await postDebug(net.auth, { command: "economy.adjustBalance", sandboxId: id, args: { mode: "add", amount: 300 } })
    expect(other.status).toBe(200)
    // Esta aba ainda mostra a revisão antiga; um comando agora usa expectedRevision velha.
    expect(view().revision).toBe(rev)
    await runCommand("economy.treasury", "economy.adjustBalance", { Valor: "1000" })
    // 409 → recarrega; o ajuste de 1000 NÃO foi aplicado; o de 300 aparece.
    expect(view().revision).toBe(rev + 1)
    expect(view().state.money).toBeCloseTo(money + 300, 2)
    expect(hud("Dinheiro")).toBe(formatMoney(view().state.money))
    // Sincronização periódica também pega mudanças de outra aba (pausado: 15 s).
    await postDebug(net.auth, { command: "economy.adjustBalance", sandboxId: id, args: { mode: "add", amount: 50 } })
    await tick(15_000)
    expect(view().revision).toBe(rev + 2)
    expect(hud("Dinheiro")).toBe(formatMoney(money + 350))
    // Escopo por aba: o id fica em sessionStorage (outra aba começa na oficial).
    expect(window.sessionStorage.getItem("polycity.activeScenario")).toBe(id)
  })

  it("ASC-10 (13): ações automáticas e SYNC_TIME_STAGE não saem com cenário ativo; voltam a funcionar na oficial", async () => {
    await boot()
    await createClone()
    const before = cityRequests().length
    const writes = officialWrites()
    fireEvent.click(screen.getByText("sonda: carro chegou (OCCUPY)"))
    fireEvent.click(screen.getByText("sonda: chegou ao trabalho"))
    fireEvent.click(screen.getByText("sonda: chegou em casa"))
    await settle()
    // Atravessa a troca de estágio da cidade oficial (08:00 → 18:30 = 630 s reais).
    for (let i = 0; i < 64; i++) await tick(10_000)
    expect(cityRequests().length).toBe(before)
    expect(net.log.filter((e) => e.method === "POST" && e.path === "/api/debug").length).toBe(1) // só o sandbox.create
    expect(officialWrites()).toBe(writes)

    fireEvent.click(screen.getByRole("button", { name: "Sair do cenário experimental" }))
    await settle()
    fireEvent.click(screen.getByText("sonda: chegou em casa"))
    await settle()
    expect(cityRequests().some((e) => e.method === "POST" && e.path.endsWith("/actions"))).toBe(true)
  })

  it("ASC-11: F5 na mesma aba reabre o cenário ativo; cenário excluído volta à oficial", async () => {
    await boot()
    await createClone("Persistente")
    const id = view().id
    cleanup()
    act(() => {
      // simula recarga: memória zerada, sessionStorage da aba mantido
      const saved = window.sessionStorage.getItem("polycity.activeScenario")
      deactivateScenario()
      if (saved) window.sessionStorage.setItem("polycity.activeScenario", saved)
    })
    render(<GameTree />)
    await settle()
    expect(probe().source).toBe("scenario")
    expect(view().id).toBe(id)
    await postDebug(net.auth, { command: "sandbox.delete", sandboxId: id })
    await tick(15_000)
    expect(probe().source).toBe("official")
  })

  it("ASC-12 (integridade): 4 cidadãos órfãos da cidade oficial aparecem no cenário com origem 'já na cidade oficial'", async () => {
    // Reproduz o defeito do motor real: DEMOLISH de residência ocupada não
    // remove os moradores (lib/game/server.ts). Casa (5,11) com 4 moradores.
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    const citizens = [1, 2, 3, 4].map((n) => citizen(`c${n}`, house.id))
    await boot({ buildings, citizens })
    // Demolição pela ação OFICIAL do jogo (antes de qualquer cenário).
    await doRoute(new URL("http://polycity.test/api/cities/me/actions"), "POST", { body: { type: "DEMOLISH", x: house.x, z: house.z } })
    const officialCitizens = officialState().citizens
    expect(officialCitizens.filter((c) => c.homeBuildingId === house.id)).toHaveLength(4)
    // relê a oficial no jogo para a referência do diagnóstico
    cleanup()
    render(<GameTree />)
    await settle()
    await createClone("Cópia com órfãos")
    expect(view().integrity.issues).toHaveLength(4)
    expect(view().integrity.issues.every((i) => i.code === "referentialIntegrity")).toBe(true)
    fireEvent.click(within(screen.getByTestId("dbg-state-summary")).getAllByRole("button")[0])
    // Indicador clicável, recolhido por padrão (lista presente, mas oculta).
    const toggle = screen.getByTestId("dbg-integrity-toggle")
    expect(toggle.textContent).toContain("4 problema(s) de integridade")
    expect(toggle.getAttribute("aria-expanded")).toBe("false")
    expect(screen.getByTestId("dbg-integrity-details").hidden).toBe(true)
    fireEvent.click(toggle)
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
    expect(screen.getByTestId("dbg-integrity-details").hidden).toBe(false)
    const rows = within(screen.getByTestId("dbg-integrity-details")).getAllByRole("listitem")
    // As inconsistências REAIS de sandbox.integrity.issues, uma por linha.
    expect(rows.map((r) => r.dataset.entity)).toEqual(view().integrity.issues.map((i) => i.entity))
    for (const [n, row] of rows.entries()) {
      const issue = view().integrity.issues[n]
      expect(row.dataset.origin).toBe("OFFICIAL_CITY")
      expect(row.dataset.code).toBe("referentialIntegrity")
      expect(row.textContent).toContain("referentialIntegrity") // tipo
      expect(row.textContent).toContain(issue.entity!) // entidade afetada
      expect(row.textContent).toContain(issue.message) // descrição
      expect(issue.message).toContain(`mora em construção inexistente (${house.id})`)
    }
    fireEvent.click(toggle)
    expect(screen.getByTestId("dbg-integrity-details").hidden).toBe(true)
  })

  it("ASC-13 (prompt 13): 5 cenários seguidos pela UI — inclusive com outro cenário ativo — mostram exatamente as 4 inconsistências da oficial; UI = backend; save oficial intacto", async () => {
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    const residents = [1, 2, 3, 4].map((n) => citizen(`res${n}`, house.id))
    const orphans = [1, 2, 3, 4].map((n) => citizen(`orph${n}`, "b_bfdryauc"))
    await boot({ buildings, citizens: [...residents, ...orphans] })
    const officialBefore = structuredClone(officialState())
    const writesBefore = officialWrites()
    const officialIds = officialBefore.citizens.map((c) => c.id).sort()
    for (let i = 0; i < 5; i++) {
      resetRateLimits()
      if (i === 0) await createClone("Cópia 1")
      else {
        // Cria o próximo A PARTIR DA UI com o anterior ainda ativo e rodando.
        expect(getActiveScenario()).not.toBeNull()
        if (!screen.queryByTestId("debugtools-panel")) {
          pressF4()
          await settle()
        }
        if (!screen.queryByLabelText("Nome do novo cenário")) fireEvent.click(screen.getByTestId("dbg-nav-debug.sandboxes"))
        fireEvent.change(screen.getByLabelText("Nome do novo cenário"), { target: { value: `Cópia ${i + 1}` } })
        fireEvent.change(screen.getByLabelText("Origem do cenário"), { target: { value: "cloneOwnCity" } })
        fireEvent.click(screen.getByRole("button", { name: "Criar cenário" }))
        await settle()
      }
      const v = view()
      expect(v.city.name).toBe(`Cópia ${i + 1}`)
      const ids = v.state.citizens.map((c) => c.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect([...ids].sort()).toEqual(officialIds)
      expect(v.integrity.issues).toHaveLength(4)
      // UI = documento real do backend, para ESTE e para todos os anteriores.
      const docs = fakeDb
        .pathsWithPrefix("debugSandboxes/")
        .filter((p) => p.split("/").length === 2)
        .map((p) => fakeDb.read<{ integrity: { issues: unknown[] }; city: { citizens: unknown[] } }>(p)!)
      expect(docs).toHaveLength(i + 1)
      expect(docs.map((d) => d.integrity.issues.length)).toEqual(Array(i + 1).fill(4))
      expect(docs.map((d) => d.city.citizens.length)).toEqual(Array(i + 1).fill(8))
      expect(screen.getByTestId("dbg-integrity-toggle").textContent).toContain(`${v.integrity.issues.length} problema(s) de integridade`)
      expect(screen.getByTestId("dbg-integrity-toggle").textContent).toContain("4 problema(s) de integridade")
      // lista (recolhida por padrão) com uma linha por inconsistência real
      expect(screen.getByTestId("dbg-integrity-details").querySelectorAll("li")).toHaveLength(4)
      // o cenário segue vivo antes do próximo
      await runCommand("simulation.time", "time.resume")
      await tick(20_000)
    }
    expect(officialState()).toEqual(officialBefore)
    expect(officialWrites()).toBe(writesBefore)
  })

  it("ASC-14 (prompt 13): lista longa (32) fica inteira num contêiner rolável próprio; barra limitada; copiar JSON leva o relatório completo", async () => {
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    const orphans = Array.from({ length: 32 }, (_, n) => citizen(`orph${n}`, "b_bfdryauc"))
    await boot({ buildings, citizens: [...[1, 2, 3, 4].map((n) => citizen(`res${n}`, house.id)), ...orphans] })
    await createClone("Lista longa")
    expect(view().integrity.issues).toHaveLength(32)
    fireEvent.click(within(screen.getByTestId("dbg-state-summary")).getAllByRole("button")[0])
    fireEvent.click(screen.getByTestId("dbg-integrity-toggle"))
    // TODAS as linhas no DOM (nada limitado/oculto)…
    const rows = within(screen.getByTestId("dbg-integrity-details")).getAllByRole("listitem")
    expect(rows.map((r) => r.dataset.entity)).toEqual(orphans.map((c) => c.id))
    // …dentro de um contêiner rolável que contém a rolagem (não vaza ao jogo)…
    const details = screen.getByTestId("dbg-state-details")
    expect(details.contains(screen.getByTestId("dbg-integrity-details"))).toBe(true)
    expect(details.className).toContain("overflow-y-auto")
    expect(details.className).toContain("overscroll-contain")
    expect(details.className).toContain("min-h-0")
    // …e a barra fixa superior tem teto relativo à janela (normal/maximizada/redimensionada).
    const topbar = screen.getByTestId("dbg-topbar")
    expect(topbar.contains(details)).toBe(true)
    expect(topbar.className).toContain("max-h-[55%]")
    expect(topbar.className).toContain("flex-col")
    // Roda do mouse no painel não propaga para fora dele.
    const outside = vi.fn()
    window.addEventListener("wheel", outside)
    fireEvent.wheel(details, { deltaY: 400 })
    window.removeEventListener("wheel", outside)
    expect(outside).not.toHaveBeenCalled()
    // Copiar JSON: relatório completo, com origem e contagem da oficial.
    const writeText = vi.fn(async (_text: string) => {})
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    fireEvent.click(screen.getByTestId("dbg-integrity-copy"))
    await settle()
    expect(writeText).toHaveBeenCalledTimes(1)
    const report = JSON.parse(writeText.mock.calls[0][0]) as {
      kind: string
      total: number
      scenario: { id: string; origin: string }
      official: { loaded: boolean; issues: number }
      byOrigin: Record<string, number>
      issues: { entity: string; origin: string; message: string }[]
    }
    expect(report.kind).toBe("polycity-integrity-report")
    expect(report.scenario).toMatchObject({ id: view().id, origin: "cloneOwnCity" })
    expect(report.total).toBe(32)
    expect(report.issues.map((i) => i.entity)).toEqual(orphans.map((c) => c.id))
    expect(report.byOrigin.OFFICIAL_CITY).toBe(32)
    expect(report.official).toMatchObject({ loaded: true, issues: 32 })
    expect(screen.getByText("Relatório copiado (32 problema(s)).")).toBeDefined()
  })

  it("ASC-15 (prompt 14): 70 inconsistências (> 50 guardadas) — indicador mostra o total REAL; lista avisa que é parcial; Carregar todas e Copiar JSON trazem as 70", async () => {
    const buildings = familyTownBuildings({ occupied: true })
    const house = buildings.find((b) => b.type === "HOUSE")!
    const orphans = Array.from({ length: 70 }, (_, n) => citizen(`orph${String(n).padStart(3, "0")}`, "b_bfdryauc"))
    await boot({ buildings, citizens: [...[1, 2, 3, 4].map((n) => citizen(`res${n}`, house.id)), ...orphans] })
    await createClone("Setenta")
    expect(view().integrity.issues).toHaveLength(50)
    expect(view().integrity.total).toBe(70)
    fireEvent.click(within(screen.getByTestId("dbg-state-summary")).getAllByRole("button")[0])
    const toggle = screen.getByTestId("dbg-integrity-toggle")
    expect(toggle.textContent).toContain("70 problema(s) de integridade") // nunca o número truncado
    fireEvent.click(toggle)
    expect(screen.getByTestId("dbg-integrity-details").querySelectorAll("li")).toHaveLength(50)
    expect(screen.getByTestId("dbg-integrity-partial").textContent).toContain("Mostrando 50 de 70")
    // Copiar JSON com a lista parcial: busca TODAS antes (paginação sob demanda).
    const writeText = vi.fn(async (_text: string) => {})
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    fireEvent.click(screen.getByTestId("dbg-integrity-copy"))
    await settle()
    const report = JSON.parse(writeText.mock.calls[0][0]) as { total: number; listed: number; complete: boolean; issues: { entity: string }[]; official: { issues: number } }
    expect(report).toMatchObject({ total: 70, listed: 70, complete: true })
    expect(report.issues.map((i) => i.entity)).toEqual(orphans.map((c) => c.id))
    expect(report.official.issues).toBe(70)
    expect(net.log.some((e) => e.path.includes("integrity=all"))).toBe(true)
    // Depois de carregar, a lista mostra as 70 e o aviso some.
    expect(screen.getByTestId("dbg-integrity-details").querySelectorAll("li")).toHaveLength(70)
    expect(screen.queryByTestId("dbg-integrity-partial")).toBeNull()
    expect(screen.getByText("Relatório copiado (70 problema(s)).")).toBeDefined()
  })

  it("ASC-16 (prompt 17): chegadas do tráfego no cenário saem em UM lote traffic.completeTrips; pausado recusa; fonte trocada não envia; oficial intacta", async () => {
    await boot()
    await createClone("Tráfego")
    const writes = officialWrites()
    const debugPosts = () => net.log.filter((e) => e.method === "POST" && e.path === "/api/debug").length
    // Pausado (estado inicial): o servidor recusa e nada é registrado.
    let posts = debugPosts()
    fireEvent.click(screen.getByText("sonda: lote de chegadas (TrafficSystem)"))
    await settle()
    expect(probe().trips).toBe("none")
    expect(debugPosts()).toBe(posts + 1)
    expect(view().state.buildings.find((b) => b.id === "fx_house_5_11")?.occupied).toBeFalsy()

    await runCommand("simulation.time", "time.resume")
    const population = Number(probe().population)
    posts = debugPosts()
    fireEvent.click(screen.getByText("sonda: lote de chegadas (TrafficSystem)"))
    await settle()
    expect(debugPosts()).toBe(posts + 1) // um único comando para o lote
    expect(probe().trips).toBe("occupy:fx_house_5_11")
    expect(view().state.buildings.find((b) => b.id === "fx_house_5_11")?.occupied).toBe(true)
    expect(Number(probe().population)).toBeGreaterThan(population) // HUD/estado do jogo = cenário
    expect(view().history[0]).toMatchObject({ command: "traffic.completeTrips", result: "OK" })

    // Lote de outra fonte (ex.: cidade oficial após a troca) nunca é enviado.
    posts = debugPosts()
    fireEvent.click(screen.getByText("sonda: lote de outra fonte"))
    await settle()
    expect(probe().trips).toBe("none")
    expect(debugPosts()).toBe(posts)
    expect(cityRequests().some((e) => e.method === "POST")).toBe(false)
    expect(officialWrites()).toBe(writes)
    expect(officialState().buildings.find((b) => b.id === "fx_house_5_11")?.occupied).toBeFalsy()
  })
})
