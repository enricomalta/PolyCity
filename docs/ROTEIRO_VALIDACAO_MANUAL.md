# Roteiro consolidado de validação manual — Sprints 00, 00.1 e 01

> Consolidado em 2026-12-14, na aprovação final do roadmap (PR #8).
> **A aprovação do planejamento não homologa as mecânicas implementadas.** As Sprints 00, 00.1 e 01 continuam **AGUARDANDO VALIDAÇÃO** até o proprietário executar este roteiro e registrar o resultado. A 00.2 já foi aprovada e aparece aqui só como verificação de regressão.
> Este documento reúne em um só roteiro os passos de `docs/TESTES.md` §7, `docs/BASELINE_0.6.0.2.md` §9.6, `docs/sprints/SPRINT_01.md` §6 e §9 e `docs/VALIDACAO_LOCAL.md`. Os detalhes de cada passo continuam nesses documentos.

## 0. Ambiente

| Item | Orientação |
|---|---|
| Código | `newArena` atualizada (depois do merge do PR #8): `git fetch origin newArena && git checkout newArena && git pull` |
| Ferramentas | Node e pnpm 9.15.9 conforme `docs/VALIDACAO_LOCAL.md` §1. Java 21 só para o Firestore Emulator |
| Dados | **Somente emulador e projeto `demo-polycity`** (`docs/VALIDACAO_LOCAL.md` §5–§8). Nunca usar projeto Firebase real nem credenciais reais nos testes |
| Ambiente hospedado | A Vercel Production é hoje o único ambiente hospedado (D-11) e é publicada só a partir de `main`, então **não contém** as Sprints 00.1/01 enquanto a `newArena` não for integrada à `main`. Validar localmente |
| Navegador | Chrome/Edge para desktop. DevTools no iPhone 12 Pro para mobile. Safari real, se disponível, é registrado **separado** do WebKit automatizado |
| Observação de desempenho | FPS só vale em GPU real. Registrar a máquina usada |

## 1. Gate automatizado local (opcional; a CI já executou)

| # | Comando | Esperado |
|---|---|---|
| 1.1 | `pnpm install --frozen-lockfile` | sem erro e sem alterar o lockfile |
| 1.2 | `pnpm lint` / `pnpm typecheck` | 0 problemas / sem erros |
| 1.3 | `pnpm test` | **431 aprovados + 6 falhas esperadas (437)**. As falhas esperadas são KD-01, 03, 04, 06, 12 e 19 |
| 1.4 | `pnpm test:matrix` | `docs/MATRIZ_DE_TESTES.md` regenerada com 437 casos (descartar a alteração depois, se não houver mudança real) |
| 1.5 | `CI_GATE_BUILD=offline pnpm test:ci` (ou `pnpm test:ci` com internet) | "APROVADO" |
| 1.6 | `pnpm test:emulator:auth` / `pnpm test:emulator` (Java 21) | AEM-01..04 / EMU-01..16 aprovados. O EMU-14 tem histórico de instabilidade ocasional: repetir uma vez e registrar |
| 1.7 | `pnpm test:e2e` / `pnpm test:e2e:webkit` | E2E-01..04 aprovados (WebKit ≠ Safari real) |

## 2. Sprint 00 — documentação, testes e baseline

| # | Passo | Esperado |
|---|---|---|
| 2.1 | Ler `README.md` (seção Documentação) e abrir os links | todos abrem. O planejamento está marcado como 📋 e não descreve código pronto |
| 2.2 | Conferir `docs/BASELINE_0.6.0.2.md` e `docs/ROADMAP.md` (tabela de KDs) | cada KD aberto tem sprint de destino: 01→02, 03/12/19→03, 06→07, 04→13 |
| 2.3 | Conferir `docs/PROGRESSO.md` | status coerentes: 00.2 APROVADA; 00, 00.1 e 01 aguardando validação |
| 2.4 | Smoke manual: `/` → JOGAR → convidado | a página carrega sem erro no console (exceto avisos conhecidos de desenvolvimento) |

## 3. Sprint 00.1 — saneamento técnico

Executar com o emulador (`docs/VALIDACAO_LOCAL.md` §8.5).

| # | Passo | Esperado |
|---|---|---|
| 3.1 | **Guarda de produção:** iniciar com host de emulador e projeto **fictício** não-demo (`docs/BASELINE_0.6.0.2.md` §9.6, item 4) | o login **falha** com erro de guarda, sem contatar o emulador (fail-closed) |
| 3.2 | JOGAR como convidado → criar cidade | HUD com $5.000 e relógio "Dia 1 07:00" avançando 1 minuto de jogo por segundo |
| 3.3 | Construir via, casa, usina e caixa d'água; demolir uma construção | reembolso aplicado no caixa |
| 3.4 | **Concorrência:** duas abas, construir em tiles diferentes quase ao mesmo tempo, recarregar | as duas construções e os dois débitos existem |
| 3.5 | Gabinete: alterar uma alíquota → "Salvar políticas" → recarregar | valor mantido |
| 3.6 | Perfil: renomear uma vez (OK) e tentar de novo. Em conta nova, renomear antes de criar a cidade, criar e tentar renomear de novo | segunda tentativa recusada nos dois casos (KD-17/KD-20) |
| 3.7 | Inspector de tile: selecionar construções e tiles várias vezes e trocar de ferramenta | sem erro "Rendered more hooks" no console (KD-21) |
| 3.8 | DevTools: ação com corpo inválido e com JSON quebrado (`docs/BASELINE_0.6.0.2.md` §9.6, item 5g) | HTTP 400, saldo inalterado |
| 3.9 | Mobile: DevTools iPhone 12 Pro, retrato e paisagem | HUD utilizável; registrar problemas (correções de mobile são da Sprint 05) |
| 3.10 | **Regressão 00.2:** jogar até depois das 18:00 (≈ 11 min reais a partir das 07:00) com o painel F3 aberto | visual noturno preservado, sem congelamento na virada de luz. FPS registrado sem mascaramento |

## 4. Sprint 01 — economia e arrecadação (+ retificação 0–100%)

Valores esperados com a política padrão (`docs/sprints/SPRINT_01.md` §3, §6 e §9).

| # | Passo | Esperado |
|---|---|---|
| 4.1 | Criar cidade nova | HUD "$5.000" |
| 4.2 | Abrir o Gabinete (cidade nova: 2 casas vagas, loja e 2 estradas) | Receitas/dia $0,00 · Despesas/dia $4,04 · Saldo/dia −$4,04. "Estradas" em operação; demais serviços "só administração (sem prédio)". Linha "o caixa recebe −$0,08 a cada 30 s (48 lançamentos por dia)" |
| 4.3 | Esperar 30 s | HUD "$4.999,92" |
| 4.4 | Estrada desde a borda + rede elétrica + rede de água, 2 casas e loja; ocupar | imposto de renda com "N trabalhadores" (crianças e desempregados não contam). Importação de energia e água e manutenção aparecem. Saldo perto de zero (média de +$0,41/dia; varia com as famílias) |
| 4.5 | Construir uma casa e **não** ocupar | população e receitas não mudam (KD-02 corrigido) |
| 4.6 | Alterar a alíquota da classe média sem salvar e depois salvar | aviso "Estimativa do rascunho…" com valores atualizados. Depois de salvar, o aviso some e os valores reais coincidem com a estimativa |
| 4.7 | Duas abas abertas por 1–2 min e recarregar | mesmo caixa nas duas, sem cobrança dobrada |
| 4.8 | Serviços no nível 3 e alíquotas a 0%, esperar o caixa ficar negativo | HUD vermelho "-$…", aviso no Gabinete, construção recusada com "Caixa negativo: construções bloqueadas…" |
| 4.9 | (Opcional) DevTools offline ou sessão expirada | cartão "Não foi possível abrir a sua cidade" com "Tentar novamente" (ou "Entrar novamente" para 401); nunca o modal de criação (KD-13 corrigido) |
| 4.10 | Retificação A: arrastar o slider até o fim | 100%, com marcas 0/25/50/75/100. O imposto de renda estimado é igual à soma dos salários dos trabalhadores |
| 4.11 | Retificação B: digitar 85 em "Média · imposto" e 150 em "Consumo · alíquota" | 85 permanece; 150 vira 100 |
| 4.12 | Retificação C: salvar e recarregar | alíquotas acima de 50% mantidas; valores reais iguais aos estimados |
| 4.13 | (Opcional) Abrir um save antigo sem `prices` no emulador | abre normalmente com os defaults (KD-14 corrigido), sem HTTP 500 |

## 5. Comportamentos esperados que NÃO são regressão

| Item | Situação atual | Sprint |
|---|---|---|
| KD-01 | Relógio pode perder 1 min em fronteira exata de segundo | 02 |
| KD-03 | Spawn de moradores ignora energia e água | 03 |
| KD-12 / KD-19 | `MOVE` via API ignora a regra de terreno; mensagem com caractere corrompido | 03 |
| KD-06 | Desgaste das vias depende do padrão de acesso | 00.4 (antecipado da 07, D-13) |
| KD-04 | Opinião com 6 de 12 dimensões | 13 |
| Offline | Reconciliação financeira e desgaste **ainda sem limite**. Os limites de 24 h (D-03/D-10) são planejados para a 00.4 | 00.4 |
| Imposto de 100% | Lucrativo e sem consequência social além da felicidade (R-02) | 03, 11, 13, 25, 38 |
| Rampa de ponte | Altura dos veículos na rampa | 06 |
| Coeficientes | Aprovados provisoriamente (D-07) | 16 |

## 6. Registro do resultado

| Sprint | Itens | Resultado (OK / falha / não executado) | Observações | Decisão do proprietário |
|---|---|---|---|---|
| 00 | §1, §2 | | | ☐ Aprovar ☐ Reprovar |
| 00.1 | §1.6–1.7, §3 | | | ☐ Aprovar ☐ Reprovar |
| 01 | §4 | | | ☐ Aprovar ☐ Reprovar |

Registrar o resultado em `docs/PROGRESSO.md`. Falhas devem trazer passo, esperado × obtido, navegador ou dispositivo e, se possível, captura e console. Itens não executados ficam como **não executado**, nunca como aprovados. A Sprint 02 só começa com a validação da 01 e autorização expressa.
