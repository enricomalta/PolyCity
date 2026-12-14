// Invoca os Route Handlers REAIS do Next (app/api) com objetos Request da
// Web API, sem servidor HTTP. Autenticação passa por lib/firebase/admin.ts
// (verifyBearer real) com o SDK firebase-admin substituído na fronteira.
import { GET as getCityRoute, POST as createCityRoute } from "@/app/api/cities/[cityId]/route"
import { POST as actionRoute } from "@/app/api/cities/[cityId]/actions/route"
import { GET as getProfileRoute, POST as postProfileRoute } from "@/app/api/profile/route"
import { GET as debugGetRoute, POST as debugPostRoute } from "@/app/api/debug/route"
import type { GameAction, GameResponse } from "@/types/game"
import type { City, CityState } from "@/types/city"

const BASE = "http://polycity.test"

function headers(authorization?: string, json = false) {
  const out: Record<string, string> = {}
  if (authorization) out.authorization = authorization
  if (json) out["content-type"] = "application/json"
  return out
}

async function parse<T>(response: Response) {
  const text = await response.text()
  let body: T
  try {
    body = JSON.parse(text) as T
  } catch {
    body = text as unknown as T
  }
  return { status: response.status, body }
}

export function getCity(authorization?: string, cityId = "me") {
  return getCityRoute(new Request(`${BASE}/api/cities/${cityId}`, { headers: headers(authorization) })).then((r) =>
    parse<{ city: City; state: CityState; message?: string }>(r),
  )
}

export function createCity(
  authorization: string | undefined,
  body: unknown = { name: "Vila Teste", economicModel: "SOCIAL_MARKET", ideology: "SOCIAL_DEMOCRACY" },
  cityId = "me",
) {
  return createCityRoute(
    new Request(`${BASE}/api/cities/${cityId}`, { method: "POST", headers: headers(authorization, true), body: JSON.stringify(body) }),
  ).then((r) => parse<{ city: City; state: CityState; message?: string }>(r))
}

export function postRawCreateCity(authorization: string | undefined, rawBody: string) {
  return createCityRoute(
    new Request(`${BASE}/api/cities/me`, { method: "POST", headers: headers(authorization, true), body: rawBody }),
  ).then((r) => parse<{ city: City; state: CityState; message?: string }>(r))
}

export function postAction(authorization: string | undefined, action: GameAction | unknown, cityId = "me") {
  return actionRoute(
    new Request(`${BASE}/api/cities/${cityId}/actions`, { method: "POST", headers: headers(authorization, true), body: JSON.stringify(action) }),
  ).then((r) => parse<GameResponse & { message?: string }>(r))
}

export function postRawAction(authorization: string | undefined, rawBody: string) {
  return actionRoute(
    new Request(`${BASE}/api/cities/me/actions`, { method: "POST", headers: headers(authorization, true), body: rawBody }),
  ).then((r) => parse<GameResponse & { message?: string }>(r))
}

export function getProfile(authorization?: string) {
  return getProfileRoute(new Request(`${BASE}/api/profile`, { headers: headers(authorization) })).then((r) =>
    parse<{ isRenamed: boolean; anonymousExpiresAt: string | null; message?: string }>(r),
  )
}

export function postProfile(authorization: string | undefined, body: unknown) {
  return postProfileRoute(
    new Request(`${BASE}/api/profile`, { method: "POST", headers: headers(authorization, true), body: JSON.stringify(body) }),
  ).then((r) => parse<{ isRenamed?: boolean; message?: string }>(r))
}

// ---- DebugTools (Sprint 02.1) ----

export function getDebug(authorization?: string, query = "") {
  return debugGetRoute(new Request(`${BASE}/api/debug${query}`, { headers: headers(authorization) })).then((r) =>
    parse<Record<string, unknown> & { ok: boolean; error?: { code: string; message: string } }>(r),
  )
}

let debugCommandSeq = 0

export function postDebug(authorization: string | undefined, body: Record<string, unknown>) {
  const withId = { commandId: `cmd_${Date.now().toString(36)}_${(debugCommandSeq++).toString(36)}`, origin: "ui", args: {}, ...body }
  return debugPostRoute(
    new Request(`${BASE}/api/debug`, { method: "POST", headers: headers(authorization, true), body: JSON.stringify(withId) }),
  ).then((r) => parse<Record<string, unknown> & { ok: boolean; error?: { code: string; message: string } }>(r))
}

export function postRawDebug(authorization: string | undefined, rawBody: string) {
  return debugPostRoute(new Request(`${BASE}/api/debug`, { method: "POST", headers: headers(authorization, true), body: rawBody })).then((r) =>
    parse<Record<string, unknown> & { ok: boolean; error?: { code: string; message: string } }>(r),
  )
}
