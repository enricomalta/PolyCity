import "server-only"

// Limite de comandos por usuário (Sprint 02.1). Janela deslizante em memória
// por instância do servidor; somado à proteção contra duplicidade persistida
// (commandId) no documento do cenário. Em produção serverless o limite é por
// instância — documentado em DEBUGTOOLS_SEGURANCA.md.

export const RATE_LIMIT_WINDOW_MS = 10_000
export const RATE_LIMIT_MAX = 20

const windows = new Map<string, number[]>()

export function checkRateLimit(uid: string, now: number = Date.now()): boolean {
  const recent = (windows.get(uid) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS)
  if (recent.length >= RATE_LIMIT_MAX) {
    windows.set(uid, recent)
    return false
  }
  recent.push(now)
  windows.set(uid, recent)
  return true
}

export function resetRateLimits() {
  windows.clear()
}
