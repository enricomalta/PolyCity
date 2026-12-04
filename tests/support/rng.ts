import { vi } from "vitest"

// PRNG determinístico (mulberry32). Usado para tornar reprodutíveis os pontos
// do código de produção que chamam Math.random (IDs `b_*`/`c_*`, idade e
// composição das famílias em lib/game/server.ts). É um mock de fronteira:
// a lógica sob teste continua real, apenas a fonte de entropia é fixada.
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function seedMathRandom(seed = 42) {
  const next = mulberry32(seed)
  return vi.spyOn(Math, "random").mockImplementation(next)
}
