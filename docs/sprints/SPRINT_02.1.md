# Sprint 02.1 — DebugTools: God Mode, Simulation Control Center e Runtime Editor

**Destino:** 0.7.0 (ferramenta interna; versão do jogo inalterada) | **Pré-requisito:** Sprint 02 aprovada tecnicamente | **Status:** **AGUARDANDO VALIDAÇÃO** (implementada em 2026-12-14; ver "Registro de implementação")

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, inserida pelo proprietário (prompt 9) entre a 02 e a 00.3. Não inicie a 00.3. Preserve todo o comportamento do jogo fora do escopo.

## Objetivo
Criar a ferramenta oficial de manipulação, depuração e validação das mecânicas (F4), com controles **reais** sobre cenários experimentais isolados, registros extensíveis (módulos, parâmetros, comandos, eventos, entidades, cenários), contratos JSON de exportação/importação e uma regra permanente de integração para as sprints futuras.

## Requisitos do proprietário (resumo)
- Painel F4 independente do F3; ferramenta interna; autorização **no servidor** (nunca só no front, no F4 ou no `NODE_ENV`).
- Controles com efeito real e verificável; categorias futuras visíveis e **bloqueadas** (nome, descrição, versão, sprint, dependências, estado); desbloqueio progressivo, inclusive item a item.
- Comandos autoritativos nunca atingem cidades reais; somente cenários experimentais.
- Tempo: pausar, velocidades, ticks, avançar minutos→anos, ir para horário/dia, escolhendo as consequências processadas; rebobinar só por snapshot (replay na 00.4).
- Economia, balanceamento (coeficientes da Sprint 01), população, felicidade, construções, vias, God Mode, eventos, presets.
- Snapshots, desfazer/refazer, histórico completo, idempotência, revisão esperada, limites.
- Contratos JSON A (patch), B (cenário) e C (regressão), sem credenciais; importação sempre com prévia e nunca executando código.
- Validação da Sprint 02 com o DebugTools (relógio visual).
- Compatível com a migração para Supabase/PostgreSQL.
- Seção "Integração com DebugTools" no `PROMPT_MESTRE.md`; roadmap com 53 sprints.

## Critérios de aceite
1. Nenhum controle falso: todo comando de servidor do registro tem handler real (DBG-03, DBG-I-37).
2. Autorização no servidor e cidades reais intactas (DBG-23, DBG-I-01..11).
3. Efeitos reais por área, com testes de integração (DBG-I-12..31).
4. Contratos A/B/C, replay determinístico e regressão (DBG-18..22, DBG-I-17, DBG-I-32..35).
5. Coeficientes padrão idênticos aos da Sprint 01 e suíte anterior intacta (DBG-I-38, BAL-01..03).
6. Desempenho com 2.000 cidadãos e 1 ano de simulação (DBG-I-39).
7. Documentação: `docs/DEBUGTOOLS*.md`, matriz de módulos (DBG-25), roteiro conjunto 02 + 02.1.

## Registro de implementação (2026-12-14)

**Base:** `newArena` @ `8e65c19` (merge do PR #10). Versão inalterada (0.6.0.2). Sem migration, deploy ou dependência nova. Nenhuma variável foi cadastrada na Vercel.

### Entregas
| Área | Arquivos | Observação |
|---|---|---|
| Registros | `lib/debug/registry/{modules,commands,parameters,index}.ts`, `lib/debug/types.ts`, `lib/debug/version.ts` | 50 módulos (10 ✅, 8 🟡, 32 🔒), 42 comandos (39 de servidor, 3 locais), 16 parâmetros (7 substituíveis no cenário), 12 eventos (4 reais), 5 inspetores, 4 presets. Matriz: `docs/DEBUGTOOLS_MODULOS.md` |
| Rota | `app/api/debug/route.ts` | GET status/cenário/exportação; POST envelope de comando; 413 acima de 900 KB |
| Segurança | `lib/debug/server/access.ts`, `rateLimit.ts`, `lib/debug/validation.ts` | `docs/DEBUGTOOLS_SEGURANCA.md` |
| Motor de cenários | `lib/debug/server/engine.ts` | Reutiliza as regras do jogo; integridade depois de cada comando; gerador com semente por comando |
| Persistência | `lib/debug/server/service.ts` | `debugSandboxes`, `debugSnapshots`, `debugUsers`; transações; até 5 cenários |
| Tempo | `lib/debug/time.ts`, `lib/debug/visualClock.ts` | Relógio virtual do cenário; relógio visual local para a Sprint 02 |
| Contratos | `lib/debug/contracts.ts`, `exporters.ts`, `invariants.ts` | `docs/DEBUGTOOLS_CONTRATOS.md` |
| Interface | `components/debug/{DebugTools,CommandForm,panels,useDebugTools}.tsx/ts`; `GameShell.tsx` monta `<DebugTools />` | Formulários gerados pelo registro; bloqueios explicados por `disabledReasonFor` |
| Cena | `CityScene.tsx`, `useDayNightVisual.ts`, `CameraController.tsx` | Céu e janelas usam `visualClockNow` (idêntico ao real no modo "real"); evento `polycity:camera-focus` |
| Cliente HTTP | `lib/api/client.ts` | `apiRequestRaw` devolve `{status, body}` sem converter 4xx em exceção (necessário para recusas e 409) |

### Mudanças no motor do jogo (sem alterar regras)
- `lib/game/balance.ts`: `BudgetCoefficients`, `DEFAULT_BUDGET_COEFFICIENTS` (mesmos valores da Sprint 01), `resolveBudgetCoefficients`, `BudgetFlow`.
- `lib/game/economy.ts`: `computeBudget`/`applyBudgetTicks` aceitam coeficientes e fluxo **opcionais**; sem eles, o cálculo é o mesmo.
- `lib/game/server.ts`: funções puras exportadas (`reconcileCityDoc`, `applyActionToCityDoc`, `buildNewCityDoc`, `settleHousehold`, `cityDocToState`, `readOwnCityDocForClone`, `roadStatusForWear`) e `EngineOptions` opcional (coeficientes, fluxo, desgaste/rotina congelados, aleatoriedade com padrão `Math.random`). As rotas do jogador chamam sem opções.
- Toda a suíte anterior continua passando sem alteração de expectativa (exceto a regex do UI-40, que agora aceita `visualClockNow(start, Date.now())` como fonte do instante, mantendo a exigência de `getDayNightState`).

### Decisões técnicas
- **Regras do Firestore:** continuam deny-all e byte a byte iguais às de produção (RUL-07). As coleções `debug*` são acessadas só pelo Admin SDK.
- **População:** limite de 2.500 cidadãos por cenário (documento de 1 MiB do Firestore). 10 mil–100 mil ficam bloqueados até a 00.3.
- **Rebobinar:** só por snapshot. Replay até instante arbitrário bloqueado até a 00.4. Nenhum timestamp é subtraído.
- **Determinismo:** o replay usa um gerador com semente por comando. O jogo real continua com `Math.random`. As tolerâncias padrão do JSON C não foram afrouxadas para obter verde.
- **Versão do registro:** conferida de forma exata na importação (arquivo de outra versão é recusado e deve ser reexportado).

### Testes automatizados (resultados reais, sandbox)
- `pnpm lint` e `pnpm typecheck`: 0 problemas.
- Vitest: **522 aprovados + 5 falhas esperadas (527)** em 42 arquivos. Novos: DBG-01..25, DBG-I-01..39, CLK-29..31, UI-45..49.
- DBG-I-39 (2.000 cidadãos + 365 dias em passos diários): ~6 s, documento < 900 KB.
- `pnpm test:matrix`: 527 casos (área "DebugTools (Sprint 02.1)" com 64). `CI_GATE_BUILD=offline pnpm test:ci`: **APROVADO** (typecheck, lint, cobertura, pendentes, build com a rota `/api/debug`).
- E2E, WebKit e emuladores: CI. No sandbox, **não executados**.
- Falhas esperadas preservadas: KD-03, KD-12, KD-19 → 03 · KD-06 → 00.4 · KD-04 → 13.

### Roteiro de validação manual
`docs/ROTEIRO_VALIDACAO_MANUAL.md` §10 (conjunto com a Sprint 02, §8). **Não executado.**

### Riscos e pendências
- Ativar em ambiente hospedado exige que o proprietário cadastre `DEBUGTOOLS_ENABLED`/`DEBUGTOOLS_ALLOWED_UIDS`. Recomendação: allowlist mínima e desativar depois.
- O limite de taxa é por instância do servidor (memória). Em vários servidores, o limite efetivo é multiplicado; aceitável para uma ferramenta interna com allowlist. Revisar na 00.5 (observabilidade).
- Desempenho do relógio visual acelerado em GPU real: validação manual.
- A 00.3 deve portar `service.ts` para PostgreSQL (tabelas `debug_*` com RLS deny-by-default).
