// Perfil de CPU (node:inspector, no próprio processo) das ações reais do
// servidor numa cidade grande. Mostra onde vai o tempo de OCCUPY/ARRIVE_WORK:
// tempo próprio e tempo total por função de lib/game e app/api.
//
// Uso: [PERF_SIZE=L] pnpm exec vitest run --config tests/perf/vitest.perf.config.ts server-profile
import { Session } from "node:inspector/promises"
import { writeFileSync } from "node:fs"
import { it } from "vitest"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { createCity, postAction } from "../support/api"
import { buildScenario, type ScenarioSize } from "./scenario"

type ProfileNode = { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] }
type Profile = { nodes: ProfileNode[]; samples: number[]; timeDeltas: number[] }

it("perfil das ações do servidor", async () => {
  const size = (process.env.PERF_SIZE ?? "L") as ScenarioSize
  const user = registerTestUser(`profile-${size}`)
  await createCity(user.authorization)
  const path = `cities/${user.uid}`
  const scenario = buildScenario(size)
  fakeDb.seed(path, { ...fakeDb.read<Record<string, unknown>>(path)!, buildings: scenario.buildings, citizens: [], money: 10_000_000, lastTickAt: Date.now() })
  const houses = scenario.residentialIds.map((id) => scenario.buildings.find((item) => item.id === id)!)
  const warm = Math.round(houses.length * 0.6)
  for (const house of houses.slice(0, warm)) {
    await postAction(user.authorization, { type: "OCCUPY", x: house.x, z: house.z })
    fakeDb.log.splice(0)
  }

  const session = new Session()
  session.connect()
  await session.post("Profiler.enable")
  await session.post("Profiler.setSamplingInterval", { interval: 200 })
  await session.post("Profiler.start")
  const timings: number[] = []
  for (const house of houses.slice(warm, warm + 8)) {
    const start = performance.now()
    await postAction(user.authorization, { type: "OCCUPY", x: house.x, z: house.z })
    timings.push(Math.round(performance.now() - start))
    fakeDb.log.splice(0)
  }
  const { profile } = (await session.post("Profiler.stop")) as { profile: Profile }
  session.disconnect()

  const byId = new Map(profile.nodes.map((node) => [node.id, node]))
  const parent = new Map<number, number>()
  for (const node of profile.nodes) for (const child of node.children ?? []) parent.set(child, node.id)
  const label = (node: ProfileNode) => {
    const url = node.callFrame.url.replace(/^.*PolyCity\//, "").replace(/\?.*$/, "")
    return `${node.callFrame.functionName || "(anon)"} ${url}:${node.callFrame.lineNumber + 1}`
  }
  const self = new Map<string, number>()
  const total = new Map<string, number>()
  let all = 0
  profile.samples.forEach((id, index) => {
    const ms = (profile.timeDeltas[index] ?? 0) / 1000
    all += ms
    self.set(label(byId.get(id)!), (self.get(label(byId.get(id)!)) ?? 0) + ms)
    const seen = new Set<string>()
    for (let current: number | undefined = id; current !== undefined; current = parent.get(current)) {
      const key = label(byId.get(current)!)
      if (seen.has(key)) continue
      seen.add(key)
      total.set(key, (total.get(key) ?? 0) + ms)
    }
  })
  const top = (map: Map<string, number>, filter: (key: string) => boolean, count: number) =>
    [...map.entries()].filter(([key]) => filter(key)).sort((a, b) => b[1] - a[1]).slice(0, count).map(([key, ms]) => [key, Math.round(ms)])
  const result = {
    size,
    buildings: scenario.buildings.length,
    occupyMs: timings,
    profiledMs: Math.round(all),
    selfTop: top(self, () => true, 25),
    totalAppTop: top(total, (key) => /lib\/game|app\/api|lib\/api|tests\/support/.test(key), 30),
  }
  writeFileSync(process.env.PERF_PROFILE_OUT ?? `/tmp/perf-server-profile-${size}.json`, JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result, null, 1))
}, 15 * 60 * 1000)
