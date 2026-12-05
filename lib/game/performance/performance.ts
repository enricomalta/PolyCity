"use client"

import {
  type CityStateSummary,
  describeCityStateChange,
  PerformanceTracker,
  type RendererSample,
  type TrackerSnapshot,
} from "./tracker"

// Fachada do monitor de desempenho usada pelo DevTools (F3) e pela cena.
// Sprint 00.2: o cálculo vive em ./tracker.ts (testável); aqui ficam só as
// fontes do navegador (Long Task API, memória, recursos, visibilidade).
//
// Custo: cada quadro faz O(1) (grava instante/intervalo num buffer). O
// snapshot (percentis, histórico) só é calculado a cada 250 ms e só
// enquanto o painel está aberto (há assinantes). Nenhum render extra da cena.

export interface PerformanceSnapshot {
  tracker: TrackerSnapshot | null

  jsHeapUsed: number | null
  jsHeapTotal: number | null
  jsHeapLimit: number | null
  jsHeapPeak: number | null

  resources: {
    total: number
    scripts: number
    images: number
    fetches: number

    scriptTime: number
    imageTime: number
    fetchTime: number
  }

  navigationTime: number

  timestamp: number
}

type Listener = () => void

export const PUBLISH_INTERVAL_MS = 250

const EMPTY_SNAPSHOT: PerformanceSnapshot = {
  tracker: null,
  jsHeapUsed: null,
  jsHeapTotal: null,
  jsHeapLimit: null,
  jsHeapPeak: null,
  resources: {
    total: 0,
    scripts: 0,
    images: 0,
    fetches: 0,
    scriptTime: 0,
    imageTime: 0,
    fetchTime: 0,
  },
  navigationTime: 0,
  timestamp: 0,
}

let snapshot: PerformanceSnapshot = EMPTY_SNAPSHOT
const listeners = new Set<Listener>()

let tracker: PerformanceTracker | null = null
let started = false
let publishTimer: number | null = null
let resourceBaseline = 0
let heapPeak: number | null = null
let lastStateSummary: CityStateSummary | null = null

function getTracker() {
  tracker ??= new PerformanceTracker({
    now: () => performance.now(),
    isHidden: () => typeof document !== "undefined" && document.visibilityState === "hidden",
  })
  return tracker
}

function notify() {
  for (const listener of listeners) listener()
}

function getMemoryStats() {
  const memory = (
    performance as Performance & {
      memory?: {
        usedJSHeapSize: number
        totalJSHeapSize: number
        jsHeapSizeLimit: number
      }
    }
  ).memory

  if (!memory) {
    return { jsHeapUsed: null, jsHeapTotal: null, jsHeapLimit: null }
  }

  return {
    jsHeapUsed: memory.usedJSHeapSize,
    jsHeapTotal: memory.totalJSHeapSize,
    jsHeapLimit: memory.jsHeapSizeLimit,
  }
}

function getResourceStats() {
  const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[]
  const stats = { ...EMPTY_SNAPSHOT.resources }

  for (const entry of entries) {
    if (entry.startTime < resourceBaseline) continue
    stats.total++
    const type = entry.initiatorType.toLowerCase()
    if (type === "script") {
      stats.scripts++
      stats.scriptTime += entry.duration
    } else if (type === "img" || type === "image") {
      stats.images++
      stats.imageTime += entry.duration
    } else if (type === "fetch" || type === "xmlhttprequest") {
      stats.fetches++
      stats.fetchTime += entry.duration
    }
  }

  return stats
}

function getNavigationTime() {
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined
  return navigation?.duration ?? 0
}

function publish() {
  const memory = getMemoryStats()
  if (memory.jsHeapUsed !== null) heapPeak = Math.max(heapPeak ?? 0, memory.jsHeapUsed)
  snapshot = {
    tracker: getTracker().snapshot(),
    ...memory,
    jsHeapPeak: heapPeak,
    resources: getResourceStats(),
    navigationTime: getNavigationTime(),
    timestamp: performance.now(),
  }
  notify()
}

function startLongTaskObserver() {
  if (typeof PerformanceObserver === "undefined") return
  try {
    if (!PerformanceObserver.supportedEntryTypes.includes("longtask")) return
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        getTracker().recordLongTask(entry.startTime, entry.duration)
      }
    })
    observer.observe({ type: "longtask", buffered: true })
  } catch {
    // Long Task API não existe em todos os navegadores (ex.: Safari).
  }
}

export function startPerformanceMonitor() {
  if (started || typeof window === "undefined") return
  started = true
  resourceBaseline = performance.now()
  getTracker()
  startLongTaskObserver()
  // Períodos com a aba oculta são suspensões da renderização (o navegador
  // para o requestAnimationFrame), não quadros nem congelamentos do jogo.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") getTracker().markHidden()
    else getTracker().markVisible()
  })
  window.addEventListener("pagehide", () => getTracker().markHidden())
  window.addEventListener("pageshow", () => {
    if (document.visibilityState !== "hidden") getTracker().markVisible()
  })
}

function ensurePublishing() {
  if (publishTimer !== null || typeof window === "undefined") return
  publishTimer = window.setInterval(publish, PUBLISH_INTERVAL_MS)
  publish()
}

function stopPublishing() {
  if (publishTimer === null) return
  window.clearInterval(publishTimer)
  publishTimer = null
}

// Chamado pela cena uma vez por quadro com os totais do quadro anterior.
export function recordFrame(renderer: RendererSample | null) {
  if (!started) startPerformanceMonitor()
  getTracker().recordFrame(renderer)
}

// Chamado pela cena a cada novo estado da cidade (resposta da API).
export function recordCityStateUpdate(summary: CityStateSummary) {
  getTracker().recordStateUpdate(describeCityStateChange(lastStateSummary, summary))
  lastStateSummary = summary
}

export function subscribePerformance(listener: Listener) {
  listeners.add(listener)
  ensurePublishing()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) stopPublishing()
  }
}

export function getPerformanceSnapshot() {
  return snapshot
}

export function getServerPerformanceSnapshot() {
  return EMPTY_SNAPSHOT
}

export function resetPerformanceStats() {
  if (typeof performance === "undefined") return
  getTracker().reset()
  resourceBaseline = performance.now()
  heapPeak = null
  publish()
}

export function formatBytes(bytes: number | null) {
  if (bytes === null || !Number.isFinite(bytes)) return "—"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// `null` = sem amostras (exibido como "—", nunca como 0).
export function formatMs(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—"
  return `${value.toFixed(1)} ms`
}

export function formatCount(value: number | null, digits = 0) {
  if (value === null || !Number.isFinite(value)) return "—"
  return value.toLocaleString("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: digits })
}
