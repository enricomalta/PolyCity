import { generateKeyPairSync } from "node:crypto"

// GUARDA do projeto `emulator`: só executa contra o Firebase Emulator Suite
// local com projectId demo-*. Qualquer outra configuração aborta a suíte antes
// de criar clientes, impedindo escrita em produção.
const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.GCLOUD_PROJECT ?? ""
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST ?? ""
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? ""
const isLocal = (host: string) => /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host)

if (!projectId.startsWith("demo-")) {
  throw new Error(`[emulator] projectId "${projectId}" não é demo-*. Use: pnpm test:emulator`)
}
if (!isLocal(firestoreHost) || !isLocal(authHost)) {
  throw new Error(
    `[emulator] FIRESTORE_EMULATOR_HOST="${firestoreHost}" / FIREBASE_AUTH_EMULATOR_HOST="${authHost}" precisam apontar para localhost. Use: pnpm test:emulator`,
  )
}
if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  throw new Error("[emulator] GOOGLE_APPLICATION_CREDENTIALS definido. Remova credenciais reais antes de rodar o emulador.")
}


// O módulo real lib/firebase/admin.ts exige FIREBASE_PROJECT_ID/CLIENT_EMAIL/
// PRIVATE_KEY e chama cert(). No emulador nenhuma assinatura é verificada, então
// geramos um par RSA DESCARTÁVEL em memória a cada execução (não é segredo, não
// é gravado em disco e não tem acesso a projeto algum). O código de produção
// não é alterado.
process.env.FIREBASE_PROJECT_ID = projectId
process.env.FIREBASE_CLIENT_EMAIL ??= `emulator@${projectId}.iam.gserviceaccount.com`
if (!process.env.FIREBASE_PRIVATE_KEY) {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 })
  process.env.FIREBASE_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString()
}
