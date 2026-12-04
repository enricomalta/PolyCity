# Checkpoint consolidado — Sprints 00 e 00.1 (baseline 0.6.0.2)

> Resumo para retomar o trabalho. Fonte detalhada: `docs/BASELINE_0.6.0.2.md`
> (§1–10), `docs/sprints/SPRINT_00.1.md` (§4–7) e `docs/PROGRESSO.md`.
> **Versão inalterada: 0.6.0.2** (`package.json` `my-project` 0.1.0).

## 1. Estado

| Item | Valor |
|---|---|
| Branch de desenvolvimento | **`newArena`** (oficial). As Sprints 00/00.1 foram feitas na branch de transporte `arena/f632fb0c-polycity` e integradas em `newArena` por PR com merge commit (histórico preservado) |
| Base | `986e8cbd448412105d475e947b73c0e4a5a5c802` (`newArena`) |
| Commit da consolidação | mensagem `v0.6.0.3: establish documentation, automated tests and technical baseline` (rótulo definido pelo proprietário; a versão do jogo **não** muda). O hash está no `git log` e no relatório de entrega |
| Status das Sprints 00 e 00.1 | itens executados aprovados tecnicamente; **aguardando a validação local/manual do proprietário** |
| Sprint 01 | **não iniciada**; depende da aprovação do proprietário |
| Produção | intocada: sem deploy, sem alteração de regras do Firebase, sem merge na `main`. O workflow de CI está versionado e roda no GitHub Actions a cada push (só leitura, sem secrets e sem deploy) |

## 2. Antes × depois

| Verificação | Baseline (`986e8cb`) | Após 00 + 00.1 |
|---|---|---|
| `pnpm typecheck` | exit 2, **22 erros** (mascarados por `ignoreBuildErrors`) | exit 0, 0 erros; o build também valida tipos (P-02) |
| `pnpm lint` | exit 1, `eslint: not found` | exit 0, ESLint 9, todas as regras `error` |
| Testes automatizados | inexistentes | **324 aprovados + 9 falhas esperadas = 333** |
| Cobertura (linhas / branches) | — (Sprint 00: 34,86% / 29,65%) | 39,79% / 37,48%; `lib/game` 92,82% / 85,60% |
| `pnpm build` | exit 1 (Google Fonts sem rede, ambiental) | idem no sandbox; `pnpm build:offline` exit 0 |
| Gate local `CI_GATE_BUILD=offline pnpm test:ci` | — | **APROVADO** |
| Auth Emulator (`test:emulator:auth`) | — | 4/4 (estável após a correção do AEM-02) |

## 3. Entregas

**Sprint 00 (documentação e infraestrutura):**

- Documentos em `docs/`: ARQUITETURA, MODELO_DE_DADOS, SIMULACAO, API_E_SEGURANCA,
  TESTES, BASELINE, PROGRESSO, CHANGELOG e MATRIZ (gerada). Também o `README.md`.
- Vitest (unit, integração, regressões pendentes), RTL, Playwright (smoke Chromium
  desktop e iPhone 12 Pro emulado; WebKit em projeto separado) e Emulator Suite com
  guardas `demo-*`.
- Catálogo de 21 defeitos conhecidos (KD-01..KD-21; o KD-21 foi achado na 00.1), cada
  um com par evidência + `it.fails`.
- Proposta de CI em `.github/workflows/ci.yml`, não publicada.

**Sprint 00.1 (saneamento técnico):**

- KD-15: 22 → 0 erros de tipo, sem `any`, `@ts-ignore` nem exclusões.
- KD-16: ESLint 9 com 0 problemas.
- KD-05 e KD-17: escrita transacional.
- KD-07..11 e KD-18: validação de entrada (400/404 em vez de 500).
- KD-20: perfil preservado ao criar a cidade.
- KD-21: hook condicional no `TileInspector`.
- P-03: ponte do Auth Emulator com guarda fail-closed.
- P-04: auditoria das regras.

**Validação final da 00.1:**

- P-02 (`ignoreBuildErrors` removido).
- P-04 encerrada: `firestore.rules` é idêntico à produção (deny-all), protegido pelo
  RUL-07.
- Análise completa de KD-12 e KD-13.
- EMU-13..16: concorrência com transações reais, escritos e pendentes de Java.
- Revisão da CI: Temurin 21, pnpm 9.15.9, agregador `ci-ok`.
- `docs/VALIDACAO_LOCAL.md` para Windows.
- Scripts compatíveis com Windows e testes RUL-* aceitando CRLF.
- Correção dos testes instáveis AEM-02 e EMU-02.

**Consolidação:**

- Distribuição dos KD remanescentes por sprint (§4).
- Regra de commit e push ao fim de cada sprint em `docs/PROMPT_MESTRE.md`.
- Este checkpoint.
- Commit e push autorizados pelo proprietário.

## 4. Defeitos

- **Corrigidos (12):** KD-05, 07, 08, 09, 10, 11, 15, 16, 17, 18, 20, 21. Os testes foram
  promovidos ao gate.
- **Abertos (9),** com `it.fails` intacto e sprint de destino definida pelo
  proprietário:

| Sprint | KD |
|---|---|
| 01 | KD-02 (previsão do Gabinete), KD-13 (erro de carga → criação), KD-14 (save legado → 500) |
| 02 | KD-01 (relógio perde 1 min em fronteiras) |
| 03 | KD-03 (spawn ignora utilidades), KD-12 (MOVE sem regra de terreno: corrigir para **todas as construções**, com terreno, ocupação e conectividade, **sem antecipar o relevo da 0.8**), KD-19 (mensagem corrompida no MOVE) |
| 07 | KD-06 (desgaste das vias depende do acesso) |
| 13 | KD-04 (opinião com 6 de 12 dimensões) |

## 5. Propostas

| ID | Estado |
|---|---|
| P-01 ESLint | ✅ aplicada |
| P-02 remover `ignoreBuildErrors` | ✅ aplicada |
| P-03 Auth Emulator | ✅ aplicada e executada (Firestore Emulator pendente de Java) |
| P-04 regras deny-all | ✅ encerrada como desnecessária (produção idêntica) |
| P-05 metas graduais de cobertura | ⏳ proposta |

## 6. Pendente até a validação local do proprietário (não executado; não simulado)

| Verificação | Como | Esperado |
|---|---|---|
| `pnpm test:emulator` (EMU-01..16: persistência, regras deny-all, concorrência real) | `docs/VALIDACAO_LOCAL.md` §8.2 (Java 21) | 16/16 |
| E2E-10 (fluxo completo) | §8.3 | 1 aprovado |
| `pnpm test:e2e:webkit` | §8.4 | 4 aprovados, 1 pulado |
| `pnpm test:e2e` (reexecução) | §8.4 | 12 aprovados, 3 pulados |
| `pnpm build` com Google Fonts | §7 | exit 0 |
| Jogo manual no emulador + mobile + Safari real + visual 3D | §8.5 e `docs/BASELINE_0.6.0.2.md` §9.6 | sem erros fora dos KD conhecidos |

Essas verificações continuam **pendentes** até o proprietário apresentar os
resultados reais.

## 7. Regras vigentes para as próximas sprints

- Uma sprint por vez. A próxima só começa com aprovação explícita.
- Ao final de cada sprint, com os testes automatizados aprovados: commit e push na
  branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint").
- Sem merge na `main`, sem deploy, sem publicar regras do Firebase ou workflow sem
  autorização.
- Manter a suíte cumulativa. Promover o `it.fails` quando o KD for corrigido. Nunca
  remover ou afrouxar testes.
- Versão só muda nos gates de release (Sprints 16 e 20).
