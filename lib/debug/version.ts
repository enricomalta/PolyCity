// Versões dos contratos do DebugTools (Sprint 02.1). Mudanças incompatíveis no
// registro ou nos formatos JSON incrementam estes valores; a importação recusa
// arquivos de versões desconhecidas (lib/debug/contracts.ts).

/** Versão do esquema dos arquivos JSON (formatos A, B e C). */
export const DEBUGTOOLS_SCHEMA_VERSION = 1

/** Versão do registro de módulos/parâmetros/comandos. */
export const DEBUGTOOLS_REGISTRY_VERSION = "02.1.0"

/** Versão do jogo (preservada; só muda nos gates de release). */
export const GAME_VERSION = "0.6.0.2"
