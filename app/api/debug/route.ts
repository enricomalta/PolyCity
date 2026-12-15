import { NextResponse } from "next/server"
import { UnauthenticatedError, verifyBearer } from "@/lib/firebase/admin"
import { executeDebugCommand, exportScenario, getDebugStatus, getSandbox, getSandboxIntegrity } from "@/lib/debug/server/service"
import { MAX_DEBUG_BODY_BYTES } from "@/lib/debug/validation"

// ---------------------------------------------------------------------------
// /api/debug — DebugTools (Sprint 02.1). docs/DEBUGTOOLS_SEGURANCA.md.
//
// GET  /api/debug                              status de acesso (+ cenários do usuário)
// GET  /api/debug?sandboxId=ID                 visão do cenário experimental
// GET  /api/debug?sandboxId=ID&export=scenario arquivo do formato B
// GET  /api/debug?sandboxId=ID&integrity=all[&offset=0&limit=200]
//                                              TODAS as inconsistências (sob demanda, paginadas)
// POST /api/debug                              { commandId, command, sandboxId?, expectedRevision?, args, origin }
//
// Toda decisão de acesso é do servidor (ID token verificado + DEBUGTOOLS_ENABLED
// + DEBUGTOOLS_ALLOWED_UIDS). Os comandos só alcançam cenários experimentais.
// ---------------------------------------------------------------------------

export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" }

export async function GET(request: Request) {
  try {
    const user = await verifyBearer(request.headers.get("authorization"))
    const url = new URL(request.url)
    const sandboxId = url.searchParams.get("sandboxId")
    const result = !sandboxId
      ? await getDebugStatus(user)
      : url.searchParams.get("export") === "scenario"
        ? await exportScenario(user, sandboxId)
        : url.searchParams.get("integrity") === "all"
          ? await getSandboxIntegrity(user, sandboxId, url.searchParams.get("offset"), url.searchParams.get("limit"))
          : await getSandbox(user, sandboxId)
    return NextResponse.json(result.body, { status: result.status, headers: NO_STORE })
  } catch (err) {
    if (err instanceof UnauthenticatedError) return NextResponse.json({ ok: false, error: { code: "UNAUTHENTICATED", message: err.message } }, { status: 401, headers: NO_STORE })
    console.log("[debugtools] GET error:", err instanceof Error ? err.message : err)
    return NextResponse.json({ ok: false, error: { code: "SERVER", message: "Algo deu errado." } }, { status: 500, headers: NO_STORE })
  }
}

export async function POST(request: Request) {
  try {
    const user = await verifyBearer(request.headers.get("authorization"))
    const text = await request.text()
    if (text.length > MAX_DEBUG_BODY_BYTES) {
      return NextResponse.json({ ok: false, error: { code: "INVALID", message: "Corpo grande demais." } }, { status: 413, headers: NO_STORE })
    }
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return NextResponse.json({ ok: false, error: { code: "INVALID", message: "JSON inválido." } }, { status: 400, headers: NO_STORE })
    }
    const result = await executeDebugCommand(user, body)
    return NextResponse.json(result.body, { status: result.status, headers: NO_STORE })
  } catch (err) {
    if (err instanceof UnauthenticatedError) return NextResponse.json({ ok: false, error: { code: "UNAUTHENTICATED", message: err.message } }, { status: 401, headers: NO_STORE })
    console.log("[debugtools] POST error:", err instanceof Error ? err.message : err)
    return NextResponse.json({ ok: false, error: { code: "SERVER", message: "Algo deu errado." } }, { status: 500, headers: NO_STORE })
  }
}
