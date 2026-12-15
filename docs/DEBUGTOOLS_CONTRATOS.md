# DebugTools — contratos JSON A, B e C (Sprint 02.1)

> Implementação: `lib/debug/contracts.ts` (tipos e validadores) e `lib/debug/exporters.ts` (geração). Versão do esquema: `DEBUGTOOLS_SCHEMA_VERSION = 1`. Versão do registro: `DEBUGTOOLS_REGISTRY_VERSION = "02.1.1"` (`lib/debug/version.ts`). Testes: DBG-18..22, DBG-I-17, DBG-I-32..35.

## 0. Cabeçalho comum

Todo arquivo começa com:

| Campo | Tipo | Regra |
|---|---|---|
| `format` | string | `polycity.debugtools.configPatch` (A), `polycity.debugtools.scenario` (B) ou `polycity.debugtools.regressionProfile` (C) |
| `schemaVersion` | inteiro | Diferente da versão suportada → erro |
| `gameVersion` | string | Diferente da atual → aviso |
| `baseCommit` | string | Commit do build (`VERCEL_GIT_COMMIT_SHA` ou `local`); diferente → aviso |
| `registryVersion` | string | Diferente → erro (ids e esquemas de argumentos podem ter mudado) |
| `exportedAt` | string ISO | Informativo |

Regras gerais: chaves de identidade ou credencial (`ownerId`, `uid`, `email`, `token`, `password`, `privateKey`, `apiKey`, `secret`, `credential(s)`, `refreshToken`, `serviceAccount`, `authorization`) são **erro** em qualquer profundidade. Nenhum campo é executado como código. Toda importação mostra uma prévia antes de aplicar.

## A. Patch de configuração (`configPatch`)

Gerado pelo módulo **Balanceamento** a partir das substituições do cenário. Contém **só diferenças efetivas**.

```json
{
  "format": "polycity.debugtools.configPatch",
  "schemaVersion": 1, "gameVersion": "0.6.0.2", "baseCommit": "local", "registryVersion": "02.1.1",
  "exportedAt": "2026-12-14T12:00:00.000Z",
  "profileName": "custo-operacional-alto",
  "description": "Teste de custo operacional",
  "changes": [{
    "parameterId": "balance.serviceOperationCostPerResidentPerLevel",
    "sourceFile": "lib/game/balance.ts",
    "sourceSymbol": "SERVICE_OPERATION_COST_PER_RESIDENT_PER_LEVEL",
    "previousValue": 0.1, "newValue": 0.15,
    "unit": "$/dia por morador e nível",
    "reason": "...", "authority": "DebugTools (cenário experimental)",
    "requiresRestart": false
  }]
}
```

Validação: `parameterId` registrado e substituível no cenário; `newValue` dentro da faixa do parâmetro; `previousValue` diferente do código atual → aviso; parâmetro que exige reinício → aviso na prévia e recusa na aplicação ao cenário. Aplicar no código real = PR revisado (o arquivo serve de especificação).

## B. Cenário (`scenario`)

Exportado de um cenário experimental (`GET /api/debug?sandboxId=ID&export=scenario`) e importado por `scenario.import`.

| Campo | Conteúdo |
|---|---|
| `name`, `description`, `seed` | Identificação e semente da cidade |
| `initialState.city` | Estado do snapshot **inicial**: nome, seed, caixa, `lastTickAt`, `clockStartedAt`, `timeStage`, `policy`, `regions`, `buildings`, `citizens`, `terrainOverrides` (sem dono) |
| `initialState.virtualNow` | Instante virtual inicial |
| `snapshotRef` | Snapshot de origem (`initial`) |
| `configs` | `balanceOverrides`, `godMode`, `flowFreeze`, `happinessOverride` no início |
| `entities` | Contagens (construções, cidadãos, regiões) para a prévia |
| `commands` | Log de replay: entradas com id, comando, argumentos, origem e instantes simulado e real dos comandos reexecutáveis (no máximo 500) |
| `events` | Subconjunto de `commands` com `event.trigger` (informativo) |
| `simulatedTime` | Início e fim virtuais (ms e rótulo "Dia N hh:mm") |
| `expectedFinalState` | Métricas finais (`money`, `population`, `citizens`, `buildings`, `happiness`, `energy`, `water`, `day`, `totalMinutes`, `budgetNet`, `employed`) |

**Replay:** a importação cria um cenário a partir de `initialState`, aplica `configs` e reexecuta `commands` em ordem, cada um no seu `simulatedAt`, com a mesma semente. Comandos não reexecutáveis (`sandbox.create/delete/recalculate`, `time.pause/resume/setSpeed`, `snapshot.*`, `history.*`, `scenario.import`, `regression.run`) não entram no log: a pausa e a velocidade já estão representadas pelos `simulatedAt`. O resultado é comparado com `expectedFinalState` pelas tolerâncias padrão (§C).

## C. Perfil de regressão (`regressionProfile`)

Executado no servidor por `regression.run`, que cria um cenário experimental de origem `regression` (conta no limite de 5) com o relatório, para inspeção posterior.

| Campo | Conteúdo |
|---|---|
| `testId`, `commit`, `description` | Identificação |
| `initialScenario` | Um arquivo B completo |
| `configs`, `commands`, `events` | Configuração e passos (mesma allowlist) |
| `expectedResults` | Métricas esperadas |
| `invariants` | Subconjunto de `referentialIntegrity`, `noDuplicateIds`, `occupiedHomesHaveCitizens`, `moneyFinite`, `citizensWithinLimit`, `buildingsInsideMap` |
| `metrics` | `server` (métricas medidas na exportação) e `render` (FPS etc., informativo; `null` no servidor) |
| `tolerances` | Por métrica: `{mode: "absolute" | "relative", value}` |
| `environment` | `runtime`, `viewport`, `gameVersion`, `registryVersion` |

**Tolerâncias padrão** (`DEFAULT_TOLERANCES`), justificadas porque a composição das famílias usa sorteio do motor: `money` relativa 5%, `budgetNet` relativa 10%, `happiness` absoluta 2, `employed` relativa 20%. As demais métricas são exatas. **Nunca** afrouxar uma tolerância para obter verde: o replay é determinístico, e uma divergência indica regressão.

O relatório devolve, por métrica, o esperado, o obtido, a tolerância e o veredito, mais o resultado de cada invariante (DBG-I-35).

## Evolução

- **02.1.1 (prompt 11, aditivo, autorizado pelo proprietário):** novo comando `game.action` (`args.action`: uma `GameAction` validada por `lib/game/validation.ts`; OCCUPY, ARRIVE_WORK, ARRIVE_HOME e SYNC_TIME_STAGE recusadas). Envelope, cabeçalho e formatos A/B/C inalterados; `game.action` é reexecutável e entra em `commands` do formato B. Arquivos 02.1.0 são recusados pela regra abaixo (reexportar).

- **Relatório de integridade (prompt 14, aditivo, autorizado pelo proprietário):** `IntegrityReport` (em `debugSandboxes/*`.integrity, na visão do cenário e nas respostas de comando) ganhou campos **opcionais**:
  - `total`: quantidade **real**;
  - `truncated`: `true` quando `issues` guarda menos que `total`;
  - `storedLimit`: hoje 50.
  `ok` e `issues` mantêm o significado, e `issues` continua limitada a 50 itens, na mesma ordem.
  - **Documentos anteriores** (sem `total`): a visão recalcula do estado guardado. Consumidores usam `integrityTotal(r)`, que devolve `total` ou, na falta dele, `issues.length`.
  - **Recusa de comandos:** compara a contagem **real** recalculada do estado antes e depois (`integrityCountOf`), nunca a lista armazenada.
  - **Leitura completa sob demanda:** `GET /api/debug?sandboxId=ID&integrity=all[&offset=0&limit=200]`, com `limit` de 1 a 500 e `offset` ≥ 0.
    - Resposta: `{ ok, sandboxId, revision, total, offset, limit, nextOffset, issues }`; `nextOffset` é `null` na última página.
    - É somente leitura e segue a mesma autorização e o mesmo isolamento por usuário de `?sandboxId=ID`.
  - Os resultados de `regression.run` ganharam `invariants[].total` (o `issues` de exemplo segue com até 5 itens).
  - Os formatos A, B e C, o envelope, `DEBUGTOOLS_REGISTRY_VERSION` (02.1.1) e `DEBUGTOOLS_SCHEMA_VERSION` ficam **inalterados**, e nenhum arquivo anterior passa a ser recusado.
  - O relatório copiado pelo F4 (`polycity-integrity-report` v1) ganhou `listed` e `complete`: `total` é o número real e, se a lista guardada estiver incompleta, a UI busca todas as páginas antes de copiar.

- **Lote de chegadas do tráfego (prompt 17, aditivo — DECISÃO DO PROPRIETÁRIO PENDENTE sobre a versão):** novo comando `traffic.completeTrips` (registro 43 → 44), `scope` SANDBOX, permissão `debug:sandbox`, `mutates`, não desfazível, sem formulário no F4.
  - `args.batch` = `{ "trips": [ ... ] }`, com 1 a 40 ações `OCCUPY` / `ARRIVE_WORK` / `ARRIVE_HOME` validadas por `lib/game/validation.ts`. Argumentos `json` do registro continuam sendo **objetos** (o validador genérico não mudou).
  - Cada ação é aplicada pelo motor real (`applyActionToCityDoc`), na mesma ordem; recusas individuais são contadas. Se nenhuma for aceita, o comando é `REJECTED` (o estado não muda). Com o relógio do cenário **pausado**, é recusado antes de qualquer escrita.
  - Resposta e envelope inalterados (`{ ok, message, sandbox }`). `newValue` do histórico: `{ occupy, work, home, rejected, batches }`; lotes **consecutivos** com o mesmo resultado viram **uma** entrada, com contagens somadas.
  - É reexecutável: entra em `commands` do formato B e o replay reproduz ocupações e chegadas (CID-V-06).
  - `game.action` continua recusando OCCUPY, ARRIVE_*, SYNC_TIME_STAGE avulsas (DBG-I-41).
  - **Versão:** mantida em **02.1.1** nesta entrega, contrariando a regra abaixo, porque incrementar recusaria **todos** os arquivos já exportados (a conferência é exata). Arquivos 02.1.1 antigos continuam válidos; um arquivo novo que contenha `traffic.completeTrips` só é aceito por builds com o comando. **Opções para o proprietário:** (a) manter 02.1.1 como está; (b) incrementar para 02.1.2 e pedir reexportação; (c) criar a tabela de compatibilidade sugerida abaixo.
- Toda mudança no registro incrementa `DEBUGTOOLS_REGISTRY_VERSION`. Como a versão do registro é conferida de forma exata, um arquivo antigo é recusado com mensagem clara; reexportar no build atual. Mudança incompatível de formato incrementa `DEBUGTOOLS_SCHEMA_VERSION`. Se a recusa de arquivos antigos passar a atrapalhar, propor ao proprietário uma tabela de compatibilidade.
- Toda sprint que cria métrica, parâmetro ou comando reexecutável atualiza este documento e os validadores (regra permanente do `docs/PROMPT_MESTRE.md`).
