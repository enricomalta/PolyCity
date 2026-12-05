// Microbenchmark: custo, em Node, do que o CLIENTE recalcula a cada resposta
// da API (cada `setState(res.state)` em hooks/useGame.tsx). Mede o código real
// de lib/game, com o estado produzido pelo servidor real (cenário de
// tests/perf/scenario.ts + ações OCCUPY reais).
//
// Uso: [PERF_SIZES=S,M,L] pnpm exec vitest run --config tests/perf/vitest.perf.config.ts derive.bench
import { writeFileSync } from "node:fs"
import { it } from "vitest"
import { createRoadSet } from "@/lib/game/roadAutoTile"
import { applyOccupancy, generateTerrain } from "@/lib/game/grid"
import * as traffic from "@/lib/game/traffic"
import { findReturnTripRoutes, findSpawnPoints, findVacantConnectedHouses, findWorkTripRoutes } from "@/lib/game/traffic"
import { deriveState } from "@/lib/game/economy"
import type { CityState } from "@/types/city"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { createCity, getCity, postAction } from "../support/api"
import { buildScenario, type ScenarioSize } from "./scenario"

// clearRoadNetworkCache só existe a partir da Sprint 00.2; em versões
// anteriores não há cache e a chamada é dispensável.
function clearNetwork() {
  const clear = (traffic as Record<string, unknown>).clearRoadNetworkCache
  if (typeof clear === "function") clear()
}

function time(fn: () => unknown, runs = 15) {
  fn()
  const samples: number[] = []
  for (let i = 0; i < runs; i += 1) {
    const start = performance.now()
    fn()
    samples.push(performance.now() - start)
  }
  samples.sort((a, b) => a - b)
  return Math.round(samples[Math.floor(samples.length / 2)] * 100) / 100
}

it("custo por atualização de estado no cliente", async () => {
  const results: Record<string, unknown>[] = []
  const sizes = (process.env.PERF_SIZES ?? "S,M,L").split(",") as ScenarioSize[]
  for (const size of sizes) {
    const user = registerTestUser(`bench-${size}`)
    await createCity(user.authorization)
    const path = `cities/${user.uid}`
    const scenario = buildScenario(size)
    fakeDb.seed(path, { ...fakeDb.read<Record<string, unknown>>(path)!, buildings: scenario.buildings, citizens: [], money: 10_000_000, lastTickAt: Date.now() })
    const occupyMs: number[] = []
    for (const id of scenario.residentialIds.slice(0, Math.round(scenario.residentialIds.length * 0.6))) {
      const building = scenario.buildings.find((item) => item.id === id)!
      const start = performance.now()
      await postAction(user.authorization, { type: "OCCUPY", x: building.x, z: building.z })
      occupyMs.push(performance.now() - start)
      fakeDb.log.splice(0)
    }

    const serverStart = performance.now()
    const res = await postAction(user.authorization, { type: "SYNC_TIME_STAGE" })
    const serverMs = Math.round(performance.now() - serverStart)
    const text = JSON.stringify(res.body)
    const state = (JSON.parse(text) as { state: CityState }).state
    const city = (await getCity(user.authorization)).body.city
    const buildings = state.buildings
    // Força rotas de trabalho e de volta para casa existirem (dia e noite).
    const toWork = state.citizens.map((citizen) => ({ ...citizen, workState: "TO_WORK" as const }))
    const toHome = state.citizens.map((citizen) => ({ ...citizen, workState: "AT_WORK" as const }))
    const base = generateTerrain(city.seed)

    results.push({
      size,
      buildings: buildings.length,
      citizens: state.citizens.length,
      responseKB: Math.round(text.length / 1024),
      serverActionMs: serverMs,
      occupyLast10Ms: Math.round(occupyMs.slice(-10).reduce((a, b) => a + b, 0) / Math.min(10, occupyMs.length)),
      "JSON.parse": time(() => JSON.parse(text)),
      generateTerrain: time(() => generateTerrain(city.seed)),
      applyOccupancy: time(() => applyOccupancy(base, buildings)),
      createRoadSet: time(() => createRoadSet(buildings)),
      findSpawnPoints: time(() => findSpawnPoints(buildings)),
      findVacantConnectedHouses: time(() => findVacantConnectedHouses(buildings)),
      findWorkTripRoutes: time(() => findWorkTripRoutes(buildings, toWork), 5),
      findReturnTripRoutes: time(() => findReturnTripRoutes(buildings, toHome), 5),
      workRoutes: findWorkTripRoutes(buildings, toWork).length,
      // Sprint 00.2: desde o cache de malha (P5) as linhas acima medem o caso
      // comum (malha inalterada entre respostas). As de baixo medem o pior
      // caso — malha nova a cada chamada (via construída/demolida/fechada).
      // Em versões sem cache as duas são equivalentes.
      findWorkTripRoutes_malhaNova: time(() => {
        clearNetwork()
        findWorkTripRoutes(buildings, toWork)
      }, 5),
      findReturnTripRoutes_malhaNova: time(() => {
        clearNetwork()
        findReturnTripRoutes(buildings, toHome)
      }, 5),
      deriveState: time(() => deriveState(buildings, state.money, state.policy, Date.now()), 5),
    })
  }
  writeFileSync(process.env.PERF_BENCH_OUT ?? "/tmp/perf-derive.json", JSON.stringify(results, null, 2))
  console.table(results)
}, 10 * 60 * 1000)
