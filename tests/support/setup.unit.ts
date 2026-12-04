import { afterEach, vi } from "vitest"

// Testes unitários não devem depender do relógio real nem da rede.
afterEach(() => {
  vi.useRealTimers()
})
