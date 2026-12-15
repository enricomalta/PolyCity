import type { InvariantSubject } from "./invariants"
import type { SandboxView } from "./server/engine"

// ---------------------------------------------------------------------------
// FONTE ATIVA do jogo (Sprint 02.1 — integração do cenário com o jogo).
//
// Um único ponto decide o que o jogo mostra e para onde vão as ações:
//   - nenhum cenário ativo → cidade OFICIAL (comportamento de sempre);
//   - cenário ativo        → o CENÁRIO EXPERIMENTAL selecionado no F4.
//
// GameProvider (hooks/useGame.tsx) expõe `city`/`state` desta fonte para HUD,
// CityScene, TrafficSystem, TileInspector e Gabinete; o relógio do jogo
// (`sourceNow`) e o relógio visual (lib/debug/visualClock.ts) usam o instante
// VIRTUAL do cenário. O F4 (useDebugTools) só lê/escreve este store: fechar o
// painel não descarrega o cenário.
//
// Escopo: por ABA. O id do cenário ativo fica em sessionStorage (sobrevive ao
// F5 da mesma aba; outras abas continuam na cidade oficial até escolherem).
// Nada aqui grava na cidade oficial: o store é só memória do navegador.
// ---------------------------------------------------------------------------

export interface ActiveScenario {
  id: string
  view: SandboxView
  /** Instante (relógio deste navegador) em que a visão chegou. */
  receivedAt: number
}

export const ACTIVE_SCENARIO_STORAGE_KEY = "polycity.activeScenario"

let active: ActiveScenario | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function persist(id: string | null) {
  try {
    if (typeof window === "undefined") return
    if (id) window.sessionStorage.setItem(ACTIVE_SCENARIO_STORAGE_KEY, id)
    else window.sessionStorage.removeItem(ACTIVE_SCENARIO_STORAGE_KEY)
  } catch {
    // armazenamento indisponível: o cenário continua ativo só nesta sessão
  }
}

export function getActiveScenario(): ActiveScenario | null {
  return active
}

export function getServerActiveScenario(): ActiveScenario | null {
  return null
}

export function subscribeActiveScenario(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Seleção EXPLÍCITA (F4): o jogo inteiro passa a usar este cenário. */
export function activateScenario(view: SandboxView, receivedAt: number = Date.now()) {
  active = { id: view.id, view, receivedAt }
  persist(view.id)
  emit()
}

/**
 * Atualização vinda do servidor (resposta de comando ou sincronização).
 * Reconciliação: só aceita a visão do cenário ATIVO e nunca uma revisão mais
 * antiga que a atual (respostas atrasadas/fora de ordem são descartadas; um
 * cenário já descarregado não "volta" por uma requisição pendente).
 */
export function receiveScenarioView(view: SandboxView, receivedAt: number = Date.now()): boolean {
  if (!active || active.id !== view.id) return false
  if (view.revision < active.view.revision) return false
  active = { id: view.id, view, receivedAt }
  emit()
  return true
}

/** Sai do cenário: o jogo volta à cidade oficial (sem nenhum override). */
export function deactivateScenario() {
  if (!active) {
    persist(null)
    return
  }
  active = null
  persist(null)
  emit()
}

/** Id salvo nesta aba (para reabrir o cenário após F5). */
export function storedScenarioId(): string | null {
  try {
    if (typeof window === "undefined") return null
    const id = window.sessionStorage.getItem(ACTIVE_SCENARIO_STORAGE_KEY)
    return id && /^[A-Za-z0-9_-]{4,64}$/.test(id) ? id : null
  } catch {
    return null
  }
}

/**
 * Instante VIRTUAL do cenário no instante real `realNow` deste navegador.
 * Pausado → congelado; em execução → avança `speed` × o tempo real decorrido
 * desde a chegada da visão (mesma aritmética de lib/debug/time.ts).
 */
export function scenarioVirtualNow(scenario: ActiveScenario, realNow: number): number {
  const { sim } = scenario.view
  if (sim.paused) return sim.virtualNow
  return Math.floor(sim.virtualNow + Math.max(0, realNow - scenario.receivedAt) * sim.speed)
}

/** Instante do jogo para a FONTE ATIVA (oficial = o próprio instante real). */
export function sourceNow(realNow: number): number {
  return active ? scenarioVirtualNow(active, realNow) : realNow
}

// ---------------------------------------------------------------------------
// Referência OFICIAL para o diagnóstico de integridade do F4 (só leitura).
// O GameProvider publica aqui buildings/citizens/money da cidade oficial; o
// painel compara os problemas do cenário com ela (lib/debug/invariants.ts).
// ---------------------------------------------------------------------------
let officialSubject: InvariantSubject | null = null
const officialListeners = new Set<() => void>()

export function setOfficialIntegritySubject(subject: InvariantSubject | null) {
  officialSubject = subject
  for (const l of officialListeners) l()
}

export function getOfficialIntegritySubject(): InvariantSubject | null {
  return officialSubject
}

export function getServerOfficialIntegritySubject(): InvariantSubject | null {
  return null
}

export function subscribeOfficialIntegritySubject(listener: () => void): () => void {
  officialListeners.add(listener)
  return () => officialListeners.delete(listener)
}
