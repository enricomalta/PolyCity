"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import {
  createGameClock,
} from "@/lib/game/clock"
import type {
  City,
  CityPolicy,
  CityState,
  CityRegion,
} from "@/types/city"

import type {
  BuildingType,
  GameAction,
  GameResponse,
  TerrainType,
  Tile,
  ToolMode,
} from "@/types/game"

import { gameService } from "@/services/game"
import {
  deactivateScenario,
  getActiveScenario,
  getServerActiveScenario,
  setOfficialIntegritySubject,
  storedScenarioId,
  subscribeActiveScenario,
  activateScenario,
} from "@/lib/debug/activeScenario"
import {
  completeScenarioTrips,
  fetchScenarioView,
  performScenarioAction,
  refreshActiveScenario,
} from "@/services/game/scenarioGameService"
import type { TripCompletion, TripDelivery } from "@/lib/game/trafficController"
import { createStageSyncTracker } from "@/lib/game/dayNight"
import { DEFAULT_CITY_ID } from "@/lib/game/constants"
import {
  applyOccupancy,
  generateTerrain,
} from "@/lib/game/grid"

export type LoadStatus =
  | "loading"
  | "ready"
  | "error"

// Reutilizado em toda a árvore (CityScene, SelectionIndicator, hooks de
// slice). Não duplicar esta interface em outro arquivo.
export interface Coord {
  x: number
  z: number
}

// ---------------------------------------------------------------------------
// Contexto de MUNDO / BUILD
//
// Tudo aqui muda com baixa frequência (carregamento da cidade, build,
// demolish, troca de ferramenta, seleção de building para construir).
// CityScene depende deste contexto para desenhar o Canvas e por isso ele
// NUNCA deve carregar hoveredTile/selectedTile, que mudam a cada
// pointermove/click. Isso é o que fazia o Canvas inteiro reconciliar a cada
// hover/seleção, gerando as Long Tasks.
// ---------------------------------------------------------------------------

/**
 * Fonte ativa do jogo (02.1). "official" = cidade do jogador; "scenario" =
 * cenário experimental selecionado no F4 (lib/debug/activeScenario.ts).
 */
export type GameSource =
  | { kind: "official" }
  | {
      kind: "scenario"
      id: string
      name: string
      revision: number
      paused: boolean
      speed: number
      label: string
    }

interface GameContextValue {
  // ---- fonte ativa ----

  source: GameSource
  // Sai do cenário experimental e volta à cidade oficial (sem overrides).
  exitScenario: () => void

  // ---- city data ----

  city: City | null
  state: CityState | null
  tiles: Tile[][]
  status: LoadStatus
  error: string | null
  pending: boolean
  lastMessage: string | null

  // ---- UI / build-mode state ----

  tool: ToolMode
  selectedBuilding: BuildingType | null

  // Rotation of the object currently being placed.
  // 0 = 0°
  // 1 = 90°
  // 2 = 180°
  // 3 = 270°
  buildRotation: number

  // ---- actions ----

  setTool: (t: ToolMode) => void

  selectBuildingType: (
    b: BuildingType | null,
  ) => void

  // Setters de hover/seleção. As funções em si são estáveis (vêm de
  // useState), então incluí-las aqui NÃO recria o contexto de mundo — só os
  // valores (hoveredTile/selectedTile) vivem no SelectionContext, abaixo.
  setHoveredTile: (
    c: Coord | null,
  ) => void

  selectTile: (
    c: Coord | null,
  ) => void

  rotateBuilding: () => void

  resetBuildRotation: () => void

  rotateSelectedBuilding: (
    x: number,
    z: number,
    rotation: number,
  ) => Promise<void>

  moveBuilding: (
    x: number,
    z: number,
    toX: number,
    toZ: number,
    rotation: number,
  ) => Promise<void>

  build: (
    x: number,
    z: number,
    buildingType: BuildingType,
    rotation?: number,
  ) => Promise<void>

  demolish: (
    x: number,
    z: number,
    buildingType?: BuildingType,
  ) => Promise<void>

  setTerrain: (x: number, z: number, terrain: TerrainType) => Promise<void>
  setTerrainBatch: (tiles: Array<{ x: number; z: number }>, terrain: TerrainType) => Promise<void>

  // Disparada pelo TrafficSystem quando um carro chega a uma casa vaga. O
  // servidor revalida tudo (ver lib/game/traffic.ts) antes de aceitar.
  occupyHouse: (
    x: number,
    z: number,
  ) => Promise<void>

  arriveWork: (
    citizenId: string,
  ) => Promise<void>

  arriveHome: (
    citizenId: string,
  ) => Promise<void>

  // Prompt 17 — chegadas do TrafficSystem (ciclo de vida em
  // lib/game/trafficController.ts). Cidade oficial: as mesmas ações
  // individuais OCCUPY / ARRIVE_* (uma por vez). Cenário ativo: UM comando em
  // lote `traffic.completeTrips` no estado do cenário (nunca na oficial).
  // `sourceKey` impede que chegadas de uma fonte sejam enviadas a outra.
  completeTrips: (
    items: TripCompletion[],
    sourceKey: string,
  ) => Promise<TripDelivery>

  vacateBuilding: (
    x: number,
    z: number,
  ) => Promise<void>

  closeBuilding: (
    x: number,
    z: number,
  ) => Promise<void>

  openBuilding: (
    x: number,
    z: number,
  ) => Promise<void>

  updatePolicy: (
    policy: CityPolicy,
  ) => Promise<boolean>

  demarcateRegion: (region: CityRegion) => Promise<boolean>
  deleteRegion: (regionId: string) => Promise<boolean>

  renameCity: (name: string) => Promise<boolean>

  clearMessage: () => void

  reload: () => Promise<void>
}

const GameContext =
  createContext<GameContextValue | null>(null)

// ---------------------------------------------------------------------------
// Contexto de SELEÇÃO / HOVER (UI)
//
// Isolado do GameContext de propósito: hoveredTile muda a cada pointermove
// entre tiles e selectedTile muda a cada clique. Somente quem realmente
// precisa desses valores (SelectionIndicator, GameHUD/TileInspector) deve
// consumir este contexto. CityScene NÃO o consome, então trocar de tile
// selecionado não força o Canvas inteiro a reconciliar.
// ---------------------------------------------------------------------------

interface SelectionContextValue {
  hoveredTile: Coord | null
  selectedTile: Coord | null
}

const SelectionContext =
  createContext<SelectionContextValue | null>(null)

export function GameProvider({
  cityId = DEFAULT_CITY_ID,
  children,
}: {
  cityId?: string
  children: React.ReactNode
}) {
  // Cidade OFICIAL (do jogador). Nunca recebe estado de cenário: com um
  // cenário ativo, `city`/`state` expostos vêm do store da fonte ativa.
  const [officialCity, setCity] =
    useState<City | null>(null)

  const [officialState, setState] =
    useState<CityState | null>(null)

  const scenario = useSyncExternalStore(
    subscribeActiveScenario,
    getActiveScenario,
    getServerActiveScenario,
  )
  const scenarioActive = scenario !== null

  const city = scenario ? scenario.view.city : officialCity
  const state = scenario ? scenario.view.state : officialState

  const source = useMemo<GameSource>(
    () =>
      scenario
        ? {
            kind: "scenario",
            id: scenario.id,
            name: scenario.view.name,
            revision: scenario.view.revision,
            paused: scenario.view.sim.paused,
            speed: scenario.view.sim.speed,
            label: scenario.view.sim.label,
          }
        : { kind: "official" },
    [scenario],
  )

  const [status, setStatus] =
    useState<LoadStatus>("loading")

  const [error, setError] =
    useState<string | null>(null)

  const [pending, setPending] =
    useState(false)

  const [lastMessage, setLastMessage] =
    useState<string | null>(null)

  const [tool, setTool] =
    useState<ToolMode>("SELECT")

  const [selectedBuilding, setSelectedBuilding] =
    useState<BuildingType | null>(null)

  const [hoveredTile, setHoveredTile] =
    useState<Coord | null>(null)

  const [selectedTile, setSelectedTile] =
    useState<Coord | null>(null)

  const [buildRotation, setBuildRotation] =
    useState(0)

  // ---------------------------------------------------------------------------
  // Roteamento das ações pela FONTE ATIVA (02.1)
  //
  // A fonte é lida NO MOMENTO da ação (getActiveScenario), não por closure:
  // uma ação disparada logo depois de entrar/sair do cenário vai para o lugar
  // certo. Com cenário ativo, nada é enviado a /api/cities/* e o estado
  // oficial não é tocado.
  // ---------------------------------------------------------------------------

  const performAction = useCallback(
    async (action: GameAction): Promise<GameResponse> => {
      if (getActiveScenario()) {
        return performScenarioAction(action)
      }
      const res = await gameService.performAction(cityId, action)
      setState(res.state)
      return res
    },
    [cityId],
  )

  // ---------------------------------------------------------------------------
  // Terrain
  // ---------------------------------------------------------------------------

  const baseTiles = useMemo<Tile[][]>(() => {
    const generated = generateTerrain(city?.seed ?? 1)
    for (const [key, terrain] of Object.entries(state?.terrainOverrides ?? {})) {
      const [x, z] = key.split(":").map(Number)
      if (generated[x]?.[z]) generated[x][z] = { ...generated[x][z], terrain }
    }
    return generated
  }, [city?.seed, state?.terrainOverrides])

  const tiles = useMemo(
    () =>
      applyOccupancy(
        baseTiles,
        state?.buildings ?? [],
      ),
    [
      baseTiles,
      state?.buildings,
    ],
  )

  // ---------------------------------------------------------------------------
  // Load city
  // ---------------------------------------------------------------------------

  const load = useCallback(async () => {
    setStatus("loading")
    setError(null)

    try {
      const result =
        await gameService.getCity(cityId)

      setCity(result.city)
      setState(result.state)

      setStatus("ready")
    } catch {
      setStatus("error")
      setError(
        "Não foi possível carregar a cidade.",
      )
    }
  }, [cityId])

  useEffect(() => {
    // Justificativa (KD-16, docs/TESTES.md#lint): busca inicial da cidade no
    // servidor (sistema externo). `load` também é usado por `reload`, por isso
    // marca "loading" de forma síncrona; reescrever o fluxo de carregamento
    // (ex.: Suspense/use) está fora do escopo da Sprint 00.1.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    // 02.1: a sincronização de estágio é da cidade OFICIAL. Com um cenário
    // ativo ela para (nenhuma requisição a /api/cities/*); o estágio do
    // cenário é derivado pelo servidor no instante virtual.
    if (scenarioActive || !officialCity?.clockStartedAt) {
      return
    }
    const clockStartedAt = officialCity.clockStartedAt

    const initialStage =
      createGameClock(
        clockStartedAt,
        Date.now(),
      ).stage

    // Sprint 02: a verificação continua a 1 Hz (setInterval, nunca por quadro).
    // Antes, uma falha de rede no SYNC_TIME_STAGE era ignorada e nunca
    // repetida: o estágio de trabalho ficava no período anterior até o F5.
    // O rastreador repete a falha (intervalo mínimo e limite de tentativas) e
    // evita pedidos simultâneos. A resposta do servidor é autoritativa.
    const tracker =
      createStageSyncTracker(initialStage)

    const intervalId =
      window.setInterval(() => {
        const now = Date.now()
        const currentStage =
          createGameClock(
            clockStartedAt,
            now,
          ).stage

        if (!tracker.tick(currentStage, now)) {
          return
        }

        void gameService
          .performAction(
            cityId,
            {
              type: "SYNC_TIME_STAGE",
            },
          )
          .then((res) => {
            if (!res.success) {
              tracker.fail(Date.now())
              return
            }

            tracker.succeed()
            setState(res.state)
          })
          .catch(() => {
            // sincronização silenciosa; nova tentativa pelo rastreador
            tracker.fail(Date.now())
          })
      }, 1000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [
    cityId,
    officialCity?.clockStartedAt,
    scenarioActive,
  ])

  // ---------------------------------------------------------------------------
  // Cenário ativo (02.1): sincronização, F5 e saída
  // ---------------------------------------------------------------------------

  // F5 na mesma aba: reabre o cenário que estava ativo (se ainda existir e o
  // servidor ainda autorizar). Falhou → fica na cidade oficial.
  useEffect(() => {
    const id = storedScenarioId()
    if (!id || getActiveScenario()) return
    let cancelled = false
    void fetchScenarioView(id).then((result) => {
      if (cancelled) return
      if (result.view && !getActiveScenario()) activateScenario(result.view)
      else if (!result.view) deactivateScenario()
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Visão do cenário ativo sempre atual, com o F4 aberto ou fechado. Em
  // execução: a cada 5 s (caixa, estágio, cidadãos derivados no instante
  // virtual). Pausado: a cada 15 s, só para detectar mudanças feitas em outra
  // aba (revisão). Uma requisição por vez; a leitura não grava nada (GET).
  const scenarioId = scenario?.id ?? null
  const scenarioPaused = scenario?.view.sim.paused ?? true
  useEffect(() => {
    if (!scenarioId) return
    let inFlight = false
    const tick = () => {
      if (inFlight) return
      inFlight = true
      void refreshActiveScenario()
        .then((result) => {
          if (result && (result.status === 404 || result.status === 403) && getActiveScenario()?.id === scenarioId) {
            deactivateScenario()
            setLastMessage("O cenário experimental não está mais disponível; voltando à cidade oficial.")
          }
        })
        .finally(() => {
          inFlight = false
        })
    }
    const intervalId = window.setInterval(tick, scenarioPaused ? 15_000 : 5_000)
    window.addEventListener("focus", tick)
    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener("focus", tick)
    }
  }, [scenarioId, scenarioPaused])

  // Ao SAIR do cenário, a cidade oficial é relida do servidor (o tempo dela
  // continuou correndo) sem tela de carregamento. O estado oficial nunca
  // recebeu nada do cenário, então não há override a desfazer.
  const previousScenarioId = useRef<string | null>(null)
  useEffect(() => {
    const previous = previousScenarioId.current
    previousScenarioId.current = scenarioId
    if (!previous || scenarioId) return
    let cancelled = false
    void gameService
      .getCity(cityId)
      .then((result) => {
        if (cancelled || getActiveScenario()) return
        setCity(result.city)
        setState(result.state)
      })
      .catch(() => {
        // mantém o último estado oficial conhecido
      })
    return () => {
      cancelled = true
    }
  }, [scenarioId, cityId])

  // Diagnóstico de integridade do F4: a cidade oficial é a referência para
  // dizer se um problema do cenário já existia na origem (só leitura).
  useEffect(() => {
    setOfficialIntegritySubject(
      officialState
        ? { money: officialState.money, buildings: officialState.buildings, citizens: officialState.citizens }
        : null,
    )
  }, [officialState])

  const exitScenario = useCallback(() => {
    deactivateScenario()
  }, [])
  // ---------------------------------------------------------------------------
  // Build
  // ---------------------------------------------------------------------------

  const build =
    useCallback<GameContextValue["build"]>(
      async (
        x,
        z,
        buildingType,
        rotation = 0,
      ) => {
        setPending(true)

        try {
          const normalizedRotation = ((rotation % 4) + 4) % 4
          const res = await performAction({
            type: "BUILD",
            buildingType,
            x,
            z,
            rotation: normalizedRotation,
          })
          setLastMessage(res.message ?? null)
        } catch {
          setLastMessage("Não foi possível concluir a ação.")
        } finally {
          setPending(false)
        }
      },
      [performAction],
    )

  // ---------------------------------------------------------------------------
  // Demolish
  // ---------------------------------------------------------------------------

  const setTerrainBatch = useCallback(async (tiles: Array<{ x: number; z: number }>, terrain: TerrainType) => {
    setPending(true)
    try {
      const res = await performAction({ type: "SET_TERRAIN_BATCH", tiles, terrain })
      setLastMessage(res.message ?? null)
    } catch {
      setLastMessage("Não foi possível alterar o terreno selecionado.")
    } finally {
      setPending(false)
    }
  }, [performAction])

  const setTerrain = useCallback(async (x: number, z: number, terrain: TerrainType) => {
    return setTerrainBatch([{ x, z }], terrain)
  }, [setTerrainBatch])

  const demolish =
    useCallback<GameContextValue["demolish"]>(
      async (x, z, buildingType) => {
        setPending(true)

        try {
          const res =
            await performAction({
                type: "DEMOLISH",
                x,
                z,
                ...(buildingType ? { buildingType } : {}),
              },
            )

          setLastMessage(
            res.message ?? null,
          )
        } catch {
          setLastMessage(
            "Não foi possível concluir a ação.",
          )
        } finally {
          setPending(false)
        }
      },
      [performAction],
    )


  // ---------------------------------------------------------------------------
  // Move
  // ---------------------------------------------------------------------------
  const moveBuilding =
    useCallback<
      GameContextValue["moveBuilding"]
    >(
      async (
        x,
        z,
        toX,
        toZ,
        rotation,
      ) => {
        try {
          const res =
            await performAction({
                type: "MOVE",
                x,
                z,
                toX,
                toZ,
                rotation,
              },
            )

          setLastMessage(
            res.message ?? null,
          )
        } catch {
          setLastMessage(
            "Não foi possível mover a construção.",
          )
        }
      },
      [performAction],
    )

  // ---------------------------------------------------------------------------
  // Occupy (chamado pelo TrafficSystem quando um carro chega numa casa vaga)
  // ---------------------------------------------------------------------------

  const occupyHouse =
    useCallback<GameContextValue["occupyHouse"]>(
      async (x, z) => {
        // Ação AUTOMÁTICA (chegada de carro): não roda com cenário ativo — o
        // cenário evolui só pelo relógio virtual e por comandos explícitos, e
        // a cidade oficial não pode receber nada enquanto ele está carregado.
        if (getActiveScenario()) return
        setPending(true)

        try {
          const res =
            await performAction({
                type: "OCCUPY",
                x,
                z,
              },
            )

          setLastMessage(
            res.message ?? null,
          )
        } catch {
          setLastMessage(
            "Não foi possível concluir a ação.",
          )
        } finally {
          setPending(false)
        }
      },
      [performAction],
    )


  const arriveWork =
    useCallback<GameContextValue["arriveWork"]>(
      async (citizenId) => {
        if (getActiveScenario()) return // automática: ver occupyHouse
        try {
          const res =
            await performAction({
                type: "ARRIVE_WORK",
                citizenId,
              },
            )

          setLastMessage(
            res.message ?? null,
          )
        } catch {
          setLastMessage(
            "Não foi possível registrar a chegada ao trabalho.",
          )
        }
      },
      [performAction],
    )

  const arriveHome =
    useCallback<GameContextValue["arriveHome"]>(
      async (citizenId) => {
        if (getActiveScenario()) return // automática: ver occupyHouse
        try {
          const res =
            await performAction({
                type: "ARRIVE_HOME",
                citizenId,
              },
            )

          setLastMessage(
            res.message ?? null,
          )
        } catch {
          setLastMessage(
            "Não foi possível registrar a chegada em casa.",
          )
        }
      },
      [performAction],
    )
  // ---------------------------------------------------------------------------
  // Chegadas do tráfego (prompt 17)
  // ---------------------------------------------------------------------------
  const completeTrips =
    useCallback<GameContextValue["completeTrips"]>(
      async (items, sourceKey) => {
        const none: TripDelivery = { delivered: [], buildings: null, citizens: null }
        const scenarioNow = getActiveScenario()
        if (items.length === 0 || (scenarioNow ? scenarioNow.id : "official") !== sourceKey) return none

        const toAction = (item: TripCompletion): GameAction | null => {
          if (item.purpose === "OCCUPY") {
            return typeof item.x === "number" && typeof item.z === "number" ? { type: "OCCUPY", x: item.x, z: item.z } : null
          }
          if (!item.citizenId) return null
          return { type: item.purpose === "WORK" ? "ARRIVE_WORK" : "ARRIVE_HOME", citizenId: item.citizenId }
        }

        if (scenarioNow) {
          const valid = items.filter((item) => toAction(item) !== null)
          const trips = valid.map((item) => toAction(item)) as Parameters<typeof completeScenarioTrips>[1]
          const result = await completeScenarioTrips(scenarioNow.id, trips)
          if (!result.delivered || !result.view) return none
          if (result.view.state.citizens.length > scenarioNow.view.state.citizens.length && result.message) setLastMessage(result.message)
          return { delivered: valid.map((item) => item.key), buildings: result.view.state.buildings, citizens: result.view.state.citizens }
        }

        // Cidade oficial: ações individuais de sempre, em sequência.
        const delivered: string[] = []
        let latest: CityState | null = null
        for (const item of items) {
          if (getActiveScenario()) break
          const action = toAction(item)
          if (!action) continue
          try {
            const res = await gameService.performAction(cityId, action)
            if (getActiveScenario()) break
            setState(res.state)
            latest = res.state
            delivered.push(item.key)
            setLastMessage(res.message ?? null)
          } catch {
            // não entregue: o controlador tenta de novo (com limite)
          }
        }
        return latest ? { delivered, buildings: latest.buildings, citizens: latest.citizens ?? [] } : none
      },
      [cityId],
    )

  // ---------------------------------------------------------------------------
  // Vacate
  // ---------------------------------------------------------------------------

  const vacateBuilding =
    useCallback<
      GameContextValue["vacateBuilding"]
    >(
      async (x, z) => {
        setPending(true)

        try {
          const res =
            await performAction({
                type: "VACATE",
                x,
                z,
              },
            )

          setLastMessage(
            res.message ?? null,
          )
        } catch {
          setLastMessage(
            "Não foi possível desocupar a construção.",
          )
        } finally {
          setPending(false)
        }
      },
      [performAction],
    )

  // ---------------------------------------------------------------------------
  // Close
  // ---------------------------------------------------------------------------

  const closeBuilding =
    useCallback<
      GameContextValue["closeBuilding"]
    >(
      async (x, z) => {
        setPending(true)

        try {
          const res =
            await performAction({
                type: "CLOSE",
                x,
                z,
              },
            )

          setLastMessage(
            res.message ?? null,
          )
        } catch {
          setLastMessage(
            "Não foi possível fechar a construção.",
          )
        } finally {
          setPending(false)
        }
      },
      [performAction],
    )

  // ---------------------------------------------------------------------------
  // Open
  // ---------------------------------------------------------------------------

  const openBuilding =
    useCallback<
      GameContextValue["openBuilding"]
    >(
      async (x, z) => {
        setPending(true)

        try {
          const res =
            await performAction({
                type: "OPEN",
                x,
                z,
              },
            )

          setLastMessage(
            res.message ?? null,
          )
        } catch {
          setLastMessage(
            "Não foi possível reabrir a construção.",
          )
        } finally {
          setPending(false)
        }
      },
      [performAction],
    )

  // ---------------------------------------------------------------------------
  // Rotatate Select
  // ---------------------------------------------------------------------------
  const rotateSelectedBuilding = useCallback(
    async (
      x: number,
      z: number,
      rotation: number,
    ) => {
      setPending(true)

      try {
        const normalizedRotation =
          ((rotation % 4) + 4) % 4

        const res =
          await performAction({
              type: "ROTATE",
              x,
              z,
              rotation: normalizedRotation,
            },
          )
        setLastMessage(
          res.message ?? null,
        )
      } catch {
        setLastMessage(
          "Não foi possível rotacionar a construção.",
        )
      } finally {
        setPending(false)
      }
    },
    [performAction],
  )
  // ---------------------------------------------------------------------------
  // Policy
  // ---------------------------------------------------------------------------

  const updatePolicy =
    useCallback<GameContextValue["updatePolicy"]>(
      async (policy) => {
        setPending(true)

        try {
          // Gabinete no cenário: mesma ação SET_POLICY, roteada pela fonte ativa.
          const res = getActiveScenario()
            ? await performScenarioAction({ type: "SET_POLICY", policy })
            : await gameService.updatePolicy(
                cityId,
                policy,
              )
          if (!getActiveScenario()) setState(res.state)

          setLastMessage(
            res.message ?? null,
          )

          return res.success
        } catch {
          setLastMessage(
            "Não foi possível salvar a política municipal.",
          )

          return false
        } finally {
          setPending(false)
        }
      },
      [cityId],
    )

  const demarcateRegion = useCallback<GameContextValue["demarcateRegion"]>(
    async (region) => {
      setPending(true)
      try {
        const res = await performAction({ type: "DEMARCATE_REGION", region })
        setLastMessage(res.message ?? null)
        return res.success
      } catch {
        setLastMessage("Não foi possível salvar a região.")
        return false
      } finally {
        setPending(false)
      }
    },
    [performAction],
  )

  const deleteRegion = useCallback<GameContextValue["deleteRegion"]>(
    async (regionId) => {
      setPending(true)
      try {
        const res = await performAction({ type: "DELETE_REGION", regionId })
        setLastMessage(res.message ?? null)
        return res.success
      } catch {
        setLastMessage("Não foi possível excluir a região.")
        return false
      } finally {
        setPending(false)
      }
    },
    [performAction],
  )

  const renameCity = useCallback<GameContextValue["renameCity"]>(
    async (name) => {
      const normalized = name.trim()
      if (!normalized || normalized.length > 40) {
        setLastMessage("Digite um nome entre 1 e 40 caracteres.")
        return false
      }
      setPending(true)
      try {
        if (getActiveScenario()) {
          // Renomeia SÓ o cenário (o nome da cidade oficial não muda).
          const res = await performScenarioAction({ type: "RENAME_CITY", name: normalized })
          setLastMessage(res.message ?? null)
          return res.success
        }
        const res = await gameService.renameCity(cityId, normalized)
        if (res.success) setCity((current) => current ? { ...current, name: normalized } : current)
        setState(res.state)
        setLastMessage(res.message ?? null)
        return res.success
      } catch {
        setLastMessage("Não foi possível renomear a cidade.")
        return false
      } finally {
        setPending(false)
      }
    },
    [cityId],
  )

  // ---------------------------------------------------------------------------
  // Building selection
  // ---------------------------------------------------------------------------

  const selectBuildingType =
    useCallback(
      (building: BuildingType | null) => {
        setSelectedBuilding(building)

        // Every new building starts at 0°.
        if (building) {
          setBuildRotation(0)

          setTool(
            building === "ROAD"
              ? "ROAD"
              : "BUILD",
          )
        }
      },
      [],
    )

  // ---------------------------------------------------------------------------
  // Rotation
  // ---------------------------------------------------------------------------

  const rotateBuilding =
    useCallback(() => {
      setBuildRotation(
        (current) =>
          (current + 1) % 4,
      )
    }, [])

  const resetBuildRotation =
    useCallback(() => {
      setBuildRotation(0)
    }, [])

  // ---------------------------------------------------------------------------
  // Context
  // ---------------------------------------------------------------------------

  // IMPORTANTE: hoveredTile/selectedTile NÃO entram neste objeto nem nas
  // deps do useMemo. setHoveredTile/setSelectedTile (setters de useState)
  // são referências estáveis entre renders, então este value só muda quando
  // dados de mundo/build realmente mudam — não a cada hover/seleção.
  const value =
    useMemo<GameContextValue>(
      () => ({
        source,
        exitScenario,

        city,
        state,
        tiles,
        status,
        error,
        pending,
        lastMessage,

        tool,
        selectedBuilding,

        buildRotation,

        setTool,

        selectBuildingType,

        setHoveredTile,

        selectTile:
          setSelectedTile,

        rotateBuilding,

        resetBuildRotation,

        build,

        demolish,
        setTerrain,
        setTerrainBatch,

        moveBuilding,

        occupyHouse,
        
        arriveWork,
        arriveHome,
        completeTrips,

        vacateBuilding,

        closeBuilding,

        openBuilding,

        rotateSelectedBuilding,

  updatePolicy,
  demarcateRegion,
  deleteRegion,

  renameCity,

  clearMessage: () =>
          setLastMessage(null),

        reload: load,
      }),
      [
        source,
        exitScenario,
        city,
        state,
        tiles,
        status,
        error,
        deleteRegion,
        renameCity,
        pending,
        lastMessage,

        tool,
        selectedBuilding,

        buildRotation,
        

        selectBuildingType,

        build,

        demolish,
        setTerrain,
        setTerrainBatch,

        moveBuilding,

        occupyHouse,

        arriveWork,
        arriveHome,
        completeTrips,

        vacateBuilding,

        closeBuilding,

        openBuilding,

  updatePolicy,
  demarcateRegion,
  
  load,

        rotateBuilding,

        resetBuildRotation,

        rotateSelectedBuilding,
      ],
    )

  // Contexto de seleção/hover: isolado para que só quem consome
  // useSelection() re-renderize quando hoveredTile/selectedTile mudam.
  const selectionValue =
    useMemo<SelectionContextValue>(
      () => ({
        hoveredTile,
        selectedTile,
      }),
      [
        hoveredTile,
        selectedTile,
      ],
    )


  return (
    <GameContext.Provider value={value}>
      <SelectionContext.Provider
        value={selectionValue}
      >
        {children}
      </SelectionContext.Provider>
    </GameContext.Provider>
  )
}

export function useGame(): GameContextValue {
  const ctx =
    useContext(GameContext)

  if (!ctx) {
    throw new Error(
      "useGame deve ser usado dentro de <GameProvider>",
    )
  }

  return ctx
}

// Hook dedicado para hoveredTile/selectedTile. Use isto (não useGame) em
// qualquer componente que só precisa ler esses valores — em especial dentro
// da árvore do Canvas (ex.: SelectionIndicator) — para não acoplar seu
// re-render ao resto do estado de mundo/build, e vice-versa.
export function useSelection(): SelectionContextValue {
  const ctx =
    useContext(SelectionContext)

  if (!ctx) {
    throw new Error(
      "useSelection deve ser usado dentro de <GameProvider>",
    )
  }

  return ctx
}
