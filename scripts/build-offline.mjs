#!/usr/bin/env node
// Executa `next build` em ambientes SEM acesso a fonts.googleapis.com
// (sandbox, CI isolado). Usa o mecanismo oficial do Next para mockar o
// Google Fonts (NEXT_FONT_GOOGLE_MOCKED_RESPONSES) e serve um arquivo de fonte
// placeholder em 127.0.0.1. O código do app NÃO é alterado.
//
// Limitação: a tipografia final cai no fallback do sistema; a validação visual
// de fontes exige o build normal (`pnpm build`) com rede.
import { spawn } from "node:child_process"
import { createServer } from "node:http"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
// Windows: "pnpm" é pnpm.cmd e só pode ser iniciado via shell (Node ≥ 18.20.2/20.12.2
// recusa .cmd sem shell). Argumentos fixos, sem espaços nem entrada do usuário.
const useShell = process.platform === "win32"

const root = fileURLToPath(new URL("..", import.meta.url))
const fontFile = fileURLToPath(new URL("../tests/support/fonts/placeholder.woff2", import.meta.url))
const mockFile = fileURLToPath(new URL("../tests/support/next-font-google-mock.cjs", import.meta.url))
const port = Number(process.env.POLYCITY_FONT_MOCK_PORT ?? 4599)

const server = createServer((req, res) => {
  if (req.url === "/placeholder.woff2") {
    res.writeHead(200, { "content-type": "font/woff2" })
    res.end(readFileSync(fontFile))
    return
  }
  res.writeHead(404)
  res.end()
})

server.listen(port, "127.0.0.1", () => {
  console.log(`[build-offline] fontes mockadas via http://127.0.0.1:${port} (NEXT_FONT_GOOGLE_MOCKED_RESPONSES)`)
  const child = spawn("pnpm", ["exec", "next", "build"], {
    cwd: root,
    stdio: "inherit",
    shell: useShell,
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_FONT_GOOGLE_MOCKED_RESPONSES: mockFile,
      POLYCITY_FONT_MOCK_PORT: String(port),
    },
  })
  child.on("exit", (code, signal) => {
    server.close()
    if (signal) {
      console.error(`[build-offline] next build encerrado por sinal ${signal}`)
      process.exit(1)
    }
    process.exit(code ?? 1)
  })
})
