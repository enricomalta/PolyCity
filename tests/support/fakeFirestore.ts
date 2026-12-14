// Firestore em memória que implementa APENAS o subconjunto da API do
// firebase-admin usado pelo código de produção do PolyCity:
//   db.collection(name).doc(id).get() / .set(data, { merge? }) / .update(data)
//
// É um dublê da FRONTEIRA EXTERNA (o SDK/serviço Firestore). Toda a lógica do
// jogo (lib/game/server.ts, rotas app/api) continua real nos testes.
//
// Comportamentos reais reproduzidos de propósito:
//  - dados são serializados (clonados) na escrita e na leitura;
//  - `undefined` em qualquer campo é rejeitado (padrão do Firestore sem
//    ignoreUndefinedProperties), o que detecta bugs reais de persistência;
//  - update() em documento inexistente falha com NOT_FOUND;
//  - set(..., { merge: true }) faz merge profundo de mapas;
//  - cada operação é assíncrona e cede o event loop, permitindo reproduzir a
//    intercalação de leituras/escritas de duas requisições concorrentes;
//  - db.runTransaction(fn) (Sprint 00.1 — KD-05) com a semântica observável do
//    SDK: leituras antes de escritas (erro caso contrário), escritas
//    bufferizadas e aplicadas atomicamente no commit, isolamento serializável
//    e reexecução de `fn` quando um documento lido mudou antes do commit
//    (até maxAttempts = 5, como o SDK; depois ABORTED). O SDK de servidor real
//    usa bloqueio pessimista; o fake usa controle otimista por versão — ambos
//    produzem execução serializável e reexecutam `fn` sob contenção, que é o
//    que os testes verificam.
//
// Sprint 02.1: Transaction.delete suportado (DebugTools).
// Não implementado (não usado pelo código atual): batch, queries, FieldValue,
// timestamps, regras de segurança. Testes de regras exigem o Firebase
// Emulator Suite (tests/emulator).

type Data = Record<string, unknown>

export interface FakeOp {
  op: "get" | "set" | "update" | "delete"
  path: string
  data?: Data
  /** Presente quando a operação ocorreu dentro de uma transação (id sequencial). */
  tx?: number
}

export interface FakeTransactionStats {
  /** Execuções de `fn` (inclui reexecuções). */
  attempts: number
  commits: number
  /** Commits recusados por conflito (documento lido mudou) ou falha injetada. */
  conflicts: number
}

export class FirestoreFakeError extends Error {
  code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
    this.name = "FirestoreFakeError"
  }
}

function isPlainObject(value: unknown): value is Data {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function assertNoUndefined(value: unknown, path: string) {
  if (value === undefined) {
    throw new FirestoreFakeError(
      3,
      `Value for argument "data" is not a valid Firestore document. Cannot use "undefined" as a Firestore value (found in field "${path}").`,
    )
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoUndefined(item, `${path}.\`${index}\``))
    return
  }
  if (isPlainObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      assertNoUndefined(child, path ? `${path}.${key}` : key)
    }
  }
}

function deepMerge(target: Data, source: Data): Data {
  const out: Data = { ...target }
  for (const [key, value] of Object.entries(source)) {
    out[key] = isPlainObject(value) && isPlainObject(out[key]) ? deepMerge(out[key], value) : value
  }
  return out
}

const yieldLoop = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve)
  })

export class FakeDocumentSnapshot {
  constructor(
    readonly id: string,
    private readonly value: Data | undefined,
  ) {}

  get exists() {
    return this.value !== undefined
  }

  data(): Data | undefined {
    return this.value === undefined ? undefined : structuredClone(this.value)
  }
}

export class FakeDocumentReference {
  constructor(
    private readonly db: FakeFirestore,
    readonly path: string,
    readonly id: string,
  ) {}

  async get() {
    await yieldLoop()
    this.db.log.push({ op: "get", path: this.path })
    return new FakeDocumentSnapshot(this.id, this.db.store.get(this.path))
  }

  async set(data: Data, options?: { merge?: boolean }) {
    assertNoUndefined(data, "")
    await yieldLoop()
    this.db.applySet(this.path, data, options)
    this.db.log.push({ op: "set", path: this.path, data: structuredClone(data) })
  }

  async update(data: Data) {
    assertNoUndefined(data, "")
    await yieldLoop()
    this.db.applyUpdate(this.path, data)
    this.db.log.push({ op: "update", path: this.path, data: structuredClone(data) })
  }
}

type PendingWrite =
  | { op: "set"; ref: FakeDocumentReference; data: Data; options?: { merge?: boolean } }
  | { op: "update"; ref: FakeDocumentReference; data: Data }
  // Sprint 02.1: Transaction.delete (DebugTools exclui cenários/snapshots).
  | { op: "delete"; ref: FakeDocumentReference; data?: undefined }

export class FakeTransaction {
  readonly reads = new Map<string, number>()
  readonly writes: PendingWrite[] = []

  constructor(
    private readonly db: FakeFirestore,
    readonly id: number,
  ) {}

  async get(ref: FakeDocumentReference) {
    if (this.writes.length > 0) {
      // Mesma regra do SDK: "Firestore transactions require all reads to be executed before all writes."
      throw new Error("Firestore transactions require all reads to be executed before all writes.")
    }
    await yieldLoop()
    this.reads.set(ref.path, this.db.versionOf(ref.path))
    this.db.log.push({ op: "get", path: ref.path, tx: this.id })
    return new FakeDocumentSnapshot(ref.id, this.db.store.get(ref.path))
  }

  set(ref: FakeDocumentReference, data: Data, options?: { merge?: boolean }) {
    assertNoUndefined(data, "")
    this.writes.push({ op: "set", ref, data: structuredClone(data), options })
    return this
  }

  update(ref: FakeDocumentReference, data: Data) {
    assertNoUndefined(data, "")
    this.writes.push({ op: "update", ref, data: structuredClone(data) })
    return this
  }

  delete(ref: FakeDocumentReference) {
    this.writes.push({ op: "delete", ref })
    return this
  }
}

export class FakeCollectionReference {
  constructor(
    private readonly db: FakeFirestore,
    readonly name: string,
  ) {}

  doc(id: string) {
    if (!id || id.includes("/")) throw new Error(`FakeFirestore: id de documento inválido: ${id}`)
    return new FakeDocumentReference(this.db, `${this.name}/${id}`, id)
  }
}

export class FakeFirestore {
  readonly store = new Map<string, Data>()
  readonly log: FakeOp[] = []
  readonly transactionStats: FakeTransactionStats = { attempts: 0, commits: 0, conflicts: 0 }
  private readonly versions = new Map<string, number>()
  private nextTransactionId = 1
  private injectedCommitFailures = 0

  collection(name: string) {
    return new FakeCollectionReference(this, name)
  }

  versionOf(path: string) {
    return this.versions.get(path) ?? 0
  }

  private bump(path: string) {
    this.versions.set(path, this.versionOf(path) + 1)
  }

  applySet(path: string, data: Data, options?: { merge?: boolean }) {
    const clone = structuredClone(data)
    const current = this.store.get(path)
    this.store.set(path, options?.merge && current ? deepMerge(current, clone) : clone)
    this.bump(path)
  }

  applyUpdate(path: string, data: Data) {
    const current = this.store.get(path)
    if (current === undefined) {
      throw new FirestoreFakeError(5, `5 NOT_FOUND: No document to update: ${path}`)
    }
    for (const key of Object.keys(data)) {
      if (key.includes(".")) throw new Error(`FakeFirestore: field paths com ponto não suportados (${key}).`)
    }
    this.store.set(path, { ...current, ...structuredClone(data) })
    this.bump(path)
  }

  async runTransaction<T>(fn: (tx: FakeTransaction) => Promise<T>, options: { maxAttempts?: number } = {}): Promise<T> {
    const maxAttempts = options.maxAttempts ?? 5
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const tx = new FakeTransaction(this, this.nextTransactionId++)
      this.transactionStats.attempts++
      const result = await fn(tx)
      await yieldLoop()
      // ---- commit (síncrono = atômico em relação às outras requisições) ----
      const conflict = [...tx.reads].some(([path, version]) => this.versionOf(path) !== version)
      if (conflict || this.injectedCommitFailures > 0) {
        if (!conflict) this.injectedCommitFailures--
        this.transactionStats.conflicts++
        continue
      }
      // Valida tudo antes de aplicar qualquer escrita (tudo ou nada).
      const staged = new Map<string, Data | undefined>()
      const read = (path: string) => (staged.has(path) ? staged.get(path) : this.store.get(path))
      for (const write of tx.writes) {
        const current = read(write.ref.path)
        if (write.op === "delete") {
          staged.set(write.ref.path, undefined)
        } else if (write.op === "set") {
          staged.set(write.ref.path, write.options?.merge && current ? deepMerge(current, write.data) : structuredClone(write.data))
        } else {
          if (current === undefined) throw new FirestoreFakeError(5, `5 NOT_FOUND: No document to update: ${write.ref.path}`)
          for (const key of Object.keys(write.data)) {
            if (key.includes(".")) throw new Error(`FakeFirestore: field paths com ponto não suportados (${key}).`)
          }
          staged.set(write.ref.path, { ...current, ...structuredClone(write.data) })
        }
      }
      for (const [path, value] of staged) {
        if (value === undefined) this.store.delete(path)
        else this.store.set(path, value)
        this.bump(path)
      }
      for (const write of tx.writes) this.log.push({ op: write.op, path: write.ref.path, data: write.data === undefined ? undefined : structuredClone(write.data), tx: tx.id })
      this.transactionStats.commits++
      return result
    }
    throw new FirestoreFakeError(10, "10 ABORTED: Too much contention on these documents. Please try again.")
  }

  /** Faz os próximos `count` commits de transação falharem como conflito (testa reexecução). */
  failNextTransactionCommits(count: number) {
    this.injectedCommitFailures = count
  }

  // ---- helpers exclusivos de teste ----
  seed(path: string, data: Data) {
    assertNoUndefined(data, "")
    this.store.set(path, structuredClone(data))
    this.bump(path)
  }

  /** Caminhos guardados com o prefixo dado (testes do DebugTools). */
  pathsWithPrefix(prefix: string): string[] {
    return [...this.store.keys()].filter((path) => path.startsWith(prefix))
  }

  read<T = Data>(path: string): T | undefined {
    const value = this.store.get(path)
    return value === undefined ? undefined : (structuredClone(value) as T)
  }

  writesTo(path: string) {
    return this.log.filter((entry) => entry.path === path && entry.op !== "get")
  }

  reset() {
    this.store.clear()
    this.versions.clear()
    this.log.length = 0
    this.transactionStats.attempts = 0
    this.transactionStats.commits = 0
    this.transactionStats.conflicts = 0
    this.injectedCommitFailures = 0
  }
}
