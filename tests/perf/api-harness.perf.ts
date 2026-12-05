// Ensaio de desempenho: servidor HTTP local que executa os Route Handlers
// REAIS (app/api) e lib/game/server.ts REAL, com o firebase-admin substituído
// pelo Firestore/Auth em memória dos testes de integração. Nada sai da
// máquina; nenhum projeto Firebase é usado.
//
// Uso (ver tests/perf/README.md):
//   PERF_SIZE=M PERF_GAME_MINUTE=1070 PERF_DURATION_S=120 PERF_API_PORT=3290 \
//     pnpm exec vitest run --config tests/perf/vitest.perf.config.ts
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { appendFileSync, writeFileSync } from "node:fs"
import { it } from "vitest"
import { GET as getCityRoute } from "@/app/api/cities/[cityId]/route"
import { POST as actionRoute } from "@/app/api/cities/[cityId]/actions/route"
import { GET as getProfileRoute } from "@/app/api/profile/route"
import { DEFAULT_GAME_CLOCK_CONFIG } from "@/lib/game/clock"
import { fakeDb, registerTestUser } from "../support/firebaseAdminFake"
import { createCity, postAction } from "../support/api"
import { buildScenario, type ScenarioSize } from "./scenario"

const size = (process.env.PERF_SIZE ?? "M") as ScenarioSize
const port = Number(process.env.PERF_API_PORT ?? 3290)
const durationS = Number(process.env.PERF_DURATION_S ?? 120)
// Minuto do dia em que a cidade está quando o servidor sobe (1 s real = 1 min de jogo).
const gameMinute = Number(process.env.PERF_GAME_MINUTE ?? 600)
const occupiedRatio = Number(process.env.PERF_OCCUPIED ?? 0.6)
const logFile = process.env.PERF_API_LOG ?? "/tmp/perf-api.jsonl"

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString("utf8")
}

it(`serve a API real com uma cidade ${size}`, async () => {
  const user = registerTestUser("perf-user")
  const created = await createCity(user.authorization, { name: "Cidade Ensaio", economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" })
  if (created.status !== 200 && created.status !== 201) throw new Error(`createCity falhou: ${created.status}`)

  const path = `cities/${user.uid}`
  const scenario = buildScenario(size)
  const now = Date.now()
  const doc = fakeDb.read<Record<string, unknown>>(path)!
  // Dia, com caixa alto para que nenhuma ação seja recusada por dinheiro.
  fakeDb.seed(path, { ...doc, buildings: scenario.buildings, citizens: [], money: 10_000_000, clockStartedAt: now - (12 * 60 - DEFAULT_GAME_CLOCK_CONFIG.initialGameMinute) * 1000, lastTickAt: now, timeStage: 1 })

  // Ocupação inicial pelas ações reais (cria famílias e empregos).
  const toOccupy = scenario.residentialIds.slice(0, Math.round(scenario.residentialIds.length * occupiedRatio))
  let occupied = 0
  for (const id of toOccupy) {
    const building = scenario.buildings.find((item) => item.id === id)!
    const res = await postAction(user.authorization, { type: "OCCUPY", x: building.x, z: building.z })
    if (res.body.success) occupied += 1
    fakeDb.log.splice(0)
  }

  // Posiciona o relógio no minuto pedido, mantendo o estágio coerente.
  const after = fakeDb.read<Record<string, unknown>>(path)!
  const startedAt = Date.now() - (gameMinute - DEFAULT_GAME_CLOCK_CONFIG.initialGameMinute) * 1000
  const stage = gameMinute >= 6 * 60 && gameMinute < 18 * 60 ? 1 : 0
  fakeDb.seed(path, { ...after, clockStartedAt: startedAt, lastTickAt: Date.now(), timeStage: stage })

  const final = fakeDb.read<{ buildings: unknown[]; citizens: unknown[] }>(path)!
  const summary = { size, buildings: final.buildings.length, citizens: final.citizens.length, residential: scenario.residentialIds.length, occupied, gameMinute, port }
  writeFileSync(logFile, `${JSON.stringify({ kind: "ready", ...summary })}\n`)
  console.log(`[perf-api] pronto ${JSON.stringify(summary)}`)

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const started = performance.now()
    const url = new URL(req.url ?? "/", "http://perf.local")
    const body = req.method === "POST" ? await readBody(req) : undefined
    const headers = { authorization: user.authorization, "content-type": "application/json" }
    let response: Response
    let actionType: string | null = null
    if (url.pathname === "/api/profile") {
      response = await getProfileRoute(new Request(url, { headers }))
    } else if (/^\/api\/cities\/[^/]+\/actions$/.test(url.pathname) && req.method === "POST") {
      try { actionType = (JSON.parse(body ?? "{}") as { type?: string }).type ?? null } catch { actionType = "?" }
      response = await actionRoute(new Request(url, { method: "POST", headers, body }))
    } else if (/^\/api\/cities\/[^/]+$/.test(url.pathname) && req.method === "GET") {
      response = await getCityRoute(new Request(url, { headers }))
    } else {
      res.writeHead(404).end()
      return
    }
    const text = await response.text()
    const ms = performance.now() - started
    // O fakeDb guarda um structuredClone de cada escrita para asserções de
    // teste; num servidor de longa duração isso só acumula memória.
    fakeDb.log.splice(0)
    appendFileSync(logFile, `${JSON.stringify({ kind: "req", t: Date.now(), path: url.pathname, action: actionType, status: response.status, ms: Math.round(ms * 10) / 10, bytes: text.length })}\n`)
    res.writeHead(response.status, { "content-type": "application/json" }).end(text)
  }
  const server = createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      console.error("[perf-api] erro", error)
      res.writeHead(500).end()
    })
  })
  // Ações em cidades grandes bloqueiam o loop por > 1 s; evita que o
  // keep-alive padrão (5 s) feche sockets que o cliente está reutilizando.
  server.keepAliveTimeout = 120_000
  await new Promise<void>((resolve) => {
    server.listen(port, "127.0.0.1", resolve)
  })
  await new Promise<void>((resolve) => {
    setTimeout(resolve, durationS * 1000)
  })
  await new Promise<void>((resolve) => {
    server.close(() => resolve())
  })
}, 60 * 60 * 1000)
