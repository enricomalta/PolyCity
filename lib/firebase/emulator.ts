// Guarda única do Firebase Emulator Suite (Sprint 00.1 — P-03).
// Usada no cliente (lib/firebase/auth.ts) e no servidor (lib/firebase/admin.ts).
//
// Regras (falha FECHADA):
//  - variável de emulador ausente → null (caminho de produção, inalterado);
//  - variável presente → o host TEM de ser local (127.0.0.1/localhost/[::1])
//    E o projeto TEM de ser demo-* (projetos demo-* não existem no Google
//    Cloud, então nenhuma chamada alcança dados reais). Qualquer outra
//    combinação lança erro em vez de seguir em frente.
//
// Por que falhar fechado no servidor: com FIREBASE_AUTH_EMULATOR_HOST
// definido, o firebase-admin aceita ID tokens NÃO assinados. Se essa variável
// vazasse para um ambiente real, qualquer pessoa poderia se passar por
// qualquer usuário. A guarda transforma esse cenário em erro de inicialização.

const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\]):\d{2,5}$/

export class EmulatorGuardError extends Error {
  constructor(message: string) {
    super(`[firebase-emulator] ${message}`)
    this.name = "EmulatorGuardError"
  }
}

export function resolveEmulatorHost(options: { variable: string; host: string | undefined; projectId: string | undefined }): string | null {
  const { variable, host, projectId } = options
  if (!host) return null
  if (!LOCAL_HOST.test(host)) {
    throw new EmulatorGuardError(`${variable}="${host}" não é um host local. O emulador só pode ser usado em 127.0.0.1/localhost.`)
  }
  if (!projectId?.startsWith("demo-")) {
    throw new EmulatorGuardError(`${variable} definido com projeto "${projectId ?? ""}". O emulador exige um projeto demo-* (ex.: demo-polycity).`)
  }
  return host
}
