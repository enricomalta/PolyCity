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
| Registros | `lib/debug/registry/{modules,commands,parameters,index}.ts`, `lib/debug/types.ts`, `lib/debug/version.ts` | 50 módulos (10 ✅, 8 🟡, 32 🔒), 43 comandos (40 de servidor, 3 locais; `game.action` adicionado no prompt 11), 16 parâmetros (7 substituíveis no cenário), 12 eventos (4 reais), 5 inspetores, 4 presets. Matriz: `docs/DEBUGTOOLS_MODULOS.md` |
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
- Após o prompt 11 (integração do cenário ativo): **544 aprovados + 5 falhas esperadas (549)** em 44 arquivos. Novos: ASC-01..12, ASU-01..07, DBG-I-40..42.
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

## Correção funcional (prompt 11): integração do cenário ativo com o jogo

Status: **AGUARDANDO VALIDAÇÃO**. Autorização do proprietário: opção A (um único comando novo, `game.action`, extensão aditiva do registro 42 → 43; envelope e formatos A/B/C inalterados).

### Diagnóstico (causa)
1. **Duas fontes de estado sem ligação.** O `GameProvider` (`hooks/useGame.tsx`) só carregava a cidade oficial (`/api/cities/me`). O cenário existia apenas no hook do F4 (`useDebugTools`), em estado local: HUD, CityScene, TrafficSystem, Inspetor e Gabinete nunca o viam. Fechar o F4 descartava o cenário.
2. **Relógio do jogo = relógio real.** HUD, `useGameClock` e o céu (`visualClockNow` em modo real) usavam `Date.now()`; pausa, velocidade e "ir para 18:00" do cenário mudavam só o documento do servidor. Por isso o preset Entardecer aparecia no histórico sem mudar a luz.
3. **Comandos com efeito invisível.** `roads.setWear 100` gravava no cenário (HTTP 200), mas a cena desenhava a via da cidade oficial.
4. **Ações automáticas na cidade errada.** OCCUPY/ARRIVE_* (tráfego) e SYNC_TIME_STAGE (timer de 1 Hz) continuavam indo para a cidade oficial com o cenário "aberto", e as ações do menu (construir, demolir, Gabinete) também.

### Arquitetura da integração
- `lib/debug/activeScenario.ts` — **fonte ativa única** (store externo): `activateScenario` (seleção explícita no F4), `receiveScenarioView` (só o cenário ativo e revisão ≥ atual; respostas atrasadas ou de cenário já descarregado são descartadas), `deactivateScenario`, `sourceNow(realNow)` (oficial = instante real; cenário = instante virtual: pausado congela, velocidade multiplica). Escopo por aba (id em `sessionStorage`, sobrevive ao F5).
- `hooks/useGame.tsx` — `city`/`state` expostos a todos os componentes vêm da fonte ativa; o estado oficial fica guardado à parte e **nunca** recebe dados do cenário. Todas as ações passam por `performAction`, que decide a rota no instante da chamada: cenário → `game.action`; oficial → `/api/cities/me/actions`. `updatePolicy`/`renameCity` → `SET_POLICY`/`RENAME_CITY` no cenário. Com cenário ativo, OCCUPY/ARRIVE_* e SYNC_TIME_STAGE não saem do navegador. Sincronização do cenário a cada 5 s em execução (15 s pausado) e ao focar a aba; 404/403 → volta à oficial. Ao sair, a cidade oficial é relida do servidor.
- `services/game/scenarioGameService.ts` — transporte do cenário (`/api/debug`): `game.action` com `commandId` e `expectedRevision`; 409 → recarrega a visão (o comando não é aplicado duas vezes).
- `lib/debug/server/engine.ts` — `game.action`: valida com `lib/game/validation.ts` e executa a ação pelo mesmo motor de `lib/game/server.ts` (`BUILD` = `buildings.build`, inclusive God Mode). Recusa ações automáticas. Revisão, histórico, desfazer/refazer e replay como os demais comandos.
- Relógios: `sourceNow` em `visualClock` (céu, luz e janelas do CityScene), `GameHUD`, `useGameClock` e indicador. O override visual do F4 (fixo/acelerado) continua prevalecendo.
- `roadStatus` passou de `CityScene.tsx` para `lib/game/roadRender.ts` (mesma lógica), para que os testes conferam o mesmo valor que a cena desenha.
- `components/hud/ActiveScenarioIndicator.tsx` — pílula discreta "Cenário" (nome, relógio do cenário, pausado/velocidade, **Sair**) no jogo e no Gabinete; única mudança de layout.
- F4: `useDebugTools` passou a ler/escrever a fonte ativa (sem estado próprio do cenário). Fechar o F4 não descarrega o cenário.

### Diagnóstico de integridade (os 4 problemas) — somente diagnóstico, nada corrigido
- **Invariante violada:** `referentialIntegrity` — 4 cidadãos com `homeBuildingId` de uma construção inexistente ("Cidadão c_… mora em construção inexistente (b_…)").
- **Causa reproduzida:** a ação `DEMOLISH` do jogo (`lib/game/server.ts`) remove uma residência **ocupada** sem remover/realojar os moradores (a ação `VACATE` faz isso). Reproduzido em ASC-12 com a rota oficial.
- **Origem:** a **cidade oficial**. `cloneOwnCity` copia os dados como estão (não cria nem corrige problemas). O painel agora mostra, por problema, a invariante e a origem calculada (`diagnoseIntegrityOrigin`: `OFFICIAL_CITY` se o mesmo problema existe na cidade oficial carregada; `SCENARIO` se não existe ou se o cenário não é cópia; `UNKNOWN` sem referência), em `dbg-integrity-details`.
- **Não corrigido de propósito:** limpeza dos dados e mudança no `DEMOLISH` alteram regra do jogo e dados do jogador → decisão separada do proprietário.

### Testes (resultados reais, sandbox)
- `tests/integration/active-scenario.test.tsx` (ASC-01..12): árvore real do jogo (GameProvider + GameHUD + F4 + indicador + Gabinete) em DOM, com `lib/api/client` ligado aos **route handlers reais** e ao motor real sobre o Firestore em memória — nenhuma resposta simulada. Uma sonda calcula o que o Canvas desenha com as mesmas funções (`getDayNightState(start, visualClockNow(start, agora))`, `useDayNightVisual`, `roadStatus`). Cobre os 13 comportamentos exigidos.
- `tests/unit/activeScenario.test.ts` (ASU-01..07): `sourceNow` sem cenário/pausado/velocidade, reconciliação por revisão, escopo da aba, relógio visual e `diagnoseIntegrityOrigin`.
- `tests/integration/debugtools.test.ts` (DBG-I-40..42): `game.action` para todas as ações cobertas, recusa de automáticas/inválidas, desfazer/refazer e replay.
- Teste de mutação manual: quebrar a fonte ativa no `useGame`, o roteamento de ações ou o relógio do HUD faz ASC falhar (6, 2 e 2 casos).
- **Não executado:** E2E em navegador real (Playwright) do fluxo do cenário. O F4 exige uid previamente na allowlist e o login do navegador cria contas anônimas com uid aleatório; automatizar isso exige mudar autenticação/segurança, fora do escopo autorizado. Coberto pelo roteiro manual §11.

### Roteiro manual
`docs/ROTEIRO_VALIDACAO_MANUAL.md` §11. **Não executado.**

## Prompt 12 — merge do PR #13, diagnóstico do cenário do proprietário e pendências

- **Merge autorizado:** PR #13 → `newArena` com `--merge` (commit `59e6d45`); CI pós-merge verde (run 49442470422, 9 jobs). **Não é a homologação da Sprint 02.1** (continua AGUARDANDO VALIDAÇÃO).
- **Indicador de integridade:** "N problema(s) de integridade" agora é um botão (`dbg-integrity-toggle`, `aria-expanded`), **recolhido por padrão**. Ao expandir, lista cada item real de `sandbox.integrity.issues` com origem, **tipo** (`code`), **entidade afetada** (`entity`) e **descrição** (`message`); a explicação da invariante fica no tooltip. Nada é ocultado, filtrado ou corrigido.

### Diagnóstico — dados do proprietário
| Fato informado | Explicação |
|---|---|
| 4 × `referentialIntegrity` → construção inexistente `b_bfdryauc` (cidadãos `c_mso12qz8`, `c_91kga865`, `c_g5bs0gka`, `c_r6x32knq`) | Mesma assinatura do `DEMOLISH` de residência ocupada (reproduzido em KD-22 e ASC-12) |
| 36 cidadãos × população derivada 32 | A população vem das residências ocupadas (`deriveState`), não da lista de cidadãos. 36 − 32 = 4 = exatamente uma `HOUSE` (população 4) removida com os moradores mantidos |
| Histórico do cenário sem demolição | O motor do cenário **recusa** qualquer comando que aumente o número de falhas de integridade; a cópia (`cloneOwnCity`) é um `structuredClone` do documento oficial e a reconciliação inicial não remove construções. Logo, os 4 problemas existiam **antes** da cópia |
| — | No servidor do jogo, o único caminho que remove uma residência é `DEMOLISH` (BUILD só acrescenta; MOVE mantém o id). `VACATE` remove moradores; `DEMOLISH` não |
| Estrada `b_novtl83a` (31,17): desgaste 100, `closed=true`, `roadCondition=CLOSED` no JSON, sem efeito no jogo | Causa 3 do prompt 11 (a cena desenhava a cidade oficial). Corrigido no PR #13: com o cenário ativo, a cena usa `roadStatus` do estado do cenário (ASC-04) |

**Conclusão:** origem = **cidade oficial** (uma casa ocupada foi demolida pelo jogo normal em algum momento). Efeito colateral: os órfãos seguem empregados (ocupam vagas), mas não pagam impostos nem consomem (`computeBudget` ignora quem não tem casa). **Nada foi corrigido** e o save oficial não foi alterado.

**Roadmap:** a correção já está prevista no prompt da **Sprint 03** ("Demolição residencial não deve deixar residentes órfãos"), sem KD nem teste. Registrado como **KD-22** (→ 03) com evidência + `it.fails` em `tests/regression/pending/server.test.ts`. A limpeza dos saves existentes exige reconciliação/migração aprovada pelo proprietário (a 00.3 também prevê FK com regra de demolição explícita).

### Pendências registradas (não corrigidas agora, por decisão do proprietário)
1. Compatibilidade retroativa dos arquivos JSON quando a mudança no registro for exclusivamente aditiva (hoje a versão do registro é conferida de forma exata: 02.1.0 é recusado em 02.1.1).
2. KD-22 — integridade referencial após demolir residência ocupada (Sprint 03; saves existentes: migração aprovada).
3. Validação manual do cenário ativo (`docs/ROTEIRO_VALIDACAO_MANUAL.md` §11).
4. E2E reais do DebugTools no navegador, em ambiente de teste autorizado, sem enfraquecer a segurança de produção.
5. Auditoria completa e eliminação de redundâncias na interface.

### Testes
- Vitest: **545 aprovados + 6 falhas esperadas (551)** (KD-22 acrescentado; os 5 anteriores intactos). ASC-12 passou a verificar o indicador recolhido por padrão, a expansão e tipo/entidade/descrição de cada item.

## Prompt 13 — integridade "duplicando" a cada cenário e rolagem do DebugTools

### A. Investigação: os problemas de integridade acumulam a cada novo cenário?
**Resultado: o defeito de acúmulo NÃO se reproduz no código.** O caminho foi verificado de ponta a ponta (servidor, persistência e UI) com uma cidade oficial com **4 inconsistências conhecidas** (4 cidadãos órfãos de `b_bfdryauc`) e 8 cidadãos.

| Pergunta | Evidência | Resposta |
|---|---|---|
| Cidadãos duplicados? | DBG-I-43 e ASC-13: cada cenário tem 8 ids, 8 únicos e os mesmos ids da oficial | Não |
| Acumula entre cenários diferentes? | 5 criações seguidas → `debugSandboxes/*`.integrity = 4, 4, 4, 4, 4. Os anteriores continuam com 4 | Não |
| A reconciliação do `syncClock` na clonagem cria inconsistências? | `reconcileCityDoc` não cria nem remove cidadãos nem residências (só desgaste, orçamento e rotina). Salto de 1 dia com toda a simulação ligada entre as criações → continua 4 | Não |
| O cenário copia a oficial ou reaproveita o anterior? | `sandbox.create` com `cloneOwnCity` lê `cities/{uid}` (`readOwnCityDocForClone`, `structuredClone`) e não lê nenhum cenário. Criar pela UI **com outro cenário ativo e rodando** → ids iguais aos da oficial | Copia a oficial |
| A UI mostra o mesmo que o backend? | ASC-13: a contagem do indicador e as linhas da lista = `debugSandboxes/*`.integrity.issues de cada cenário. A UI lê `sandbox.integrity.issues` sem somar nada | Sim |
| Criar cenário altera a oficial? | `cities/{uid}` fica igual (`toEqual`) com 0 escritas em DBG-I-43 e ASC-13 | Não |

Outros caminhos conferidos: o motor do cenário **recusa** qualquer comando que aumente o número de problemas; nenhuma leitura ou poll grava integridade; `useGame` não envia nada a `/api/cities/*` com cenário ativo (OCCUPY e ARRIVE_* automáticos ficam bloqueados).

**Explicação mais provável para 4 → 32 (a confirmar com o JSON do proprietário):**
- cada cenário é uma foto da cidade oficial **no momento da criação**;
- na oficial, o único caminho que cria órfãos é o **KD-22**: DEMOLISH de residência ocupada mantém os moradores, que somam +4 por HOUSE, +3/+5 por casa de baixa/média renda e +14 a +30 por prédio;
- se a oficial sofreu demolições desse tipo entre uma criação e outra, cada cenário **novo** nasce com mais problemas e os antigos ficam como estavam. Isso parece "duplicar a cada cenário", mas é a oficial crescendo. Exemplo: 28 a mais equivale a 7 casas;
- não há código que dobre problemas.

**Como confirmar:** o botão **Copiar JSON** (abaixo) exporta `official.issues` (contagem atual da oficial carregada na aba, sem teto) e `byOrigin`.
- `byOrigin.OFFICIAL_CITY = 32` com `official.issues ≥ 32` confirma a hipótese do KD-22. Continua sem correção automática, como decidido.
- `byOrigin.SCENARIO > 0` indica outro defeito. Nesse caso, o JSON enviado é a evidência para investigar.

Não confundir com o KD-22: este prompt só verificou que a criação de cenários não acumula. O KD-22 segue para a Sprint 03, sem tocar nos dados oficiais.

### B. Rolagem do DebugTools (defeito confirmado e corrigido)
**Causa:**
- o resumo do cenário (`StateSummary`, com a lista de integridade) fica na **barra fixa superior** (`shrink-0`), fora da área rolável;
- com 32 itens expandidos, a barra crescia além da janela (`overflow-hidden`), empurrava categorias, histórico e rodapé para fora e não tinha rolagem própria.

Medido no Chromium com o HTML real do painel e o CSS do Tailwind compilado de `app/globals.css`:
- **antes:** com 32 itens, o último era inalcançável e o rodapé ficava fora do painel nos modos normal, maximizado e redimensionado;
- **depois:** o último item é alcançável e cabeçalho e rodapé ficam visíveis nos 4 tamanhos (380×560, 300×360, 1264×784 e 280×280).

**Correção (só apresentação, mesmo visual):**
- **Barra superior** (`dbg-topbar`): coluna flexível limitada a **55% da janela**, valendo para os modos normal, maximizado e redimensionado. A busca fica fixa.
- **Detalhe do resumo** (`dbg-state-details`): contêiner rolável próprio (`overflow-y-auto` + `overscroll-contain`). O botão do resumo continua visível.
- **Rolagem e o jogo:** a roda e o toque dentro do painel não propagam para o jogo (`onWheel`/`onTouchMove` com `stopPropagation` + `overscroll-contain`). A câmera (OrbitControls) escuta só o contêiner do Canvas.
- **Copiar JSON** (`dbg-integrity-copy`, visível com a lista aberta): copia o relatório completo `polycity-integrity-report` v1, gerado por `buildIntegrityReportJson`. Ele contém:
  - todas as inconsistências, com código, invariante, entidade, mensagem, origem e explicação;
  - os totais por código e por origem;
  - a contagem real da oficial;
  - se a área de transferência estiver indisponível, o relatório é baixado como arquivo.
- Nenhum item é limitado, ocultado ou corrigido.

**Observação registrada (não alterada, decisão do proprietário):** `checkIntegrity` guarda no máximo **50** itens em `sandbox.integrity.issues`, um teto anterior à 02.1 por causa do tamanho do documento.
- Com mais de 50 problemas, o indicador mostraria 50, e a recusa de comandos (que compara contagens) deixaria de perceber aumentos acima do teto.
- Com 32 problemas o teto não se aplica.
- O relatório JSON já calcula a contagem da oficial sem teto.
- Guardar o total real no documento muda o contrato da `SandboxView` e depende de autorização. → **Resolvido no prompt 14** (extensão aditiva autorizada; ver abaixo).

### Testes
- **DBG-I-43** (servidor, `tests/integration/debugtools.test.ts`): 5 cenários da mesma oficial com 4 inconsistências. Cada um tem exatamente 4 e os mesmos 8 ids, sem duplicatas. O cenário anterior avança 1 dia e retoma entre as criações. Os documentos persistidos têm 4 cada. A oficial fica igual, com 0 escritas.
- **ASC-13** (UI real → rotas reais): as mesmas 5 criações pelo formulário do F4, **com o cenário anterior ativo e rodando**. O indicador e a lista são iguais ao backend a cada passo, e a oficial fica intacta.
- **ASC-14:** 32 inconsistências, todas no DOM e dentro do contêiner rolável; barra limitada; roda não vaza; Copiar JSON leva as 32 com origem e contagem da oficial.
- **ASU-08:** relatório JSON completo, com a contagem da oficial sem teto (60).
- Vitest: **549 aprovados + 6 falhas esperadas (555)**; os 6 `it.fails` anteriores estão intactos.

## Prompt 14 — merge do PR #15 e contagem real de integridade (extensão aditiva autorizada)

- **Merge autorizado:** PR #15 → `newArena` com `--merge` (commit `94adc83`); CI pós-merge verde (run 49532543608, 9 jobs). **Não é homologação.**

### Defeito latente confirmado: recusa por contagem truncada
`checkIntegrity` guarda no máximo 50 itens, e a recusa de comandos comparava `issues.length` antes e depois. Com mais de 50 inconsistências, um comando que **piorava** a integridade passava: 50 → 50.
- **Reproduzido:** DBG-I-44 e DBG-I-46 falham com a regra antiga. Num cenário com 60 órfãos, demolir uma casa ocupada (+4 órfãos) era **aceito**.
- **Correção:** `integrityCountOf(sb)` recalcula a quantidade **real** do estado antes e depois; a recusa usa só esse número e informa "N → M" na mensagem.
- **Diagnóstico de origem:** passou a comparar com a cidade oficial **completa** (`collectIntegrityIssues`). Antes, acima de 50, itens da oficial podiam aparecer como "surgiu no cenário".

### Extensão aditiva do contrato (compatível)
- **`IntegrityReport`:** novos campos opcionais `total`, `truncated` e `storedLimit`. `issues` continua limitada a 50, na mesma ordem.
- **Documentos antigos:** a visão recalcula `total` do estado guardado.
- **`GET /api/debug?sandboxId=ID&integrity=all&offset&limit`:** todas as inconsistências, calculadas sob demanda, paginadas (máximo de 500 por página) e somente leitura. Detalhes em `docs/DEBUGTOOLS_CONTRATOS.md` → Evolução.
- **F4:**
  - o indicador mostra o total **real**;
  - com lista parcial, aparece "Mostrando 50 de N" + **Carregar todas (N)**;
  - **Copiar JSON** busca todas as páginas antes de copiar (`complete`/`listed` no relatório).
- **Fica igual:** formatos A, B e C, registro (02.1.1, 43 comandos), versão do schema, `firestore.rules` e dados oficiais.

### Investigação pendente — 4 → 32 (decisão do proprietário)
A ausência de reprodução automatizada (DBG-I-43, ASC-13) **não comprova** que o defeito não existe. O item continua **aberto**, como pendência 6 abaixo. Para retomar, é preciso:
- o relatório **Copiar JSON** de cada cenário afetado (`byOrigin`, `official.issues`, `total`);
- a sequência exata de ações entre as criações (demolições na oficial, abas, F5, importações).

Nada foi corrigido nos dados oficiais, e o KD-22 segue para a Sprint 03.

### Pendências (atualizadas)
1. Compatibilidade retroativa de JSON em mudanças aditivas do registro.
2. KD-22 (Sprint 03; saves existentes só com migração aprovada).
3. Validação manual do cenário ativo (ROTEIRO §11, inclusive 11.17–11.20).
4. E2E reais do DebugTools no navegador.
5. Auditoria de redundâncias na interface.
6. **Investigação 4 → 32 inconsistências: aberta, sem reprodução automatizada.** _(Encerrada como KD-22 no prompt 16 — ver abaixo.)_

### Testes
- **DBG-I-44:** 60 inconsistências. O relatório traz `total` 60, `truncated` e 50 itens guardados; demolir casa ocupada é **recusado** (60 → 64); comando neutro aceito; oficial intacta.
- **DBG-I-45:** paginação com 130 inconsistências em 3 páginas de 50, sem itens repetidos.
  - A primeira página é igual à lista guardada; o padrão traz tudo numa página.
  - offset e limit inválidos dão 400; outro usuário recebe 404; com o DebugTools desativado, 403.
  - Nada é gravado.
- **DBG-I-46:** documento no formato anterior continua legível; `total` é recalculado; a recusa usa o estado.
- **ASC-15:** 70 inconsistências. O indicador mostra 70 e a lista avisa "Mostrando 50 de 70"; Copiar JSON busca tudo (70, `complete`) e a lista passa a mostrar as 70.
- **ASU-09:** `checkIntegrity` com total real, `integrityTotal` com relatórios antigos e diagnóstico de origem além de 50.
- **Vitest: 554 aprovados + 6 falhas esperadas (560).**

## Prompt 15 — evidências do proprietário sobre 4 → 32 e efeitos dos órfãos

### Evidências registradas (enviadas pelo proprietário, a partir do Copiar JSON)
As 32 inconsistências de um cenário copiado da cidade oficial são **todas `referentialIntegrity`**, todas classificadas como **"já na cidade oficial"**:

| Residência inexistente | Órfãos | Observação do proprietário |
|---|---|---|
| `b_bfdryauc` | 4 | Os 4 problemas originais (prompt 12) |
| `b_vkb4jw21` | 24 | No JSON anterior a construção existia e era `LOW_INCOME_APARTMENT` (população 24) |
| `b_04jfnxw4` | 4 | Equivale a uma HOUSE (população 4) |

| | Cidadãos | População derivada | Inconsistências |
|---|---|---|---|
| Antes | 36 | 32 | 4 |
| Depois | 40 | 8 | 32 |

**Conferência aritmética:** os números fecham exatamente com o KD-22.
- **População:** 32 − 24 (apartamento demolido) − 4 (casa demolida) + 4 (uma residência ocupada depois) = **8**.
- **Cidadãos:** 36 + 4 (nova família) = **40** = 8 com casa + 32 órfãos.
- **Inconsistências:** 4 + 24 + 4 = **32**.

**Conclusão:** as evidências indicam que o aumento veio de demolições de residências ocupadas na **cidade oficial** (KD-22), e não de duplicação na criação de cenários. Isso é coerente com DBG-I-43 e ASC-13.

**Status da pendência 6:** continua registrada, agora **com causa provável identificada pelo proprietário (KD-22)**. O encerramento formal fica a critério do proprietário. Nada foi alterado no save oficial e o KD-22 não foi corrigido.

### Efeitos dos cidadãos órfãos (verificados no motor real; nada corrigido)
Evidência executável em `tests/regression/pending/server.test.ts` ("KD-22 evidência (efeitos)"), que reproduz o caminho do save: um `LOW_INCOME_APARTMENT` ocupado (24 moradores) é demolido pela ação oficial. A referência é o caminho correto de hoje: **VACATE** e depois **DEMOLISH**.

| Área | Efeito atual | Evidência |
|---|---|---|
| **Empregos** | `assignCitizensToWorkplaces` não olha a moradia: órfãos adultos continuam empregados e, como estão antes na lista, **ficam com as vagas**. No teste, as 16 vagas ficam com órfãos, e os 4 moradores reais ficam desempregados (pelo caminho correto, os 4 trabalham) | KD-22 evidência (efeitos) — empregos |
| **Deslocamentos / veículos** | `findWorkTripRoutes`/`findReturnTripRoutes` descartam quem não tem casa: **órfão nunca gera carro**. Indiretamente, o morador sem vaga também não. No teste foram **0 viagens de ida e 0 de volta**, contra 4 e 4 na referência | idem |
| **Estado de deslocamento** | O órfão empregado passa a `TO_WORK` de dia e **fica preso** (DAY:TO_WORK, NIGHT:TO_WORK), porque nunca há viagem a concluir (ARRIVE_WORK). Não trava o jogo nem duplica cidadãos (a lista fica em 28) | KD-22 evidência (efeitos) — TO_WORK |
| **Trânsito geral** | Carros de mudança (OCCUPY) e o limite de 20 carros **não são afetados**: órfãos não ocupam vagas de carro. O tráfego **diminui** (menos trabalhadores reais), não aumenta | leitura de `TrafficSystem.tsx` |
| **Orçamento** | `computeBudget` ignora quem não tem casa: órfão não paga imposto nem consome. Como ele ocupa a vaga do morador, o **imposto de renda vai a 0**. O mercado também fica sem trabalhador real, e o **imposto de consumo vai a 0**. No teste, o saldo diário caiu de +2,42 para −7,82 | KD-22 evidência (efeitos) — orçamento |
| **Interface** | Inconsistências de exibição:<ul><li>a tabela de vagas do Gabinete (`MayorPanel.jobOpenings`) e o contador de trabalhadores do Inspetor (`TileInspector`) **contam órfãos como trabalhadores**, enquanto o orçamento mostra `workers` = 0;</li><li>o F3 mostra cidadãos = 40 com população = 8</li></ul> | leitura do código |
| **Serviços / opinião** | A opinião individual usa `deriveServiceIndices(policy, citizens.length)`, que **inclui órfãos**; a felicidade da cidade usa a população derivada. Hoje não muda nada, porque a cobertura é limitada pelo financiamento. Pode reduzir a opinião em cidades maiores (por exemplo, mais de 55 cidadãos com segurança no nível 1) | leitura de `reconcileCityDoc` e `economy.ts` |
| **Cenários (F4)** | A cópia herda os órfãos com os mesmos efeitos. A recusa de comandos impede criar novos órfãos **dentro** do cenário | DBG-I-43, DBG-I-44 |

**Implicação para a Sprint 03 (KD-22):** a correção da regra (DEMOLISH não pode deixar órfãos) **não basta** para saves existentes. Os 32 órfãos continuam ocupando vagas até uma reconciliação ou migração **aprovada pelo proprietário**, como já registrado. Isso inclui decidir o destino deles: remover, realojar ou desempregar. Nada disso foi feito agora.

### Testes
- 2 novas evidências do KD-22, que **passam** e documentam o comportamento atual. Elas mudam junto com a correção na Sprint 03.
- Nenhum novo `it.fails`: as **6 falhas esperadas** seguem as mesmas.
- Vitest: **556 aprovados + 6 falhas esperadas (562)**.

## Prompt 16 — merge do PR #17 e encerramento da pendência 6

- PR #17 integrado à `newArena` (`57c1085`), com CI verde, por autorização do proprietário.
- **Pendência 6 (4 → 32): ENCERRADA como KD-22.** As evidências do prompt 15 fecham aritmeticamente com demolições de residências ocupadas na cidade oficial; não há duplicação na criação de cenários. A correção da regra segue planejada para a Sprint 03 (KD-22). O save oficial não foi alterado e nenhum cidadão foi removido ou realojado.
- **Nova entrada, separada do KD-22: veículos infinitos.** Relato do proprietário: caminhões de mudança e carros reaparecem sem parar, **inclusive em cenários em branco** (sem órfãos), portanto a causa não é o KD-22. Investigado e corrigido no prompt 17 (abaixo).

## Prompt 17 — correções reais: tráfego, ocupação, deslocamentos, pausa e câmera

### Causa raiz por defeito (identificada no código; os testes abaixo exercitam cada caminho corrigido)
| # | Defeito | Causa raiz |
|---|---|---|
| 1 | Tráfego interno dependia da borda | `findWorkTripRoutes`/`findReturnTripRoutes` exigiam que a rua da casa estivesse no conjunto `reachable`, calculado por BFS **a partir da borda**. Uma rede interna nunca gerava ida/volta, e o cidadão ficava em `TO_WORK` para sempre. A mesma exigência é correta só para a **imigração** (OCCUPY no servidor: borda + redes) |
| 2 | Veículos infinitos (também em cenário em branco) | (a) A chave do caminhão de mudança era apagada na chegada e a recusa do servidor era "dispare e esqueça": se a ocupação não era registrada, um caminhão novo saía a cada 1–2 s, para sempre. (b) Caminhões iam a casas **sem energia/esgoto**, que o servidor sempre recusa. (c) Viagens de trabalho eram identificadas por **casa**, não por cidadão; as de volta nem entravam na lista de chaves válidas. (d) Sem espera após recusa. (e) O agendador só atendia a finalidade do estágio do dia; quem ainda estava `TO_WORK` após as 18:00 (ou `TO_HOME` após as 06:00), estado que o motor mantém de propósito, nunca recebia carro |
| 3 | Ocupação não registrada no cenário | Bloqueio duplo do PR #13: no cliente, `occupyHouse`/`arriveWork`/`arriveHome` retornavam cedo com cenário ativo; no servidor, `game.action` recusa ações automáticas. O caminhão chegava, nada era gravado, e o defeito 2 gerava outro caminhão |
| 4 | Ida/volta não concluíam | Mesmo bloqueio do item 3 para ARRIVE_WORK/ARRIVE_HOME, somado ao item 2(e) |
| 5 | Carros com o cenário pausado | O agendador de geração e o movimento dos carros ignoravam pausa e velocidade. "Ir para horário" com o cenário pausado roda o motor (`reconcileCityDoc` → `updateCitizenWorkStates`), os estados viravam `TO_WORK` e o cliente gerava carros, mesmo pausado |
| 6 | Foco da câmera | O foco só deslocava câmera e alvo no plano XZ: a distância (zoom) ficava a anterior, o alvo ficava no chão (prédios altos cortados) e a inércia do OrbitControls (amortecimento) continuava movendo a vista após o salto. "Recentralizar" transladava para (0,0) sem restaurar a distância e o ângulo iniciais |

### Correções
- **`lib/game/traffic.ts`:** ida/volta só exigem que casa e trabalho estejam na **mesma rede de ruas abertas** (qualquer par de ruas vizinhas conectadas; o par antigo é tentado primeiro, então as rotas que já existiam são idênticas — PERF-05/07). Novo `findImmigrationTargets`: casas vagas alcançáveis pela borda **e** com energia e esgoto (mesma regra do OCCUPY do servidor). Viagens entre redes desconexas não existem.
- **`lib/game/trafficController.ts` (novo, isomórfico):** ciclo de vida único de cada deslocamento — necessidade → origem/destino válidos → rota → **um** veículo por chave (`occupy:<casa>`, `work:<cidadão>`, `home:<cidadão>`) → movimento → chegada em fila → envio em lote → confirmação **pelo estado devolvido pelo servidor**. Necessidade atendida libera a chave; recusa gera espera crescente (10 s, dobrando, até 10 min); falha de entrega reenvia até 3 vezes. Mudança de estado que elimina a necessidade, rua interrompida ou destino demolido cancelam o veículo. Pausado: nada nasce, nada anda, nada é enviado. Velocidade dos carros = velocidade da simulação (0,5×–10×). Limite global de 20 carros.
- **`components/game/TrafficSystem.tsx`:** só desenha e agenda; remontado ao trocar de fonte (veículo de uma fonte nunca chega na outra).
- **Conclusão no estado ativo, em lote:** com cenário ativo, as chegadas saem num **único** comando `traffic.completeTrips` a cada 2,5 s (até 20 por lote; o servidor aceita até 40) — nunca uma requisição por veículo. O servidor aplica cada ação com o **motor real** (mesma validação da cidade oficial), recusa tudo com o cenário pausado e acumula lotes consecutivos numa entrada de histórico. A cidade oficial mantém as ações individuais de sempre (`performAction`), sem mudança de contrato. `game.action` continua recusando ações automáticas avulsas.
- **Pausa:** controlada pela fonte ativa (`source.paused`/`source.speed`); "Ir para horário"/"Avançar tempo" continuam respeitando as opções de processamento e **não** retomam o relógio.
- **Câmera (`lib/game/cameraFocus.ts`, novo):** o foco identifica a entidade do tile (construção > via > rede > tile), mira o **centro** (inclusive a altura), calcula a distância que enquadra a entidade (esfera envolvente × margem de contexto, dentro dos limites), preserva o azimute atual com o ângulo polar dentro dos limites, descarta a inércia antes da transição (450 ms) e restaura o amortecimento no fim. Interação do usuário cancela a transição. "Recentralizar" volta à pose inicial.

### Decisões de arquitetura
- Mesma mecânica do jogo oficial no cenário; dados isolados; nenhuma mecânica desligada por segurança.
- Autoridade no servidor: o cliente só **informa** chegadas; o motor valida e decide. A confirmação no cliente é pelo estado devolvido.
- Revisões e idempotência: o lote é um comando comum do `/api/debug` (envelope, `commandId`, transação, limite de taxa, revisão).
- Sem requisição por veículo; nenhuma dependência nova do Firestore (compatível com PostgreSQL) nem da Sprint 00.4.
- **Contrato:** extensão aditiva `traffic.completeTrips` (registro 43 → 44). **Versão do registro mantida em 02.1.1 — decisão pendente do proprietário** (ver `docs/DEBUGTOOLS_CONTRATOS.md`, "Evolução").

### Por que cenários novos começam pausados
`freshState` cria todo cenário com `sim.paused: true`, e restaurar snapshot ou importar também pausam. O objetivo é um início determinístico: nada muda enquanto o jogador se orienta, e o replay parte do mesmo instante. Basta **Retomar**.

### Testes (33 novos; nenhum `it.fails` alterado)
| Requisito | Testes |
|---|---|
| 1. Tráfego interno sem borda | CID-T-01, CID-V-05 (cidade oficial), PERF-05 (rotas internas extras) |
| 2. Redes desconexas | CID-T-02 |
| 3. Ocupação no cenário em branco | CID-V-01 (cenário em branco + infraestrutura construída pelas ações reais), ASC-16 |
| 4. Conclusão da ida | CID-T-05, CID-V-02, CID-V-05 |
| 5. Conclusão da volta | CID-V-02, CID-T-17 |
| 6. Prevenção de veículos infinitos | CID-T-04, -06, -07, -08, -09, -10, -11 |
| 7. Pausa com carros em movimento | CID-T-12, -13, CID-V-02 |
| 8. Avanço manual pausado | CID-V-02 (06:00 e 18:00, com e sem processar cidadãos) |
| 9. Retomar | CID-T-12, CID-V-02 |
| 10. Velocidades | CID-T-14, CID-V-02 (2× e 5×) |
| 11. Foco e enquadramento | UI-C-01..09 (câmera e OrbitControls reais do three.js, com inércia real) |
| 12. Cidade oficial preservada | CID-V-01, -02, -05, ASC-16 |
| 13. Sem regressões | suíte completa |
| Contrato do lote | CID-V-03 (histórico), CID-V-04 (validação), CID-V-06 (exportar/replay) |

**Execução:** os testes de integração usam o controlador real contra as rotas reais (`/api/debug`, `/api/cities`) e o motor real, com Firestore em memória; ASC-16 usa a árvore real do jogo (GameProvider, HUD, F4) em DOM simulado; UI-C usa câmera e OrbitControls reais em jsdom (UI-C-05 falha se o descarte da inércia for removido). **Nada disso rodou num navegador real**: a cena 3D com cenário ativo exige o fluxo E2E com Firebase Emulator (Java), indisponível no ambiente. No navegador real (Chromium headless, build de produção) rodou só o smoke E2E-01..04: **4/4 aprovados**, inclusive E2E-04, que entra em `/game` como convidado e monta a cena com o novo `TrafficSystem`/`CameraController` sem erro de página — isso prova que não quebra, não que o comportamento esteja correto. Validação visual manual: `docs/ROTEIRO_VALIDACAO_MANUAL.md` §12.

Vitest: **589 aprovados + 6 falhas esperadas (595)**.

### Pendências e limitações
1. Compatibilidade retroativa de JSON em mudanças aditivas do registro — agora com a decisão da versão do `traffic.completeTrips`.
2. KD-22 (Sprint 03; saves existentes só com migração aprovada).
3. Validação manual: ROTEIRO §11 e §12.
4. E2E reais no navegador (cena 3D).
5. Auditoria de redundâncias do DebugTools (ex.: Inspetor de entidade duplicado) — **etapa separada e obrigatória** para a homologação da 02.1; não misturada a esta correção.
6. ~~4 → 32~~ — encerrada como KD-22 (prompt 16).
7. **Limitação do motor (não alterada):** cidadão empregado cujo trabalho não tem rua ligada à casa (ou fica numa rede separada) fica em `TO_WORK` sem carro — não gera tráfego nem requisições, mas não conclui. Mudar isso é regra de jogo (proposta ao proprietário).
8. **Limitação do motor (não alterada):** avançar o tempo com "Processar cidadãos" desmarcado através da virada de estágio (06:00/18:00) não aplica a virada aos moradores até a próxima virada processada (a opção é respeitada literalmente).
9. A cidade oficial continua enviando uma ação por chegada (comportamento anterior, inalterado); lote também na oficial exigiria mudar o contrato da API de cidades — candidato à Sprint 00.4, se o proprietário quiser.
10. Lotes de tráfego entram no `commandLog` (limite de 500 por cenário) e podem antecipar o corte do log em sessões longas; o replay continua determinístico enquanto o log está completo.

## Prompt 18 — decisões do proprietário sobre o PR #18 (compatibilidade, cidadãos sem rota, replay)

Aplicadas no mesmo PR #18 (branch de trabalho; sem merge, sem nova sprint, sem alteração do save oficial por fora do motor, KD-22 não corrigido).

### 1. Contratos — opção C: tabela explícita de compatibilidade
- `DEBUGTOOLS_REGISTRY_VERSION` → **02.1.2** (= 02.1.1 + `traffic.completeTrips`).
- `lib/debug/compatibility.ts` (`REGISTRY_HISTORY`): 02.1.0 (ca3166e) SUPPORTED, 02.1.1 (327efde, + `game.action`) SUPPORTED, 02.1.2 (+ `traffic.completeTrips`) CURRENT. Histórico conferido no diff de `lib/debug/registry/` entre os commits: só comandos foram **acrescentados**; parâmetros, argumentos, eventos e `validation.ts` não mudaram.
- `checkHeader` (`lib/debug/contracts.ts`) devolve o **perfil** da versão do arquivo; `validateCommandLog`, `validateConfigs` e `validateConfigPatch` validam cada comando, parâmetro e argumento por esse perfil. Comando de versão posterior → erro; versão ausente/futura/desconhecida → erro; versão anterior suportada → aviso. Perfil C não pode embutir cenário mais novo que ele.
- **Arquivos reais** exportados pelos builds antigos: worktrees temporários de ca3166e e 327efde rodaram o próprio exportador (cenário B via rota `/api/debug`, patch A e perfil C via `lib/debug/exporters.ts`) e o build atual gerou o 02.1.2 — `tests/fixtures/debugtools/registry-02.1.0|02.1.1|02.1.2.json` (sem identidade).
- Testes: DBG-26 (tabela ↔ registro: 42/43/44 comandos), DBG-27 (A/B/C reais de cada versão aceitos, aviso só nos antigos), DBG-28 (comando/evento/parâmetro/argumento validado pela versão; perfil C misto), DBG-29 (8 versões inválidas recusadas nos três formatos), DBG-I-47 (importação com **replay exato** das três versões), DBG-I-48 (regressão C passa), DBG-I-49 (patch A aplicado), DBG-I-50 (arquivo forjado e versão desconhecida recusados, nada criado). DBG-I-34 (versão "00.0.0" recusada com prévia completa) mantido.
- Política permanente em `docs/PROMPT_MESTRE.md` → "Compatibilidade de contratos do DebugTools".

### 2. Cidadãos sem rota
- **Causa:** `updateCitizenWorkStates` punha todo empregado em `TO_WORK` às 06:00 (e `TO_HOME` às 18:00) sem saber se havia caminho; quem está em trânsito "termina a viagem" nas viradas seguintes; sem caminho o cliente nunca gera veículo → nenhuma chegada → `TO_WORK`/`TO_HOME` para sempre.
- **Correção (servidor, `lib/game/citizens.ts` → `resolveCommuteStates`; rota em `lib/game/traffic.ts` → `createCommuteRoutes`, a MESMA regra que o cliente usa para gerar o veículo):**
  - viagem sem rota não começa: `TO_WORK` sem rota → `HOME`; `TO_HOME` sem rota → `WORK` (o cidadão continua na origem — nada de chegada fictícia ao destino);
  - nova tentativa: em toda virada de estágio e **imediatamente** depois de qualquer ação aceita que mude a infraestrutura (rua construída, demolida, fechada, reaberta, degradada; assinatura `commuteInfrastructureSignature`) — de dia quem está em casa vai ao trabalho, à noite quem está no trabalho volta, se agora houver rota;
  - aplicado em `applyActionToCityDoc` (cidade oficial e cenários), nas viradas de `reconcileCityDoc`/ações, em `settleHousehold` e no `roads.setWear` do DebugTools; respeita `processCitizens: false`;
  - ninguém é removido, `employed`/`workplaceBuildingId` não mudam, nenhum veículo é criado no servidor; o cliente continua gerando no máximo um veículo por cidadão e só quando há rota.
- **Efeito sobre os órfãos do KD-22 (comunicado ao proprietário):** casa inexistente = sem rota, então órfãos empregados deixam de ficar presos em `TO_WORK` e ficam em `HOME` (estado), na próxima virada ou ação aceita. O KD-22 **não** foi corrigido: continuam órfãos, empregados, na lista; o `it.fails` do KD-22 segue falhando. O teste de evidência dos efeitos foi atualizado para registrar o novo comportamento.
- Testes: CID-R-01..06 (regras, viradas por vários dias, cliente ⇔ servidor em 6 cidades, assinatura, nenhum veículo sem rota), CID-V-07 (cidade oficial pela rota real: legado preso em `TO_WORK` sai do trânsito, 2,5 dias sem trânsito nem veículo, `OPEN` da rua → `TO_WORK` → veículo → `ARRIVE_WORK`; `CLOSE` → à noite fica `WORK`, `OPEN` → `TO_HOME` → `ARRIVE_HOME`), CID-V-08 (cenário: `roads.setWear` fecha/reabre, lote `traffic.completeTrips` conclui; oficial intocada).

### 3. Replay — limite de 500 operações
- **Pendência registrada:** `MAX_COMMAND_LOG` = 500 por cenário (lotes de tráfego contam).
- **Sem descarte silencioso:** `appendCommandLog` (engine) conta o que sai do registro em `commandLogDropped` (campo opcional; restaurado com snapshots/desfazer), anexa o aviso ao histórico (inclusive na entrada coalescida do tráfego) e a visão expõe `commandLogCapacity`/`commandLogDropped`. Com operações fora do registro, `GET ?export=scenario` responde **409** — exportação B/C de replay infiel é recusada; desfazer/restaurar para antes do corte volta a permitir. Os painéis B e C mostram "Registro de replay: N/500" e, no corte, alerta explícito. A mecânica não é bloqueada (comandos continuam sendo aplicados).
- Testes: DBG-I-51 (500 = fiel e exportável; 501 = aviso, 409, desfazer reabilita), UI-50/50b.

Vitest: **623 aprovados + 6 falhas esperadas (629)**.

### Pendências e limitações (atualizadas)
1. ~~Compatibilidade retroativa de JSON~~ — resolvida (opção C, 02.1.2).
2. KD-22 (Sprint 03; saves existentes só com migração aprovada). Efeito colateral do item 2 acima: órfãos empregados não ficam mais em `TO_WORK`.
3. Validação manual: ROTEIRO §11, §12 e §13.
4. E2E reais no navegador (cena 3D com cenário ativo).
5. **Auditoria de redundâncias do DebugTools (Inspetor de entidade duplicado e toda a interface)** — tarefa **obrigatória logo após a integração do PR #18**; não será adiada de novo.
6. ~~4 → 32~~ — encerrada como KD-22.
7. ~~Cidadão sem rota preso em TO_WORK~~ — resolvido (prompt 18).
8. Avançar o tempo com "Processar cidadãos" desmarcado através da virada não aplica a virada aos moradores (inalterado).
9. A cidade oficial envia uma ação por chegada (inalterado; candidato à 00.4).
10. **Limite de 500 operações do registro de replay** — pendência registrada; agora explícito (aviso + exportação recusada). Ampliar o limite ou compactar o registro (nova linha de base) é decisão futura do proprietário.
11. De dia, a nova tentativa após mudança de infraestrutura também manda ao trabalho quem voltou para casa durante o dia (mesma regra que `settleHousehold` já aplicava ao chegar uma família); **mantido registrado para a validação manual** (decisão do prompt 19; ROTEIRO §13.14).

### Prompt 19 — decisões e merge do PR #18
- **Mantido** o tratamento de cidadãos sem rota **também para os órfãos do KD-22**, sem exceção que os deixe indefinidamente em `TO_WORK`.
- **HOME não é prova de residência válida:** `workState` é só o estado de deslocamento. A integridade (`referentialIntegrity`, `lib/debug/invariants.ts`) confere `homeBuildingId` contra as construções e não lê `workState` — os órfãos em HOME continuam acusados ("mora em construção inexistente"). O Inspetor de cidadãos do F4 passou a conferir a moradia e mostra "(inexistente — inconsistência de integridade)", "(não residencial…)" ou "(marcada como vazia…)" ao lado do id. Testes: CID-R-07 (órfão em HOME/TO_WORK/WORK/TO_HOME sempre acusado; sem casa nunca volta a TO_WORK), evidência KD-22 (os 24 órfãos em HOME todos acusados pela integridade, rota oficial real), UI-51 (Inspetor).
- Seis falhas esperadas preservadas. Merge autorizado com `--merge`; hash e CI pós-merge em `docs/PROGRESSO.md`.

### Prompt 20 — correção definitiva das redundâncias do DebugTools
- **Problema confirmado:** o mesmo Inspetor (abas Cidadãos/Construções/Vias/Bairros/Chunks, com comandos de construções) aparecia em Cidade › Bairros, População, Construções e Trânsito › Vias e manutenção. A auditoria completa encontrou mais 16 redundâncias. Lista R-01..R-17 e matriz do local único em `docs/DEBUGTOOLS_MODULOS.md` §0.
- **Correção:** `components/debug/organization.ts` define o local de cada comando:
  - formulário no módulo dono;
  - controle de painel;
  - rodapé;
  - equivalente;
  - interno do jogo.

  Também define os parâmetros (tabela do módulo dono), os eventos (equivalentes → comando de domínio) e o seletor de entidade de cada módulo, além das ligações entidade → argumentos (`ENTITY_BINDINGS`). O inspetor é por tipo e sem abas. Comandos ligados à entidade usam a seleção sem digitar id, e uma seleção inválida desabilita o comando com o motivo. Busca e favoritos navegam até o original e o destacam (`data-highlight`).
- **Sem mudanças em:** motor, contratos JSON, persistência, segurança, save oficial e testes móveis/WebKit. A versão do registro continua 02.1.2: a regra de versionamento cobre comandos, parâmetros, opções e formatos de argumento, nenhum deles mudou, e o servidor continua aceitando `time.step`, os 4 eventos, `game.action` e `traffic.completeTrips`. Só mudaram metadados de interface (`ModuleDef.commands`, `lockedControls`, comandos do inspetor de construções, descrição de `services.operations`).
- **Testes:**
  - DBG-30..37 (`tests/unit/debugtools-organization.test.ts`);
  - UI-52..58 (`tests/unit/components/debugtools-organization.dom.test.tsx`), que renderiza todas as categorias com cenário carregado;
  - UI-51 e ASC-03/04/07 adaptados.

  Vitest 640 + 6 falhas esperadas (646). Typecheck, lint e build aprovados.
- **Regra permanente:** "Funcionalidade com local único no DebugTools" no `PROMPT_MESTRE.md`.
- **Status:** AGUARDANDO VALIDAÇÃO.

### Prompt 21 — correção definitiva do KD-22 e reconciliação do save oficial
- **Escopo:** o KD-22 sai da Sprint 03 e é **antecipado para a 02.1**, exclusivamente. É uma tarefa isolada, executada depois da auditoria de redundâncias (PR #19, `05fa203`). Nenhum outro KD foi corrigido e nenhuma outra funcionalidade da 03 foi antecipada.
- **Reprodução do proprietário:** casa construída na oficial → 4 moradores → demolida (`b_hkljefzt`) → cópia para cenário: inconsistências de 32 → 36.
- **Correção (motor real, `lib/game/server.ts`):**
  - o DEMOLISH chama `removeResidentsOf(doc.citizens, doc.buildings, {id demolido})`, a mesma função do VACATE (`lib/game/residents.ts`);
  - remove apenas os moradores da construção demolida e redistribui as vagas (`assignCitizensToWorkplaces`, movida sem mudança de regra);
  - tudo na mesma escrita atômica (`writes.update` único da transação);
  - população, orçamento e derivados saem do estado novo;
  - o cliente cancela veículos do cidadão removido (`TrafficController.reconcile`), e uma chegada atrasada é recusada.

  Custos, reembolso de 25% e permissões não mudaram, e não é preciso um VACATE manual antes. Os cenários usam o mesmo motor (`applyActionToCityDoc`).
- **Reconciliação** (`lib/admin/orphanReconciliation.ts`, `scripts/reconcile-orphans.mjs`, procedimento em `docs/RECONCILIACAO_KD22.md`):
  - abrange **um** save (`--uid`) e usa a autorização fechada dos 36 cidadãos (`b_vkb4jw21` 24, `b_bfdryauc` 4, `b_04jfnxw4` 4, `b_hkljefzt` 4);
  - remove só quem continuar órfão da residência autorizada;
  - preserva e relata quem tiver casa válida;
  - relata, sem remover, órfãos fora da lista;
  - dry-run por padrão com identificação do save e sha256;
  - backup local integral antes de qualquer alteração;
  - na execução, uma transação grava backup, `citizens`/`updatedAt` e auditoria, e é recusada se o save mudou desde o diagnóstico;
  - é idempotente (`NOOP`) e restaurável.
- **Dry-run no save oficial: NÃO executado.** O sandbox do agente não tem credenciais nem rede para o Firestore de produção, e nenhuma credencial foi pedida. O resultado esperado, pelas evidências do proprietário, é 36 a remover, 0 divergências e 0 órfãos não autorizados. O mesmo cenário (28 válidos + 36 órfãos) foi verificado em PER-R-02/03: dry-run sem escrita, 36 removidos, 28 preservados, integridade íntegra.
- **Testes:** os itens 1–13 do §7 correspondem a CID-I-31, 32, 33, 34, 35, 36, 40 (cenário e save oficial preservado), PER-R-02/03 (36 órfãos), PER-R-04 (idempotência), CID-I-38 e PER-R-07 (falha de persistência), PER-R-03 (outros dados) e CID-I-39 (ciclos).
  - Também: CID-I-30 (regra desejada promovida), CID-I-37 (função pura) e PER-R-01/05/06/08/09/10 (autorização, divergências, concorrência, restauração, escopo, script).
  - Com o motor antigo, 8 dos 11 CID-I falham.
  - ASC-12 usa save legado semeado; DBG-I-44/46 simulam o comando que piora a integridade (`integration/debugtools-integrity-guard`). A intenção (a guarda usa a contagem REAL) foi mantida.
- **Status:** AGUARDANDO VALIDAÇÃO.
