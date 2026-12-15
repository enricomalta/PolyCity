// Versões dos contratos do DebugTools (Sprint 02.1). Toda mudança no registro
// (comando, parâmetro, opção ou argumento) incrementa DEBUGTOOLS_REGISTRY_VERSION
// e ganha uma linha na tabela explícita de compatibilidade
// (lib/debug/compatibility.ts). A importação aceita só as versões da tabela,
// validando cada arquivo pelas regras da SUA versão; versões desconhecidas ou
// incompatíveis são recusadas. Política: docs/PROMPT_MESTRE.md.

/** Versão do esquema dos arquivos JSON (formatos A, B e C). */
export const DEBUGTOOLS_SCHEMA_VERSION = 1

/** Versão do registro de módulos/parâmetros/comandos. */
export const DEBUGTOOLS_REGISTRY_VERSION = "02.1.2"

/** Versão do jogo (preservada; só muda nos gates de release). */
export const GAME_VERSION = "0.6.0.2"
