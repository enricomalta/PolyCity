import { fakeDb, registerTestUser } from "./firebaseAdminFake"
import { cityDoc, type CityDocFixture } from "../fixtures/cities"

// Cria um usuário de teste + documento cities/{uid} no Firestore em memória.
export function seedCity(uid: string, overrides: Partial<CityDocFixture> = {}) {
  const user = registerTestUser(uid)
  const doc = cityDoc(uid, overrides)
  fakeDb.seed(`cities/${uid}`, doc as unknown as Record<string, unknown>)
  return { ...user, doc, path: `cities/${uid}` }
}

export function readCity<T = CityDocFixture>(uid: string) {
  return fakeDb.read<T>(`cities/${uid}`)
}
