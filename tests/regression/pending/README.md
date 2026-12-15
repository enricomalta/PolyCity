# Regressões pendentes (defeitos conhecidos)

Esta pasta contém **defeitos preexistentes reproduzidos** na Sprint 00. Nada aqui
está oculto: o projeto `regression-pending` roda em `pnpm test` e `pnpm test:ci`.

## Estado após a Sprint 00.1 (histórico)

- **Ainda pendentes (9 `it.fails`)**: KD-01, KD-02, KD-03, KD-04, KD-06, KD-12, KD-13, KD-14, KD-19.
- **Promovidos (9)** — o `it.fails` virou `it` normal e a evidência foi apagada:
  KD-05 → `integration/concurrency` CON-I-01 · KD-17 → CON-I-14 ·
  KD-07 → `integration/validation` VAL-I-01 · KD-08 → VAL-I-02 · KD-09 → VAL-I-03 ·
  KD-10 → VAL-I-04 · KD-11 → VAL-I-11 · KD-18 → VAL-I-18 ·
  KD-20 → `integration/profile` PRF-I-01 (+ AEM-04 no Auth Emulator).
- **Sprint de destino** (consolidação da baseline, definida pelo proprietário):
  KD-01 → 02 · KD-02 → 01 · KD-03 → 03 · KD-04 → 13 · KD-06 → 07 · KD-12 → 03 ·
  KD-13 → 01 · KD-14 → 01 · KD-19 → 03. O rótulo de cada `describe` traz a sprint.
- KD-15/KD-16 (ferramentas) nunca tiveram `it.fails`; o gate é `pnpm typecheck`/`pnpm lint`.
- KD-21 (novo na 00.1, latente) foi corrigido junto com o teste: UI-10/UI-11 em `unit/components/tile-inspector.dom.test.tsx`.
- Protocolo seguido: cada correção fez o `it.fails` falhar ("Expect test to fail") antes da promoção.

## Estado após a Sprint 01

- **Ainda pendentes (6 `it.fails`)**: KD-01, KD-03, KD-04, KD-06, KD-12, KD-19.
- **Promovidos na Sprint 01 (3)** — evidência apagada, regra desejada como teste normal:
  KD-02 → `unit/components/mayor-panel.dom` UI-20..22 ·
  KD-13 → `unit/components/game-page.dom` UI-30..34 (+ E2E-04 exige o cartão de falha) ·
  KD-14 → `integration/persistence` PER-06..08 (+ `unit/economy` ECO-32..35).
  `ui.dom.test.tsx` ficou vazio e foi removido.
- Protocolo: as três regras desejadas passaram a falhar como `it.fails` ("Expect test to fail")
  depois da correção, e só então foram promovidas.

## Redistribuição (2026-12-14, D-13 — só documentação)

- **KD-06 → Sprint 00.4** (antecipado da 07). Por autorização do proprietário, só o **rótulo** do `describe`
  em `server.test.ts` passou a citar "Sprint 00.4". As asserções e o `it.fails` continuam iguais até a correção efetiva.
- Na promoção, a regra desejada é reformulada por mudança de contrato aprovada (D-10/D-15). São verificados:
  ausência de duplicação, equivalência entre frequências de requisição para a mesma sequência de atividade
  e ausência, limite de 24 h por ausência, preservação do acumulado, independência da renderização e
  consistência entre abas (`docs/sprints/SPRINT_00.4.md` §11).
- Distribuição vigente: KD-01 → 02 · KD-03, KD-12, KD-19 → 03 · KD-06 → 00.4 · KD-04 → 13.

## Convenção

Cada defeito `KD-xx` tem dois testes:

1. **Evidência** (`it(...)`) — fixa o comportamento atual defeituoso e prova que
   a falha do item 2 acontece *pelo motivo descrito*, e não por erro de setup.
2. **Regra desejada** (`it.fails(...)`) — assertiva do comportamento correto.
   Hoje ela falha, então o Vitest a reporta como aprovada ("expected failure").

## Quando o defeito for corrigido (na sprint responsável)

O `it.fails` passará a ser satisfeito → o Vitest o reporta como **falha**
("Expect test to fail") e a suíte fica vermelha. Isso obriga a:

1. mover a regra desejada para `tests/unit` ou `tests/integration` como `it(...)` normal;
2. apagar o teste de evidência correspondente;
3. atualizar `docs/BASELINE_0.6.0.2.md` (matriz) e `docs/PROGRESSO.md`.

Nunca transformar um `it.fails` em `it.skip`, nem apagar sem promover.
O catálogo completo está em `docs/BASELINE_0.6.0.2.md` (seção "Defeitos conhecidos").

## Estado após a Sprint 02 (2026-12-14)

- **Ainda pendentes (5 `it.fails`)**: KD-03, KD-04, KD-06, KD-12, KD-19.
- **Promovido na Sprint 02 (1)**: KD-01 → `unit/clock` CLK-14..16. A evidência (21 000 ms → 20 min) foi apagada.
- Protocolo: depois da correção (aritmética inteira em `createGameClock`), o `it.fails` passou a falhar
  ("Expect test to fail") e a evidência também. Só então a regra foi promovida.
- Distribuição vigente: KD-03, KD-12, KD-19 → 03 · KD-06 → 00.4 · KD-04 → 13.

## Registro na Sprint 02.1 (prompt 12)

- **Novo: KD-22** → Sprint 03 (`server.test.ts`): `DEMOLISH` de residência ocupada deixa moradores órfãos.
  Evidência + `it.fails`. Nenhum dado corrigido; o save oficial não é alterado.
- **Pendentes (6 `it.fails`)**: KD-03, KD-04, KD-06, KD-12, KD-19, KD-22.
- Distribuição vigente: KD-03, KD-12, KD-19, KD-22 → 03 · KD-06 → 00.4 · KD-04 → 13.

## Sprint 02.1 (prompt 21): KD-22 antecipado e corrigido

- **KD-22 promovido.** A regra desejada virou `tests/integration/kd22-demolish.test.ts` CID-I-30 (+ CID-I-31..40), e as 3 evidências foram apagadas.
- Protocolo seguido: com a correção, o `it.fails` falhou ("Expect test to fail") e as 3 evidências também. Com o motor antigo, 8 dos 11 testes novos falham.
- **Pendentes (5 `it.fails`)**: KD-03, KD-04, KD-06, KD-12, KD-19 (intactos).
- Distribuição vigente: KD-03, KD-12, KD-19 → 03 · KD-06 → 00.4 · KD-04 → 13.
