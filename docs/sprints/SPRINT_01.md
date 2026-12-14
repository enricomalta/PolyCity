# Sprint 01 — Economia e arrecadação

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 00 aprovada; baseline 0.6.0.2 | **Status:** **APROVADA** (proprietário, 2026-12-14, com ressalvas: validação manual parcial, `docs/ROTEIRO_VALIDACAO_MANUAL.md` §7)

## Prompt ao Arena
Leia `docs/PROMPT_MESTRE.md`, `docs/ROADMAP.md`, `docs/TESTES.md` e a baseline registrada na Sprint 00. Execute o gate cumulativo e atualize documentação e progresso. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Reproduzir o cenário inicial relatado: aproximadamente $51 de arrecadação a 50%, despesas em torno de $500 e déficit perto de $449; confirmar números reais e unidades.

## Implementação solicitada
Inspecione `economy.ts` (`deriveBudget`, `deriveState`, `applyBudgetTicks`), `server.ts`, `MayorPanel.tsx`, constantes e catálogo. Compare preview, saldo efetivamente lançado e população real versus capacidade. A fórmula atual agrega alíquotas e usa população/vagas, não bases monetárias efetivas. Substitua por cálculo discriminado sobre renda de trabalhadores efetivos e consumo efetivo (água, energia, combustível e mercado), com alíquotas por classe/seleção e regra regional sem duplicar imposto. Verifique salários de desempregados e crianças; não tributar vagas fictícias. Explicite custos fixos, variáveis, infraestrutura efetivamente em operação e importações/exportações já existentes. Evite despesas integrais de serviços inexistentes e receita artificial por construir prédios. Proponha e documente balanceamento que permita início sustentável com gestão razoável, sem depender de 50% de impostos; não garantir lucro independente de escolhas. Identifique periodicidade real do orçamento mensal e preserve a velocidade do relógio. Centralize aplicação de ticks em leituras/ações, garantindo ausência de dupla cobrança e perda de saldo concorrente. UI de gabinete deve exibir mesma fonte de cálculo do servidor; rascunho sinalizado como estimativa. Não altere regras de ideologia sem autorização.

## Critérios de aceite e validação
0% de cada imposto rende zero naquela rubrica; renda $1000 tributada a 10% rende $100 antes de arredondamento; variar base muda arrecadação. Cidade vazia, inicial, ocupada, com desemprego, impostos regionais e importações; saldo = receitas − despesas, preview igual ao servidor para mesmos dados. Repetir GET/ação e duas abas sem duplicar ticks. Testar período offline e alteração de política na fronteira do tick. Entregar tabela antes/depois e caminho viável de início sem inflação artificial.

## Defeitos conhecidos atribuídos a esta sprint (consolidação da baseline 0.6.0.2)

Os defeitos abaixo estão reproduzidos em `tests/regression/pending/` com um par
evidência + `it.fails`. Ao corrigi-los, o `it.fails` passa a falhar ("Expect test to
fail"). Mova a regra desejada para `tests/unit` ou `tests/integration` como teste
normal, apague a evidência e atualize `docs/BASELINE_0.6.0.2.md` §9.4,
`docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e `docs/PROGRESSO.md`. Nunca use
`it.skip` nem apague sem promover. Detalhes de cada KD em `docs/BASELINE_0.6.0.2.md`.

| KD | Defeito | Teste atual |
|---|---|---|
| KD-02 | Gabinete prevê arrecadação contando casas vagas (servidor $18 × Gabinete $36) | `tests/regression/pending/ui.dom.test.tsx` |
| KD-13 | `/game` abre a criação de cidade para **qualquer** erro de carga (500, 401, rede). Só `404 CITY_NOT_CREATED` deveria abrir; 401 deveria levar ao login. Análise completa em `docs/sprints/SPRINT_00.1.md` §7.4 | `tests/regression/pending/ui.dom.test.tsx` |
| KD-14 | Save com política sem `prices` e com cidadãos → HTTP 500 no carregamento (`reading 'salary'`). Exige migração retrocompatível e idempotente | `tests/regression/pending/server.test.ts` |

Corrija KD-13 e KD-14 juntos. Combinados, eles prendem o jogador num ciclo: o GET dá
500, o modal de criação abre e a criação também dá 500 (o documento não é apagado).

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.

---

# Relatório de execução (2026-12-14)

Base: `newArena` @ `1bf11db` (Sprint 00.2 aprovada). Versão inalterada (0.6.0.2 / `package.json` 0.1.0). Regras de ideologia, relógio (1 s real = 1 min de jogo), firestore.rules e dependências inalterados.

## 1. Diagnóstico (reproduzido no código da baseline)

| Item | Evidência | Causa |
|---|---|---|
| ~$51 de receita a 50% | `(8 × 9 + 6 × 5) × 50% = 51` — 2 casas ocupadas (pop 8) + loja (6 vagas) | `deriveBudget` tributava **população** (inclusive crianças e desempregados) e **vagas nominais** com a média das 7 alíquotas, sem base monetária |
| ~$500 de despesa / ~$449 de déficit | $400 com níveis padrão; **$449** com saneamento travado em 2 (sem água) | `Σ nível × (40 + pop × 1,2)` para os 8 serviços **existindo prédio ou não** |
| Unidade | Valores cobrados a cada tick de **30 s reais**, rotulados "/ mês" (O-08) | 1 "mês" no rótulo = 30 s; um dia de jogo (24 min) cobrava 48× o valor exibido |
| Cidade nova | −$318 por tick → 2 h offline zeravam o caixa (piso em 0) | despesas fixas de serviços inexistentes |
| KD-02 | servidor $18 × Gabinete $36 | `MayorPanel` somava `population` de casas **vagas** |
| KD-13 | qualquer erro em `/game` abria a criação | todo `catch` chamava `setNeedsCreation(true)` |
| KD-14 | save sem `prices` + cidadãos → 500 | GET lia `policy.prices.salary` sem migração |
| Ticks | `applyBudgetTicks` duplicado em GET e ações, com piso em 0 | sem fonte única |

## 2. Solução e contratos

**Decisões do proprietário (2026-12-14):** valores por **dia de jogo** (cada tick lança 1/48); serviços com **custo administrativo** por nível e custo de operação só com prédio em operação (vias por trecho); **importação/exportação** de energia e água ativadas com preços parametrizados; **caixa pode ficar negativo** e bloqueia construções.

- `lib/game/balance.ts` (novo): todos os coeficientes, documentados como **proposta**.
- `lib/game/economy.ts`: `computeBudget` (fonte única), `computeCitizenFinances`, `applyBudgetTicks(money, input, lastTickAt, now) → { money, lastTickAt, ticks }` sem piso, `migratePolicy(raw) → { policy, changed }`, `affordable` (caixa ≥ 0 e ≥ custo), `toCents`. `deriveBudget` foi removido. `deriveState(…, context?)` recebe cidadãos/regiões e expõe o caixa em centavos.
- `types/city.ts`: `Budget` discriminado (`period: "GAME_DAY"`, `ticksPerDay`, `revenue`, `expenses`, `bases`, `netPerTick`). `Citizen.monthlyExpenses` passa a significar **custo de vida diário** (nome do campo mantido por compatibilidade de dados).
- `lib/game/server.ts`: `applyPendingBudget(doc, now)` e `migrateStoredPolicy(doc, writes)` usados no GET e em toda ação dentro da transação; BUILD recusado com caixa < 0 ("Caixa negativo: construções bloqueadas…"); débito e reembolso em centavos.
- `components/mayor/MayorPanel.tsx`: cartões "Receitas / dia", "Despesas / dia", "Saldo / dia"; orçamento discriminado com bases; prévia = `computeBudget` com o rascunho, sinalizada como **estimativa**; aviso de caixa negativo.
- `components/hud/ResourceBar.tsx`: caixa com centavos e negativo destacado.
- `app/game/page.tsx` (KD-13): só `404 CITY_NOT_CREATED` abre a criação; 401 mostra "Entrar novamente" (logout → login); demais erros mostram "Tentar novamente". O cartão informa que a cidade não foi apagada.

**Migração (KD-14):** na leitura e na ação, `migratePolicy` completa campo a campo os saves antigos (sem `prices`, alíquotas ou serviços inválidos) com os defaults e preserva os válidos; grava só se algo mudou; idempotente. Sem migração de `money`: inteiros antigos continuam válidos como centavos.

Fórmulas completas: `docs/SIMULACAO.md` §2.

## 3. Tabela antes × depois

Servidor real (rota → `server.ts` → Firestore em memória), famílias criadas por OCCUPY, 20 seeds. Rede = estrada + rede elétrica + rede de água em 17 trechos ligados à borda. Reproduzir: `ECONOMY_REPORT=1 pnpm exec vitest run --project integration tests/integration/economy-scenarios.test.ts`.

| Cenário | Antes: saldo **por tick de 30 s** (receita/despesa) | Depois: saldo **por dia de jogo** médio (mín..máx) | Receitas/dia | Despesas/dia | Trabalhadores/moradores |
|---|---|---|---|---|---|
| Cidade vazia (rede + 2 casas vagas + loja) | −318 (2/320) | −14,02 (−14,02..−14,02) | 0,00 | 14,02 | 0/0 |
| Inicial: 2 casas ocupadas + loja, política padrão | −392 (8/400) | **+0,41** (−7,54..+12,90) | 16,03 | 15,62 | 3,1/8 |
| Inicial com todas as alíquotas a 50% | −349 (51/400) | +94,58 (+64,38..+143,38) | 110,20 | 15,62 | 3,1/8 |
| Inicial com todas as alíquotas a 0% | −400 (0/400) | −15,62 | 0,00 | 15,62 | 3,1/8 |
| Vila: 6 casas + loja + mercado | −529 (23/552) | +22,93 (+1,01..+32,93) | 48,40 | 25,47 | 10,2/24 |
| Vila com todos os serviços no nível 3 | −1625 (23/1648) | +5,33 (−16,59..+15,33) | 48,40 | 43,07 | 10,2/24 |
| Vila + hospital | −518 (34/552) | +11,93 (−9,99..+21,93) | 48,40 | 36,47 | 10,2/24 |
| Vila + usina + caixa d'água (exporta) | −525 (27/552) | +44,60 (+22,68..+54,60) | 62,32 | 17,72 | 10,2/24 |

Comparação na mesma unidade: o "antes" por dia de jogo é 48× a coluna (cidade inicial: −392 × 48 = **−$18.816/dia**, contra ≈ $0/dia agora).

## 4. Caminho viável de início (sem 50% de impostos e sem receita artificial)

1. Caixa inicial $5.000. Cidade nova (2 casas vagas, loja, 2 estradas): administração + manutenção = **−$4,04/dia** (−$0,08 a cada 30 s).
2. Estrada saindo da borda + rede elétrica + rede de água ao longo dela (importa da borda), 2 casas, ocupar, loja: ≈ **equilíbrio** com a política padrão (+$0,41/dia em média; depende da família sorteada).
3. Crescer para ~6 casas + mercado: **+$23/dia** em média (há seeds com apenas +$1).
4. Usina + caixa d'água ($1.400): elimina importações e exporta excedente (**+$44,60/dia**; retorno ≈ 65 dias de jogo ≈ 26 h reais).
5. Serviços: cada prédio liga o custo por morador (hospital −$11/dia na vila); nível 3 em tudo consome quase todo o superávit.

Escolhas ruins dão déficit: alíquotas a 0% (−$15,62/dia), serviços no máximo sem base (−$16,59/dia no pior seed), infraestrutura sem moradores (−$14/dia).

## 5. Testes (resultados reais nesta execução)

| Comando | Resultado |
|---|---|
| `pnpm lint` | ✅ 0 problemas |
| `pnpm exec tsc --noEmit -p .` | ✅ 0 erros |
| `pnpm exec vitest run` (unit, integration, regression-pending) | ✅ 422 aprovados + 6 falhas esperadas (KD-01, 03, 04, 06, 12, 19) |
| `emulator` / `auth-emulator` | ⏳ não executados no sandbox (guarda exige `pnpm test:emulator`, Java ausente) — rodam na CI |
| E2E Chromium/WebKit | ⏳ não executados no sandbox (sem navegadores) — rodam na CI |

Novos/alterados: ECO-01..06, 09..15, 19, 23..36 (`unit/economy`); ECO-I-02..09, POL-I-05 (`integration/economy-time`; ECO-I-09 fixa os números do passo 2 do roteiro); ECO-S-01..06 (`integration/economy-scenarios`); PER-06..08 (`integration/persistence`); UI-01b, UI-20..23, UI-30..34 (DOM); E2E-04 e fluxo completo atualizados; PERF-03/04 com a referência antiga alimentando `computeBudget`.

**KD promovidos:** KD-02 → UI-20..22; KD-13 → UI-30..34 (+ E2E-04); KD-14 → PER-06..08 (+ ECO-32..35). Os três `it.fails` passaram a falhar ("Expect test to fail") após a correção, e só então foram promovidos; as evidências foram apagadas (`tests/regression/pending/ui.dom.test.tsx` removido).

**Custo no servidor** (cenário L: 1.647 construções, 980 cidadãos, Node 22 no sandbox): `computeBudget` 4,1 ms, `deriveState` 3,5 ms, `applyBudgetTicks` 2,8 ms. Uma requisição calcula o orçamento duas vezes (tick + resposta), ≈ 7 ms. Na 00.2 o `deriveState` L levava 1,4 ms.

## 6. Roteiro de validação manual

1. Criar uma cidade nova. **Esperado:** HUD "$5.000".
2. Abrir o Gabinete (a cidade nova traz 2 casas vagas, loja e 2 estradas). **Esperado:** cartões "Receitas / dia" $0,00, "Despesas / dia" $4,04, "Saldo / dia" −$4,04 (administração de 8 serviços × $0,50 + manutenção das 2 estradas $0,04). "Estradas" aparece "em operação" (sem moradores, só administração); os demais serviços aparecem como "só administração (sem prédio)". A linha de cima informa "o caixa recebe −$0,08 a cada 30 s (48 lançamentos por dia)".
3. Esperar 30 s no jogo. **Esperado:** HUD "$4.999,92".
4. Construir estrada a partir da borda, rede elétrica e rede de água sobre ela, 2 casas e uma loja; ocupar as casas. **Esperado:** "Imposto de renda" com "N trabalhadores" (crianças e desempregados não contam). "Estradas" e "Tratamento de esgoto" ficam "em operação". Aparecem importação de energia/água e manutenção. Saldo perto de zero.
5. Construir uma casa e **não** ocupá-la. **Esperado:** população e receitas não mudam (KD-02).
6. Alterar a alíquota da classe média sem salvar. **Esperado:** aviso "Estimativa do rascunho…" e valores atualizados. Salvar. **Esperado:** o aviso some e os valores ficam iguais aos estimados.
7. Abrir o jogo em duas abas e esperar 1–2 min. **Esperado:** o mesmo caixa nas duas após recarregar, sem cobrança dobrada.
8. Pôr todos os serviços no nível 3 e alíquotas a 0%, depois esperar até o caixa ficar negativo (ou testar com uma cidade de caixa baixo). **Esperado:** HUD em vermelho "-$…", aviso no Gabinete, construção recusada com "Caixa negativo: construções bloqueadas…".
9. Sessão expirada / API fora do ar (opcional, com DevTools offline). **Esperado:** cartão "Não foi possível abrir a sua cidade" com "Tentar novamente" (ou "Entrar novamente" para 401), nunca o modal de criação.

## 7. Riscos

- **Dívida offline:** sem piso, uma cidade deficitária acumula dívida enquanto o jogador está fora (1 dia real = 60 dias de jogo). Exemplo: infraestrutura sem moradores perde ≈ $841 por dia real. Saves antigos que estavam presos em $0 podem ficar negativos na primeira leitura.
- **Dependência da família sorteada:** a cidade inicial varia de −$7,54 a +$12,90/dia conforme os cidadãos (crianças, idosos e classe).
- O custo de vida do desempregado continua sem fonte de renda (não há modelo de dinheiro do cidadão; fora do escopo).
- O nome `monthlyExpenses` foi mantido por compatibilidade, mas o valor agora é diário.
- Custo do orçamento por requisição no cenário L ≈ 7 ms (§5).

## 8. Decisões de balanceamento pendentes (para o proprietário)

1. ~~**Alíquotas altas lucrativas demais:** limitar alíquotas, reduzir a base sob alíquota alta, ou aceitar como está?~~ **Resolvida pela retificação (§9):** faixa 0–100% sem teto. O freio virá das consequências simuladas nas sprints de população e governança.
2. ~~**Dívida offline:** limitar os dias cobrados offline? Ou definir um piso negativo até os empréstimos (Sprint 14)?~~ **Decidida (D-03, 2026-12-14):** a reconciliação financeira offline fica limitada a 24 horas reais por período de ausência, para receitas e despesas, sem piso negativo e sem apagar dívidas. Implementação na Sprint 00.4 (§10).
3. ~~Coeficientes de `balance.ts` (admin 0,5, operação 0,1/morador/nível, manutenção 0,2%/dia, importação 0,30/0,25, exportação 0,10/0,08): confirmar ou ajustar.~~ **Aprovados provisoriamente (D-07, 2026-12-14)** como parâmetros de balanceamento ajustáveis, a revisar na Sprint 16.
4. Serviço de transporte entra em operação com ponto/terminal de ônibus ou **ponte** (catálogo atual). Confirmar se ponte deve contar. **Encaminhada (D-05/D-06, 2026-12-14):** a ponte viária (`BRIDGE`) não gera cobertura de transporte e não pode ter parada. A classificação do `BUS_BRIDGE` será investigada na Sprint 12.

## 9. Retificação — tributação (proprietário, 2026-12-14)

**Decisão:** as alíquotas **não** são limitadas a 30% (nem aos 50% herdados da baseline). A faixa permitida é **0% a 100%** da base de cálculo de cada imposto, preservando a liberdade do jogador, inclusive em decisões extremas ou economicamente prejudiciais. As demais decisões econômicas aprovadas (diaJogo, admin, ativar, negativo) e os coeficientes ficam inalterados.

**Diagnóstico:** o limite 0–50 estava espalhado em quatro lugares: `server.ts` (`sanitizePolicy`), `validation.ts` (`region.taxRate`), `MayorPanel.tsx` (três `Math.min(50, …)`, campos `max={50}`, slider `max={50}`) e o comentário da validação. `migratePolicy` não limitava as alíquotas.

**Implementação:**
- `lib/game/balance.ts`: `TAX_RATE_LIMITS` (renda, regional, seletivos: `{ min: 0, max: 100 }`) e `clampTaxRate(valor, tipo)`, que arredonda, limita e transforma valores não finitos no mínimo. Também `TAX_DISCONTENT_REFERENCE = 30`, apenas documental, sem efeito em cálculo.
- O servidor (`sanitizePolicy`), a migração de saves (`migratePolicy`), a validação da API (`region.taxRate`, que continua recusando valores fora da faixa com 400) e o Gabinete (campos, slider com marcas 0/25/50/75/100 e normalização do rascunho) usam essa fonte única.
- Nota informativa no Gabinete: "Cada alíquota vai de 0% a 100% da sua base (salário ou preço do consumo) — a decisão é sua, mesmo extrema." O texto "recomendado: 5% – 12%" foi mantido.
- **Natureza de cada imposto:**
  - Renda por classe e regional: % do salário efetivo. O regional substitui o da classe.
  - Seletivos: % do preço do consumo efetivo.
  - 100% equivale à própria base, e a arrecadação continua sobre atividade econômica real. Vagas, desempregados e crianças continuam fora da base.
- **Sem alteração:** fórmulas do orçamento, penalidade de felicidade (`taxRate × 0,8`), opinião do cidadão e regras de ideologia.

**Cidade inicial a 100%** (mesmo cenário da tabela do §3, 20 seeds): +$204,78/dia (+144,38..+302,38), com receitas de $220,40 = 2 × $110,20 a 50%, sobre os mesmos 3,1 trabalhadores e 8 moradores.

**Testes:**
- Novos:
  - ECO-37..41 (`unit/economy`): limites, `clampTaxRate`, 100% = base, regional a 100% substitui e migração.
  - POL-I-06 (`integration/economy-time`): 31/51/75/100% aceitos e persistidos, cobrança sobre a base real.
  - ECO-S-07 (`integration/economy-scenarios`): 100% = 2 × 50% sobre a mesma base.
  - UI-24/UI-25 (`mayor-panel.dom`): limites da UI iguais aos do backend; prévia = servidor a 100%.
- Ajustados:
  - POL-I-02 e VAL-I-17: a normalização agora é 0–100. O valor 70 passa a ser preservado, e 170/250 viram 100.
  - VAL-I-11: 999 e 100,01 continuam recusados.
  - VAL-I-13: as fronteiras 0, 50 e 100 são aceitas.
- **Nenhum teste de falha esperada foi enfraquecido.**

**Resultados reais desta execução:**
- `pnpm lint`: 0 problemas.
- `tsc --noEmit`: 0 erros.
- Vitest: 431 aprovados + 6 falhas esperadas (KD-01, 03, 04, 06, 12, 19).
- `CI_GATE_BUILD=offline pnpm test:ci`: APROVADO.
- Matriz: 437 casos.
- Emuladores e E2E: não executados no sandbox (sem Java e sem navegadores); rodam na CI.

**Documentado para o futuro (não implementado):**
- Diretrizes de tributação (descontentamento progressivo acima de 30%, efeitos sobre consumo, produtividade e aprovação, emigração, sonegação, greves, protestos, crises e revoltas, reação ponderada por renda disponível, custo de vida, serviços, ideologia e traços individuais).
- Propostas de expansão (modo prefeito/cidadão, controle individual, interiores, mobília, necessidades, propriedade privada, crime, corrupção, polícia/judiciário, regimes, ditaduras, mudanças de governo, crises institucionais e revoltas).
- Onde ver: `docs/ROADMAP.md`, `docs/ARQUITETURA.md` §7 e `docs/SIMULACAO.md` §2.2.

**Validação manual (complementa o §6):**
- A. No Gabinete, arrastar o slider até o fim. **Esperado:** 100%, com marcas 0/25/50/75/100; a estimativa do rascunho mostra o imposto de renda igual à soma dos salários dos trabalhadores.
- B. Digitar 85 em "Média · imposto" e 150 em "Consumo · alíquota". **Esperado:** 85 permanece; 150 vira 100.
- C. Salvar. **Esperado:** após recarregar, as alíquotas acima de 50% foram mantidas e os valores reais são iguais aos estimados.

## 10. Avaliação final — dívida offline e progressão (2026-12-14, documental)

Conversão direta dos valores medidos nos §3 e §4 (média de 20 seeds), com 1 dia real = 60 dias de jogo (1 dia de jogo = 24 min reais). **Nenhuma regra foi alterada.**

| Cenário (§3/§4) | $/dia de jogo | $/dia real (× 60) | Caixa inicial de $5.000 zera em |
|---|---|---|---|
| Cidade nova sem ação | −4,04 | ≈ −242 | ≈ 20,6 dias reais |
| Infraestrutura sem moradores | −14,02 | ≈ −841 | ≈ 5,9 dias reais |
| Alíquotas a 0% | −15,62 | ≈ −937 | ≈ 5,3 dias reais |
| Inicial, política padrão | +0,41 | ≈ +25 | — (média; há seeds com −7,54/dia ≈ −452/dia real) |
| Vila | +22,93 | ≈ +1.376 | — |
| Vila + usina + caixa d'água | +44,60 | ≈ +2.676 | — |
| Inicial a 100% | +204,78 | ≈ +12.287 | — (sem freio social; risco R-02) |

**Leitura:**
1. **Progressão.** O caminho do §4 é viável sem impostos altos nem receita artificial: equilíbrio na cidade inicial e superávit a partir da vila. O ponto frágil é a **variância entre seeds**: na cidade inicial, há famílias que deixam −$7,54/dia.
2. **Dívida offline.** Hoje é **ilimitada**. Um jogador que abandona uma cidade deficitária por uma semana volta com dívida grande (cerca de −$5.900 para infraestrutura sem moradores), e com caixa negativo a construção fica bloqueada. Sem empréstimos (Sprint 14), a única saída é demolir ou subir impostos, o que pode tornar a recuperação frustrante, mas não impossível: demolir reembolsa, e os impostos sobem até 100%.
3. **Tributação de 100%.** É a saída de crise mais forte e hoje não tem custo social além da felicidade (R-02 em `docs/ROADMAP.md`). As consequências estão planejadas nas Sprints 03, 11, 13, 25 e 38.

**Opções avaliadas (histórico da análise; a decisão aprovada está logo abaixo):**

| Opção | Efeito | Sprint |
|---|---|---|
| a) Manter sem piso | Consequência pura; risco de abandono | — |
| b) Limitar os dias offline cobrados (por exemplo, máx. N dias de jogo por ausência) | Protege quem se ausenta; não altera o online | 00.4 |
| c) Piso negativo provisório (por exemplo, −$5.000) até os empréstimos | Dívida limitada e recuperável | 00.4 → removido/revisto na 14 |
| d) Combinar b + c | Mais previsível | 00.4 |

Recomendação técnica da época: (d).

**Decisão do proprietário (D-03, 2026-12-14), distinta das opções acima:**
- **Limite:** a reconciliação financeira offline fica limitada a **24 horas reais por período de ausência** (= 60 dias de jogo = 2.880 ticks de orçamento). Vale para **receitas e despesas**.
- **Sem piso negativo.** O caixa pode continuar negativo, e a construção segue bloqueada com caixa < 0, como hoje.
- **Sem perdão de dívida.** Nenhuma dívida existente é apagada. O tempo acima de 24 horas simplesmente não gera lançamentos financeiros.
- **Efeito no pior caso medido:** infraestrutura sem moradores perde no máximo ≈ $841 por ausência, em vez de ≈ $5.900 por semana.
- **Situação atual:** ✅ continua a regra da Sprint 01, sem limite. O limite é 📋, a implementar na **Sprint 00.4**, no motor de reconciliação. Não foi implementado agora porque o proprietário não autorizou início de sprint.

**Contrato para a implementação (00.4):**
1. **Período de ausência:** intervalo contínuo sem **atividade do jogador**. Pela D-15 (2026-12-14), uma requisição automática, um polling, uma reconexão ou um GET de recarga **não** caracteriza, sozinho, uma nova sessão ativa. Os critérios de atividade são definidos e testados na Sprint 00.4 (`docs/sprints/SPRINT_00.4.md` §11). O servidor guarda o início da ausência (por exemplo `lastPlayerActivityAt`) e o tempo já processado nela, e a soma das reconciliações de uma mesma ausência nunca passa de 24 horas. Agendador, polling e várias abas não multiplicam o limite.
2. **Tempo excedente:** só lançamentos financeiros entram no limite (orçamento discriminado da Sprint 01: impostos, custos, manutenção, importação e exportação). O tempo excedente é descartado, sem lançamentos, e o marcador avança até o tick atual, sem recobrança posterior.
3. **Escopo:** relógio do jogo e dia e noite **não** são afetados. **Decisão D-10 (aprovação final, 2026-12-14):** o desgaste das vias e a deterioração da infraestrutura seguem o mesmo limite de 24 horas reais por período contínuo de ausência. O desgaste já acumulado é preservado, e recarregamentos, reconexões e várias abas não podem gerar processamento duplicado. Implementação na 00.4. Hoje vale a fórmula atual, sem limite, e o KD-06 continua aberto, com correção antecipada para a 00.4 (D-13).
4. **Intervalos de até 24 horas:** a regra da Sprint 01 continua intacta (mesma tabela ECO-S e particionamento invariante, ECO-13).
5. **Ausências acima de 24 horas:** o resultado difere, **de propósito**, do de um jogador que entrou todo dia. Por isso, o teste de paridade "offline = online" só vale até 24 horas.

Observação de balanceamento: o limite simétrico favorece quem se ausenta com caixa deficitário e reduz o ganho de quem se ausenta com superávit. Esse efeito é esperado e foi aceito na decisão. A saída permanente para dívidas continua sendo a Sprint 14 (empréstimos).

