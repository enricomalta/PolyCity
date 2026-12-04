import { NextResponse } from "next/server"
import type { GameAction } from "@/types/game"
import { UnauthenticatedError, verifyBearer } from "@/lib/firebase/admin"
import { CityNotCreatedError, performAction } from "@/lib/game/server"
import { validateGameAction } from "@/lib/game/validation"

// POST /api/cities/:cityId/actions
// Accepts a single player INTENTION (BUILD / DEMOLISH / SET_POLICY), applies
// it authoritatively on the server and returns the new authoritative state.
// Game-rule rejections (e.g. insufficient funds) come back with HTTP 200 and
// success:false so the UI can show a friendly message.
//
// Sprint 00.1: corpo não-JSON → 400 (KD-09); campos inválidos → 400 sem tocar
// no Firestore (KD-07/08/11); ação sem cidade criada → 404 (KD-10).
export async function POST(request: Request) {
  try {
    const user = await verifyBearer(request.headers.get("authorization"))

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ success: false, message: "Requisição inválida." }, { status: 400 })
    }

    const validation = validateGameAction(body)
    if (validation.kind === "invalid") {
      return NextResponse.json({ success: false, message: validation.message }, { status: 400 })
    }
    // "unknown" segue o contrato existente: o servidor responde 200 success:false "Ação desconhecida.".
    const action = validation.kind === "valid" ? validation.action : (body as GameAction)

    const result = await performAction(user, action)
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      return NextResponse.json({ message: err.message }, { status: 401 })
    }
    if (err instanceof CityNotCreatedError) {
      return NextResponse.json({ message: "CITY_NOT_CREATED" }, { status: 404 })
    }
    console.log("[v0] POST action error:", err instanceof Error ? err.message : err)
    return NextResponse.json({ message: "Algo deu errado. Tente novamente." }, { status: 500 })
  }
}
