// Medidor de desempenho do PolyCity em navegador real (Chromium + Playwright).
//
// Mede o jogo de produção (`next start`) com a API REAL servida por
// tests/perf/api-harness.perf.ts. Registra, numa linha do tempo única:
//   - intervalo entre quadros (requestAnimationFrame);
//   - Long Tasks (PerformanceObserver);
//   - compilação/link de shaders (WebGL instrumentado);
//   - commits do React por renderer (react-dom × react-three-fiber);
//   - respostas da API (tamanho e momento);
//   - perfil de CPU (CDP), incluindo (garbage collector).
//
// Variáveis: PERF_BASE_URL, PERF_API_URL, PERF_DURATION_S, PERF_WARMUP_S,
// PERF_LABEL, PERF_OUT, PERF_CHROMIUM (executável opcional), PERF_VIEWPORT=1280x720,
// PERF_NULL_DRAW=1 (isola o custo de CPU; ver comentário abaixo).
import { chromium } from "@playwright/test"
import { writeFileSync } from "node:fs"

const baseUrl = process.env.PERF_BASE_URL ?? "http://127.0.0.1:3100"
const apiUrl = process.env.PERF_API_URL ?? "http://127.0.0.1:3290"
const durationS = Number(process.env.PERF_DURATION_S ?? 90)
const warmupS = Number(process.env.PERF_WARMUP_S ?? 8)
const label = process.env.PERF_LABEL ?? "run"
const out = process.env.PERF_OUT ?? `/tmp/perf-${label}.json`
const [vw, vh] = (process.env.PERF_VIEWPORT ?? "1280x720").split("x").map(Number)
const executablePath = process.env.PERF_CHROMIUM || undefined
// "Null draw": torna no-op apenas as chamadas de desenho (rasterização), para
// medir o custo de CPU sem a GPU por software dominar. Shaders continuam
// sendo compilados/linkados de verdade; React e three.js rodam inteiros.
const nullDraw = process.env.PERF_NULL_DRAW === "1"

const instrumentation = (options) => {
  const P = {
    frames: [],
    longtasks: [],
    gl: [],
    glCalls: { draw: 0, uniformMatrix4fv: 0, uniformOther: 0 },
    commits: [],
    api: [],
    heap: [],
  }
  window.__perf = P
  localStorage.setItem("polycity:guest", JSON.stringify({ id: "guest", email: "guest@polycity.local", displayName: "Ensaio", photoURL: null }))

  for (const Ctx of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!Ctx) continue
    const proto = Ctx.prototype
    for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements", "blitFramebuffer"]) {
      const original = proto[name]
      if (!original) continue
      const isDraw = name !== "blitFramebuffer"
      proto[name] = function (...args) {
        if (isDraw) P.glCalls.draw += 1
        if (options.nullDraw) return undefined
        return original.apply(this, args)
      }
    }
    for (const name of Object.getOwnPropertyNames(proto).filter((key) => key.startsWith("uniform") && typeof proto[key] === "function")) {
      const original = proto[name]
      const counter = name === "uniformMatrix4fv" ? "uniformMatrix4fv" : "uniformOther"
      proto[name] = function (...args) {
        P.glCalls[counter] += 1
        return original.apply(this, args)
      }
    }
    for (const name of ["compileShader", "linkProgram", "getProgramParameter", "getShaderParameter", "getProgramInfoLog", "useProgram"]) {
      const original = proto[name]
      proto[name] = function (...args) {
        const start = performance.now()
        const result = original.apply(this, args)
        const ms = performance.now() - start
        if (name === "compileShader" || name === "linkProgram" || ms > 0.5) P.gl.push([name, start, ms])
        return result
      }
    }
  }

  let last = performance.now()
  const loop = (t) => {
    P.frames.push([t, t - last])
    last = t
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) P.longtasks.push([entry.startTime, entry.duration])
    }).observe({ type: "longtask", buffered: true })
  } catch {
    // sem Long Task API
  }

  // Gancho mínimo de DevTools: conta commits por renderer (1 = react-dom,
  // 2 = react-three-fiber, na ordem de injeção).
  let nextId = 0
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject(renderer) {
      nextId += 1
      this.renderers.set(nextId, renderer)
      return nextId
    },
    onCommitFiberRoot(id, root) {
      P.commits.push([id, performance.now()])
      // react-three-fiber usa o store (zustand) como container da raiz.
      const container = root?.containerInfo
      if (!P.store && container && typeof container.getState === "function" && container.getState().scene) P.store = container
    },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onScheduleFiberRoot() {},
    checkDCE() {},
    isDisabled: false,
  }

  const originalFetch = window.fetch
  window.fetch = async function (input, init) {
    const url = String(input?.url ?? input)
    const start = performance.now()
    const response = await originalFetch.call(this, input, init)
    if (url.includes("/api/")) {
      let action = null
      try {
        action = init?.body ? JSON.parse(String(init.body)).type ?? null : null
      } catch {
        action = "?"
      }
      const headersAt = performance.now()
      response
        .clone()
        .text()
        .then((text) => P.api.push({ url, action, start, headersAt, end: performance.now(), bytes: text.length }))
    }
    return response
  }

  setInterval(() => {
    const memory = performance.memory
    if (memory) P.heap.push([performance.now(), memory.usedJSHeapSize])
  }, 500)
}

const browser = await chromium.launch({
  executablePath,
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-precise-memory-info"],
})
const context = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 })
const page = await context.newPage()
const consoleErrors = []
page.on("console", (message) => {
  if (message.type() === "error" || message.type() === "warning") consoleErrors.push(`${message.type()}: ${message.text().slice(0, 300)}`)
})
page.on("pageerror", (error) => consoleErrors.push(`pageerror: ${String(error).slice(0, 300)}`))

await page.addInitScript(instrumentation, { nullDraw })
await page.route("**/api/**", async (route) => {
  const original = new URL(route.request().url())
  // Uma nova tentativa em ECONNRESET (corrida de keep-alive do servidor Node).
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await route.fetch({ url: `${apiUrl}${original.pathname}${original.search}` })
      await route.fulfill({ response })
      return
    } catch (error) {
      const message = String(error)
      if (message.includes("disposed") || message.includes("closed")) return
      if (!message.includes("ECONNRESET") || attempt === 1) throw error
    }
  }
})

await page.goto(`${baseUrl}/game`, { waitUntil: "domcontentloaded" })
await page.locator("canvas").first().waitFor({ state: "visible", timeout: 90_000 })
await page.waitForTimeout(warmupS * 1000)

const cdp = await context.newCDPSession(page)
await cdp.send("Performance.enable")
await cdp.send("Profiler.enable")
await cdp.send("Profiler.setSamplingInterval", { interval: 1000 })
const metricsBefore = (await cdp.send("Performance.getMetrics")).metrics
const [t0, calls0] = await page.evaluate(() => [performance.now(), { ...window.__perf.glCalls }])
await cdp.send("Profiler.start")
await page.waitForTimeout(durationS * 1000)
const { profile } = await cdp.send("Profiler.stop")
const [t1, calls1] = await page.evaluate(() => [performance.now(), { ...window.__perf.glCalls }])
const metricsAfter = (await cdp.send("Performance.getMetrics")).metrics
// Censo da cena three.js: de onde vêm os draw calls (por grupo de topo da
// cena, por geometria e por material) e estado do renderer.
const census = await page.evaluate(() => {
  const store = window.__perf.store
  if (!store) return null
  const { scene, gl } = store.getState()
  const result = { meshes: 0, visibleMeshes: 0, castShadow: 0, instanced: 0, lights: {}, geometries: new Set(), materials: new Set(), byGeometry: {}, byMaterial: {}, topLevel: [] }
  const countMeshes = (root) => {
    let meshes = 0
    root.traverseVisible((object) => {
      if (object.isMesh) meshes += 1
    })
    return meshes
  }
  scene.traverse((object) => {
    if (object.isLight) result.lights[object.type] = (result.lights[object.type] ?? 0) + 1
    if (!object.isMesh) return
    result.meshes += 1
    let visible = true
    for (let node = object; node; node = node.parent) if (!node.visible) visible = false
    if (!visible) return
    result.visibleMeshes += 1
    if (object.castShadow) result.castShadow += 1
    if (object.isInstancedMesh) result.instanced += 1
    result.geometries.add(object.geometry.uuid)
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      result.materials.add(material.uuid)
      result.byMaterial[material.type] = (result.byMaterial[material.type] ?? 0) + 1
    }
    result.byGeometry[object.geometry.type] = (result.byGeometry[object.geometry.type] ?? 0) + 1
  })
  for (const child of scene.children) {
    const meshes = countMeshes(child)
    if (meshes > 0) result.topLevel.push({ type: child.type, children: child.children.length, meshes, pos: [child.position.x, child.position.z].map((n) => Math.round(n)) })
  }
  result.topLevel.sort((a, b) => b.meshes - a.meshes)
  result.topLevel = result.topLevel.slice(0, 12)
  result.geometries = result.geometries.size
  result.materials = result.materials.size
  result.renderer = {
    programs: gl.info.programs?.length ?? null,
    geometriesInMemory: gl.info.memory.geometries,
    textures: gl.info.memory.textures,
    lastCalls: gl.info.render.calls,
    lastTriangles: gl.info.render.triangles,
    shadowMap: { enabled: gl.shadowMap.enabled, type: gl.shadowMap.type },
    pixelRatio: gl.getPixelRatio(),
  }
  return result
})
const raw = await page.evaluate(() => {
  const copy = { ...window.__perf }
  delete copy.store
  return copy
})
const hud = await page.evaluate(() => document.body.innerText.slice(0, 400))
// Ações do servidor em L levam > 1 s: descarta rotas em voo antes de fechar.
await page.unrouteAll({ behavior: "ignoreErrors" })
await browser.close()

// ---------------------------------------------------------------------------
// Análise
// ---------------------------------------------------------------------------
const inWindow = (t) => t >= t0 && t <= t1
const frames = raw.frames.filter(([t]) => inWindow(t))
const gaps = frames.map(([, gap]) => gap)
const sorted = [...gaps].sort((a, b) => a - b)
const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length * p) / 100))] ?? 0
const longtasks = raw.longtasks.filter(([t]) => inWindow(t))
const gl = raw.gl.filter(([, t]) => inWindow(t))
const glBy = {}
for (const [name, , ms] of gl) {
  glBy[name] ??= { count: 0, ms: 0 }
  glBy[name].count += 1
  glBy[name].ms += ms
}
const api = raw.api.filter((entry) => inWindow(entry.end))
const apiBy = {}
for (const entry of api) {
  const key = entry.action ?? entry.url.replace(/^https?:\/\/[^/]+/, "")
  apiBy[key] ??= { count: 0, bytes: 0 }
  apiBy[key].count += 1
  apiBy[key].bytes += entry.bytes
}
const commits = raw.commits.filter(([, t]) => inWindow(t))
const commitsBy = {}
for (const [id] of commits) commitsBy[id] = (commitsBy[id] ?? 0) + 1

// Correlação: para cada pausa > 250 ms (o "0 FPS" do contador), o que aconteceu
// dentro dela (e até 50 ms antes)?
const stalls = frames
  .filter(([, gap]) => gap > 250)
  .map(([end, gap]) => {
    const start = end - gap
    const within = (t) => t >= start - 50 && t <= end
    const glIn = gl.filter(([, t]) => within(t))
    return {
      atS: Math.round((start - t0) / 100) / 10,
      gapMs: Math.round(gap),
      apiResponses: api.filter((entry) => within(entry.end)).map((entry) => `${entry.action ?? "GET"}(${Math.round(entry.bytes / 1024)}KB)`),
      shaderLinks: glIn.filter(([name]) => name === "linkProgram").length,
      shaderMs: Math.round(glIn.reduce((sum, [, , ms]) => sum + ms, 0)),
      commits: commits.filter(([, t]) => within(t)).length,
      longTaskMs: Math.round(longtasks.filter(([t, d]) => t + d >= start - 50 && t <= end).reduce((sum, [, d]) => sum + d, 0)),
    }
  })

// Perfil de CPU: tempo próprio por função (top) e categorias especiais.
const nodeById = new Map(profile.nodes.map((node) => [node.id, node]))
const selfTime = new Map()
const intervals = profile.timeDeltas
for (let i = 0; i < profile.samples.length; i += 1) {
  const node = nodeById.get(profile.samples[i])
  const frame = node.callFrame
  const url = frame.url ? frame.url.replace(/^https?:\/\/[^/]+/, "") : ""
  const key = `${frame.functionName || "(anon)"} ${url}:${frame.lineNumber + 1}:${frame.columnNumber + 1}`
  selfTime.set(key, (selfTime.get(key) ?? 0) + (intervals[i] ?? 0) / 1000)
}
// Mesmo perfil, restrito às janelas das pausas (> 250 ms). O relógio do
// perfil (µs monotônicos) é alinhado a performance.now() pelo início.
const stallWindows = frames.filter(([, gap]) => gap > 250).map(([end, gap]) => [end - gap, end])
const stallSelf = new Map()
let sampleTime = 0
for (let i = 0; i < profile.samples.length; i += 1) {
  sampleTime += (intervals[i] ?? 0) / 1000
  const at = t0 + sampleTime
  if (!stallWindows.some(([start, end]) => at >= start && at <= end)) continue
  const frame = nodeById.get(profile.samples[i]).callFrame
  const url = frame.url ? frame.url.replace(/^https?:\/\/[^/]+/, "") : ""
  const key = `${frame.functionName || "(anon)"} ${url}:${frame.lineNumber + 1}:${frame.columnNumber + 1}`
  stallSelf.set(key, (stallSelf.get(key) ?? 0) + (intervals[i] ?? 0) / 1000)
}
const stallProfile = [...stallSelf.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([key, ms]) => [key, Math.round(ms)])
const totalProfileMs = [...selfTime.values()].reduce((a, b) => a + b, 0)
const special = {}
for (const [key, ms] of selfTime) {
  const name = key.split(" ")[0]
  if (name.startsWith("(")) special[name] = Math.round((special[name] ?? 0) + ms)
}
const byChunk = {}
for (const [key, ms] of selfTime) {
  const match = key.match(/ (\/_next\/static\/chunks\/[^:]+)/)
  const chunk = match ? match[1] : key.startsWith("(") ? key.split(" ")[0] : "outros"
  byChunk[chunk] = (byChunk[chunk] ?? 0) + ms
}
const topFunctions = [...selfTime.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([key, ms]) => [key, Math.round(ms)])

const metric = (list, name) => list.find((entry) => entry.name === name)?.value ?? 0
const heap = raw.heap.filter(([t]) => inWindow(t)).map(([, value]) => value)
let heapDrops = 0
let reclaimed = 0
for (let i = 1; i < heap.length; i += 1) {
  if (heap[i] < heap[i - 1]) {
    heapDrops += 1
    reclaimed += heap[i - 1] - heap[i]
  }
}

// Linha do tempo por segundo: quadros e maior intervalo; marca respostas
// SYNC_TIME_STAGE (troca dia/noite) e relinks de shader.
const timeline = []
for (let second = 0; second < Math.ceil((t1 - t0) / 1000); second += 1) {
  const start = t0 + second * 1000
  const end = start + 1000
  const inSecond = frames.filter(([t]) => t >= start && t < end)
  timeline.push({
    s: second,
    frames: inSecond.length,
    maxGap: Math.round(Math.max(0, ...inSecond.map(([, gap]) => gap))),
    links: gl.filter(([name, t]) => name === "linkProgram" && t >= start && t < end).length,
    stage: api.some((entry) => entry.action === "SYNC_TIME_STAGE" && entry.end >= start && entry.end < end) ? "SYNC" : undefined,
  })
}
const elapsedS = (t1 - t0) / 1000
const summary = {
  label,
  nullDraw,
  elapsedS: Math.round(elapsedS),
  viewport: `${vw}x${vh}`,
  frames: frames.length,
  fpsAvg: Math.round((frames.length / elapsedS) * 10) / 10,
  frameMs: { p50: Math.round(pct(50)), p95: Math.round(pct(95)), p99: Math.round(pct(99)), max: Math.round(sorted[sorted.length - 1] ?? 0) },
  gaps: { over100: gaps.filter((g) => g > 100).length, over250: gaps.filter((g) => g > 250).length, over500: gaps.filter((g) => g > 500).length, over1000: gaps.filter((g) => g > 1000).length },
  longTasks: { count: longtasks.length, totalMs: Math.round(longtasks.reduce((s, [, d]) => s + d, 0)), maxMs: Math.round(Math.max(0, ...longtasks.map(([, d]) => d))) },
  perFrame: Object.fromEntries(Object.keys(calls1).map((key) => [key, Math.round((calls1[key] - calls0[key]) / Math.max(1, frames.length))])),
  webgl: Object.fromEntries(Object.entries(glBy).map(([k, v]) => [k, { count: v.count, ms: Math.round(v.ms) }])),
  reactCommits: commitsBy,
  api: apiBy,
  apiResponses: api.length,
  cdp: {
    scriptS: Math.round((metric(metricsAfter, "ScriptDuration") - metric(metricsBefore, "ScriptDuration")) * 10) / 10,
    taskS: Math.round((metric(metricsAfter, "TaskDuration") - metric(metricsBefore, "TaskDuration")) * 10) / 10,
    jsHeapMB: Math.round(metric(metricsAfter, "JSHeapUsedSize") / 1048576),
  },
  heap: { samples: heap.length, minMB: Math.round(Math.min(...heap) / 1048576), maxMB: Math.round(Math.max(...heap) / 1048576), drops: heapDrops, reclaimedMB: Math.round(reclaimed / 1048576) },
  profile: { totalMs: Math.round(totalProfileMs), stallProfile, special, byChunk: Object.fromEntries(Object.entries(byChunk).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => [k, Math.round(v)])), topFunctions },
  stalls,
  census,
  timeline,
  hud: hud.replace(/\s+/g, " ").slice(0, 200),
  consoleErrors: consoleErrors.slice(0, 15),
}
writeFileSync(out, JSON.stringify(summary, null, 2))
console.log(JSON.stringify({ ...summary, profile: { ...summary.profile, topFunctions: summary.profile.topFunctions.slice(0, 8) }, stalls: summary.stalls.slice(0, 12) }, null, 1))
