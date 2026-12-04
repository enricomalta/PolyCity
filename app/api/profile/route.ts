import { NextResponse } from "next/server"
import { adminDb, UnauthenticatedError, verifyBearer } from "@/lib/firebase/admin"

// Sprint 00.1: leitura+escrita de users/{uid} em transação (KD-05/KD-17: a
// renomeação única não pode ser vencida por requisições paralelas) e
// validação do corpo (KD-18: displayName não-string → 400, não 500).

export async function GET(request: Request) {
  try {
    const user = await verifyBearer(request.headers.get("authorization"))
    const db = adminDb()
    const ref = db.collection("users").doc(user.uid)
    const result = await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref)
      const data = snapshot.data() ?? {}
      const anonymousExpiresAt = data.anonymousExpiresAt ?? (user.firebase?.sign_in_provider === "anonymous" ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() : null)
      if (!snapshot.exists || (user.firebase?.sign_in_provider === "anonymous" && !data.anonymousExpiresAt)) tx.set(ref, { anonymousExpiresAt }, { merge: true })
      return { isRenamed: data.isRenamed === true, anonymousExpiresAt }
    })
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof UnauthenticatedError) return NextResponse.json({ message: error.message }, { status: 401 })
    return NextResponse.json({ message: "Não foi possível carregar o perfil." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const user = await verifyBearer(request.headers.get("authorization"))
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ message: "Nome inválido." }, { status: 400 })
    }
    const rawName = typeof body === "object" && body !== null ? (body as { displayName?: unknown }).displayName : undefined
    if (typeof rawName !== "string") return NextResponse.json({ message: "Nome inválido." }, { status: 400 })
    const displayName = rawName.trim()
    if (displayName.length < 2 || displayName.length > 40) return NextResponse.json({ message: "Nome inválido." }, { status: 400 })
    const db = adminDb()
    const ref = db.collection("users").doc(user.uid)
    const renamed = await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref)
      if (snapshot.data()?.isRenamed === true) return false
      tx.set(ref, { displayName, isRenamed: true }, { merge: true })
      return true
    })
    if (!renamed) return NextResponse.json({ message: "O nome já foi alterado." }, { status: 409 })
    return NextResponse.json({ isRenamed: true })
  } catch (error) {
    if (error instanceof UnauthenticatedError) return NextResponse.json({ message: error.message }, { status: 401 })
    return NextResponse.json({ message: "Não foi possível atualizar o perfil." }, { status: 500 })
  }
}
