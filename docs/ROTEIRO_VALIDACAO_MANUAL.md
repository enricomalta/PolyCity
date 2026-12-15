# Roteiro consolidado de validação manual — Sprints 00, 00.1, 01, 02 e 02.1

> Consolidado em 2026-12-14, na aprovação final do roadmap (PR #8).
> **A aprovação do planejamento não homologa as mecânicas implementadas.** As Sprints 00, 00.1 e 01 continuam **AGUARDANDO VALIDAÇÃO** até o proprietário executar este roteiro e registrar o resultado. A 00.2 já foi aprovada e aparece aqui só como verificação de regressão.
>
> **Atualização (2026-12-14):** as Sprints 00, 00.1 e 01 foram **aprovadas** pelo proprietário, com ressalvas (resultado em §7). O roteiro de §1 a §6 foi preservado como referência. O roteiro da **Sprint 02** (AGUARDANDO VALIDAÇÃO) está em §8.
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
| 1.3 | `pnpm test` | **450 aprovados + 5 falhas esperadas (455)** na `newArena` depois da Sprint 02. As falhas esperadas são KD-03, 04, 06, 12 e 19; o KD-01 foi corrigido na 02. Na época da homologação das Sprints 00/00.1/01: 431 + 6 (437) |
| 1.4 | `pnpm test:matrix` | `docs/MATRIZ_DE_TESTES.md` regenerada com 455 casos (descartar a alteração depois, se não houver mudança real) |
| 1.5 | `CI_GATE_BUILD=offline pnpm test:ci` (ou `pnpm test:ci` com internet) | "APROVADO" |
| 1.6 | `pnpm test:emulator:auth` / `pnpm test:emulator` (Java 21) | AEM-01..04 / EMU-01..16 aprovados. O EMU-14 tem histórico de instabilidade ocasional: repetir uma vez e registrar |
| 1.7 | `pnpm test:e2e` / `pnpm test:e2e:webkit` | E2E-01..04 aprovados (WebKit ≠ Safari real) |

## 2. Sprint 00 — documentação, testes e baseline

| # | Passo | Esperado |
|---|---|---|
| 2.1 | Ler `README.md` (seção Documentação) e abrir os links | todos abrem. O planejamento está marcado como 📋 e não descreve código pronto |
| 2.2 | Conferir `docs/BASELINE_0.6.0.2.md` e `docs/ROADMAP.md` (tabela de KDs) | cada KD aberto tem sprint de destino: 03/12/19→03, 06→00.4 (D-13), 04→13. KD-01 corrigido na 02 |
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
| ~~KD-01~~ | ✅ Corrigido na Sprint 02 (CLK-14..16); validação junto com a 02 (§8) | 02 |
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
| 00 | §1, §2 | Parcial: ver §7 | Aprovação com base nos resultados automatizados e na validação manual parcial | ☑ Aprovar (2026-12-14, com ressalvas) |
| 00.1 | §1.6–1.7, §3 | Parcial: ver §7 | Criação de cidade nova (§3.2) **não executada** | ☑ Aprovar (2026-12-14, com ressalvas) |
| 01 | §4 | Parcial: ver §7 | Criação de cidade nova (§4.1) **não executada** | ☑ Aprovar (2026-12-14, com ressalvas) |

Registrar o resultado em `docs/PROGRESSO.md`. Falhas devem trazer passo, esperado × obtido, navegador ou dispositivo e, se possível, captura e console. Itens não executados ficam como **não executado**, nunca como aprovados.

## 7. Resultado registrado (2026-12-14)

Registro **somente** do que o proprietário declarou ter executado. O ambiente (local ou hospedado) não foi informado.

| Funcionalidade validada manualmente | Resultado | Itens do roteiro relacionados (correspondência **parcial**) |
|---|---|---|
| Carregamento de cidade existente | OK | §2.4 (smoke) |
| Construção de residência | OK | §3.3 (parte "casa"), §4.4 (parte) |
| Demolição de residência | OK | §3.3 (parte "demolir") |
| Receitas e despesas municipais | OK | §4.2 / §4.4 (exibição no Gabinete; os valores exatos da cidade nova não foram declarados) |
| Alteração de impostos | OK | §3.5, §4.6 (parte) |
| Persistência após recarregamento | OK | §3.5 (recarregar), §4.12 (parte) |

**Não executados** (não declarados pelo proprietário):
- §1 (gate local, opcional; a CI executou);
- §2.1–2.3;
- **§3.2 e §4.1, criação de cidade nova** (já existia uma cidade cadastrada);
- §3.1, §3.4, §3.6–3.10;
- §4.3, §4.5, §4.7–4.13.

Nenhum desses itens é declarado como aprovado. A aprovação das sprints é uma decisão do proprietário, tomada com base nos resultados automatizados e na validação parcial acima.

## 8. Sprint 02 — dia/noite, céu, iluminação e sincronização (AGUARDANDO VALIDAÇÃO)

O relógio começa às 07:00 de cada cidade nova e avança 1 minuto de jogo por segundo real. As 18:00 chegam 11 min reais depois das 07:00, e um dia inteiro dura 24 min reais. Basta acompanhar o relógio do HUD: não há relógio de teste na interface. Usar uma cidade existente (emulador / `demo-polycity`), com algumas casas ocupadas.

| # | Passo | Esperado |
|---|---|---|
| 8.1 | Abrir a cidade e anotar o horário do HUD | Aparência coerente com o horário logo ao carregar (dia claro entre 07:00 e 18:00; noite escura entre 20:00 e 05:00) |
| 8.2 | Acompanhar o HUD por 60 s | O minuto avança 1 a cada segundo, sem pular nem repetir minuto (KD-01) |
| 8.3 | **Entardecer sem recarregar:** observar de 17:50 a 20:10 | Céu, neblina e luz escurecem **continuamente** de 18:00 a 20:00. Às 19:00 o céu está a meio caminho; às 20:00 é noite plena, igual à baseline. As janelas das casas ocupadas acendem em degraus (18:27, 18:50, 19:11, 19:34) até o brilho pleno. **Não pode** ficar "meio escuro" depois das 20:00 |
| 8.4 | **F5 em cada etapa:** recarregar às ~18:30, 19:00, 22:00, 00:00 (virada de dia), 05:30 e 06:30 | Após a recarga, a aparência (céu, luz, janelas) é a mesma de antes do F5, com a mínima diferença de alguns segundos de jogo |
| 8.5 | **Amanhecer:** observar de 04:50 a 07:10 | O céu clareia continuamente de 05:00 a 07:00. As janelas diminuem (05:27 e 05:50) e apagam às 06:00 |
| 8.6 | **Desempenho:** painel F3 aberto durante a virada das 18:00 e das 06:00 | Sem congelamento na virada e sem queda de FPS atribuível à transição. Registrar FPS e máquina (sem mascaramento; GPU real) |
| 8.7 | **Período offline:** fechar a aba por 3–5 min reais e reabrir | O HUD mostra o horário avançado. Céu, luz e prédios já aparecem corretos para esse horário, sem precisar de outro F5 |
| 8.8 | **Rede instável:** DevTools → Network → Offline por ~10 s, cobrindo as 18:00 (ex.: 17:55 → 18:05); depois Online | Céu e janelas mudam mesmo offline. Ao voltar, em até ~5–10 s, os moradores passam a voltar para casa (o tráfego segue o servidor). Antes, isso só acontecia com F5 |
| 8.9 | **Viagens dia/noite:** observar às 06:00 e às 18:00 | Às 06:00 os moradores vão ao trabalho; às 18:00 voltam para casa. Comportamento igual ao anterior |
| 8.10 | **Mobile:** DevTools iPhone 12 Pro, retrato e paisagem, durante uma transição | Mesma aparência e sem travamento (WebKit automatizado ≠ Safari real) |

Registrar em `docs/PROGRESSO.md`: passo, resultado (OK / falha / não executado), navegador ou dispositivo e, em caso de falha, horário do HUD, captura e console.

| Sprint | Itens | Resultado | Observações | Decisão do proprietário |
|---|---|---|---|---|
| 02 | §8.1–8.10 | | | ☐ Aprovar ☐ Reprovar |

## 9. Preparação do DebugTools (Sprint 02.1)

1. No ambiente em que a validação for feita (local com `.env.local`, ou Vercel, por decisão do proprietário), definir `DEBUGTOOLS_ENABLED=true` e `DEBUGTOOLS_ALLOWED_UIDS=<seu uid>`. O uid aparece no Firebase Console → Authentication. Reiniciar o servidor (local) ou fazer redeploy (Vercel).
2. Recomendação: allowlist só com a sua conta; depois da validação, apagar as duas variáveis ou deixar `DEBUGTOOLS_ENABLED` vazio.
3. Nunca usar uma conta de outro jogador. O DebugTools não escreve em cidades reais, mas a cópia lê a **sua** cidade.

## 10. Sprints 02 + 02.1 — roteiro conjunto (AGUARDANDO VALIDAÇÃO)

A validação da Sprint 02 (§8) pode ser feita em tempo real **ou** com o relógio visual do DebugTools. Os passos 10.1–10.6 substituem a espera de 11 min do §8.3/§8.5. Os passos 8.2, 8.4, 8.7, 8.8 e 8.10 continuam no relógio real.

| # | Passo | Esperado |
|---|---|---|
| 10.1 | Abrir `/game`, pressionar **F4**; depois **F3** | Os dois painéis abrem e convivem. O F4 mostra o selo "acesso completo". Com as variáveis vazias: selo "desativado", registro navegável e nenhum botão de comando habilitado |
| 10.2 | Navegar pelas categorias e buscar "eleicao" (sem acento) | Todas as 14 categorias aparecem. "Eleições" está bloqueado e mostra a sprint 15, a versão, as dependências e nenhum controle |
| 10.3 | Visual → Relógio visual: **fixo** às 19:00 | Céu a meio caminho; indicador "Relógio visual" no canto. O HUD continua no horário real |
| 10.4 | Fixo em 20:00, 22:00, 05:30, 06:30 | 20:00 e 22:00 = noite plena igual à baseline; 05:30 = clareando; 06:30 = janelas apagadas |
| 10.5 | **Acelerado** 30× a partir das 17:50 (≈ 5 min reais até 20:10) | Escurecimento contínuo de 18:00 a 20:00; janelas acendem em degraus (18:27, 18:50, 19:11, 19:34); nada fica "meio escuro" depois das 20:00 |
| 10.6 | "Voltar ao real" e F5 | Aparência volta ao horário do HUD; nenhuma alteração no servidor, no caixa nem no horário do jogo |
| 10.7 | DebugTools → Cenários experimentais → criar **em branco** | Cenário aparece pausado, com caixa $5.000 e relógio "Dia 1 07:00". A cidade real não muda (conferir o HUD após F5) |
| 10.8 | Criar **cópia da minha cidade**; no cenário, demolir uma casa e ajustar o caixa para $0 | O cenário muda; a cidade real (HUD após F5) continua com as mesmas construções e o mesmo caixa |
| 10.9 | Tempo: ir para 18:00 sem processar economia; depois avançar 1 dia processando economia | Primeiro: horário 18:00, caixa inalterado. Depois: caixa muda pelos 48 lançamentos; histórico registra os dois comandos com instante real e simulado |
| 10.10 | Na **cópia** (com moradores e serviços): Balanceamento → dobrar `serviceOperationCostPerResidentPerLevel` (0,1 → 0,2); avançar 1 dia | A despesa diária do cenário aumenta; o valor do código continua exibido ao lado; "restaurar" volta ao padrão. Exportar patch A: só a mudança, com arquivo e símbolo |
| 10.11 | População: preencher até 200 cidadãos; inspetor de cidadãos | Cidadãos com casa e emprego coerentes; integridade sem falhas |
| 10.12 | God Mode: construção gratuita ligada, construir com caixa negativo; desligar e repetir | Ligado: constrói sem cobrar. Desligado: recusado pela regra da Sprint 01 |
| 10.13 | Snapshot manual → alterar caixa → restaurar; desfazer e refazer | Estado volta inteiro e o relógio fica pausado; desfazer/refazer alternam o último comando |
| 10.14 | Exportar cenário (B), abrir o arquivo num editor e importar | O arquivo não contém uid, e-mail nem tokens. A importação mostra a prévia e recria o cenário com o mesmo estado final |
| 10.15 | Preset "Entardecer (18:00)" (com o cenário ativo) | O céu e o relógio do HUD mostram 18:00 do cenário sem nenhum passo extra (ver §11.5) |
| 10.16 | Conta fora da allowlist (ou anônima) | Selo "sem permissão"; nenhum comando habilitado; `POST /api/debug` responde 403 |
| 10.17 | Mobile (DevTools iPhone 12 Pro) com o F4 aberto | Painel utilizável e redimensionável; a cena continua navegável |

| Sprint | Itens | Resultado | Observações | Decisão do proprietário |
|---|---|---|---|---|
| 02 | §8.1–8.10 (ou §8 + §10.3–10.6) | | | ☐ Aprovar ☐ Reprovar |
| 02.1 | §9, §10.1–10.17, §11.1–11.16 | | | ☐ Aprovar ☐ Reprovar |

## 11. Sprint 02.1 — cenário ativo integrado ao jogo (prompt 11, AGUARDANDO VALIDAÇÃO)

Pré-requisito: §9. Anotar antes o caixa, o nome e o horário da cidade oficial (HUD). Usar uma cidade com pelo menos uma via (o id aparece no Inspetor de entidades do F4).

| # | Passo | Esperado |
|---|---|---|
| 11.1 | F4 → Cenários → criar **cópia da minha cidade** | Mapa, nome (barra superior), caixa, população e relógio passam a ser os do cenário; indicador "Cenário · nome · Dia N hh:mm · pausado · Sair" aparece no canto inferior direito |
| 11.2 | Fechar o F4 (F4 ou ×) | O jogo continua no cenário; o indicador permanece |
| 11.3 | Com o cenário **pausado**, esperar 1 min | Relógio do HUD e do indicador e o céu não mudam; **carros parados no lugar** (prompt 17) e nenhum carro novo; câmera, menus e Inspetor continuam funcionando |
| 11.4 | Tempo → **Retomar**; depois velocidade **10×** | 1×: 1 min de jogo por segundo real. 10×: 10 min de jogo por segundo; o indicador mostra "10×" |
| 11.5 | Pausar; preset **Entardecer (18:00)** | HUD 18:00, céu de entardecer e janelas acendendo conforme a Sprint 02 |
| 11.6 | Economia → ajustar caixa +1000 | HUD mostra o novo caixa na hora |
| 11.7 | Vias → desgaste **100** na via escolhida | A via aparece interditada na cena (visual de via fechada); o histórico do F4 mostra "Desgaste … → 100.0 (CLOSED)" |
| 11.8 | Desgaste **0** na mesma via | A via volta ao normal |
| 11.9 | Menu normal de construção: construir uma loja; demolir algo; mover/girar uma construção | Tudo acontece no cenário (histórico do F4 registra `game.action`); caixa do HUD é o do cenário |
| 11.10 | Gabinete (`/game/mayor`) → mudar imposto → Salvar | O indicador aparece no Gabinete; o imposto muda só no cenário |
| 11.11 | Snapshot → mudar algo visível → Restaurar | A cena volta ao estado do snapshot; o relógio pausa |
| 11.12 | F5 | A mesma aba reabre no cenário |
| 11.13 | Abrir `/game` em **outra aba** | A nova aba mostra a cidade oficial (o cenário é por aba) |
| 11.14 | Na primeira aba: **Sair** no indicador | Volta à cidade oficial com caixa, nome, construções e via **iguais aos anotados**; o indicador some |
| 11.15 | F5 na cidade oficial | Continua igual ao anotado (nada experimental foi gravado) |
| 11.16 | F4 → selecionar o cenário de novo → abrir o resumo → clicar em "4 problema(s) de integridade" | A lista começa recolhida; ao clicar, cada problema mostra origem, tipo (`referentialIntegrity`), entidade (`c_…`) e descrição (`… mora em construção inexistente (b_bfdryauc)`). Esperado pelo diagnóstico (reproduzido em ASC-12): os 4 relatados aparecem como "já na cidade oficial" (cidadão mora em construção inexistente). Se algum aparecer como "surgiu no cenário", anotar o texto. Nada é corrigido automaticamente |
| 11.17 | (prompt 13) Com a lista de integridade aberta (ex.: 32 itens), rolar até o fim no tamanho normal, depois **maximizado** e depois **redimensionado** pelo canto | O último item é alcançável nos três modos; cabeçalho, busca e rodapé ficam fixos; ao rolar dentro do painel o mapa **não** dá zoom nem gira |
| 11.18 | (prompt 13) Clicar em **Copiar JSON** e colar num editor | O JSON tem `total` igual ao indicador, uma entrada por problema, `byOrigin` e `official.issues`. Se `byOrigin.SCENARIO` for maior que 0, enviar o JSON ao desenvolvimento |
| 11.19 | (prompt 13) Criar 2 ou 3 cenários "Cópia da minha cidade" seguidos **sem mexer na cidade oficial** entre eles | Todos mostram o mesmo número de problemas da oficial (não aumenta a cada criação). Se aumentar sem demolição na oficial, enviar o JSON de cada um |
| 11.20 | (prompt 14) Num cenário com mais de 50 problemas (se houver), abrir a lista | O indicador mostra o número **real**; a lista avisa "Mostrando 50 de N" e **Carregar todas** traz as N; **Copiar JSON** traz `total` = `listed` = N e `complete: true` |

## 12. Prompt 17 — tráfego interno, veículos infinitos, ocupação no cenário, deslocamentos, pausa e câmera (AGUARDANDO VALIDAÇÃO)

Pré-requisito: DebugTools habilitado para a conta (como no §11). Anotar antes o caixa, a população e o número de cidadãos da **cidade oficial** (F3) para conferir no fim. Nada aqui altera a cidade oficial.

| # | Passo | Esperado |
|---|---|---|
| 12.1 | F4 → Cenários → criar cenário **em branco** | O cenário abre **pausado** (ver §12.15) com 2 casas, 2 ruas e 1 loja, sem borda nem redes. Nenhum caminhão de mudança aparece (falta borda e infraestrutura) |
| 12.2 | Construir uma rua da casa até a **borda** do mapa, uma usina e uma caixa d'água ao lado da rua, e rede elétrica e esgoto ligando as fontes à rua da casa | Com o cenário pausado, **nenhum** caminhão nasce |
| 12.3 | Tempo → **Retomar** | Um caminhão entra pela borda e vai até a casa; ao chegar, a casa fica ocupada, o HUD mostra a população maior e o histórico do F4 registra "Deslocamentos concluídos: 1 mudança(s)…". **Não** chegam novos caminhões para a mesma casa |
| 12.4 | Esperar até o dia (ou Pausar → "Ir para horário" 06:00 → Retomar) | O adulto empregado sai de carro de casa para a loja (só com rua até a loja: construir uma rua ao lado dela se faltar) e, ao chegar, passa a WORK (Inspetor/F3). O histórico acumula os lotes numa só linha ("— N lotes acumulados") |
| 12.5 | Pausar com carros andando | Os carros **param no lugar**; nenhum carro novo; o relógio para |
| 12.6 | Ainda pausado: "Ir para horário" **18:00** | O relógio vai a 18:00, o cenário **continua pausado**, os moradores passam a TO_HOME, mas **nenhum** carro sai até retomar |
| 12.7 | Ainda pausado: "Ir para horário" 06:00 com **Processar cidadãos** desmarcado | Relógio avança; os moradores **não** mudam de estado (opção respeitada) |
| 12.8 | Retomar; depois velocidade **5×** | Os carros voltam a andar do ponto em que pararam; em 5× andam mais rápido (limite visual de 10×); as chegadas completam o ciclo HOME → TO_WORK → WORK → TO_HOME → HOME |
| 12.9 | Num cenário (cópia ou em branco), montar uma rede de ruas **sem ligação com a borda** contendo uma casa ocupada e um local de trabalho | Os moradores vão e voltam do trabalho por essa rede. Uma casa vaga nessa rede **não** recebe caminhão (imigração exige borda) |
| 12.10 | Colocar o trabalho numa rede de ruas **separada** da casa | Nenhum carro tenta ir de uma rede à outra |
| 12.11 | Interromper (fechar/demolir) uma rua no meio do caminho de um carro | O carro some; nenhum carro novo tenta a rota interrompida; após reabrir, as viagens voltam |
| 12.12 | Deixar o cenário rodando 10 min em 10× | O número de carros não cresce sem parar (máx. 20) e não há caminhões repetidos para a mesma casa |
| 12.13 | Inspetor do F4 → **Focar câmera** numa casa, num prédio alto (ex.: usina ou prédio de alta renda), numa rua e numa construção no canto oposto do mapa | Cada foco centraliza a entidade, aproxima para casas e afasta para prédios altos (prédio inteiro visível); depois do foco, arrastar, girar, zoom e WASD funcionam normalmente; arrastar durante a transição cancela o foco. **Recentralizar** volta à vista inicial |
| 12.14 | Repetir 12.13 na **cidade oficial** (sair do cenário) e repetir 12.9 com a cidade oficial se ela tiver uma rede interna | Mesmo comportamento |
| 12.15 | — | **Por que o cenário começa pausado:** `freshState` cria todo cenário com `sim.paused: true`, e restaurar snapshot ou importar também pausam. Assim o início é determinístico (o estado não muda enquanto o jogador se orienta, e o replay parte do mesmo instante). Basta **Retomar** |
| 12.16 | Sair do cenário; F5 | Caixa, população e cidadãos da cidade oficial **iguais aos anotados** |

Se algum passo falhar: anotar o passo, o horário do jogo e o texto do histórico do F4, e enviar o **Copiar JSON** do cenário.

## 13. Prompt 18 — compatibilidade de arquivos, cidadãos sem rota e limite do replay (AGUARDANDO VALIDAÇÃO)

| # | Passo | Esperado |
|---|---|---|
| 13.1 | F4 → Presets, importar e exportar → **Importar cenário (B)** com um arquivo exportado antes desta entrega (registro 02.1.0 ou 02.1.1) | A prévia mostra **aviso** "Arquivo do registro 02.1.x (compatível; atual 02.1.2)…" e nenhum erro; ao confirmar, o cenário é criado e o relatório de replay não tem erros |
| 13.2 | Editar o arquivo do 13.1 trocando `registryVersion` para `09.9.9` e importar | A prévia mostra **erro** em `registryVersion` (versões suportadas: 02.1.0, 02.1.1, 02.1.2) e nada é criado |
| 13.3 | Num arquivo 02.1.0, acrescentar em `commands` um item `game.action` e importar | Erro "Comando game.action não existe no registro 02.1.0" |
| 13.4 | Exportar um cenário agora e reimportá-lo | Sem aviso de versão (arquivo 02.1.2) |
| 13.5 | Num cenário, deixar uma casa ocupada com empregado e o trabalho **sem** rua ligando os dois; esperar a virada das 06:00 | O empregado **não** entra em TO_WORK (Inspetor/F3: em casa), nenhum carro sai; continua empregado no mesmo trabalho |
| 13.6 | Construir a rua que liga casa e trabalho, ainda de dia | Logo após a construção o empregado passa a TO_WORK, **um** carro sai e, ao chegar, ele fica WORK |
| 13.7 | Com o empregado no trabalho, demolir/fechar a rua e esperar as 18:00 | Ele **não** entra em TO_HOME (continua no trabalho), nenhum carro sai |
| 13.8 | Reconstruir/reabrir a rua à noite | Ele passa a TO_HOME, um carro volta para casa e, ao chegar, fica HOME |
| 13.9 | DebugTools → Vias → desgaste 100 numa rua do caminho de alguém em TO_WORK; depois desgaste 0 | Com 100 (rua fechada) ele volta a HOME; com 0, se for dia, sai de novo para o trabalho |
| 13.10 | Repetir 13.5–13.8 na **cidade oficial** (se houver casa e trabalho separáveis) | Mesmo comportamento; nenhum morador some; população e empregos iguais |
| 13.11 | Painel "Arquivo de cenário (JSON B)" e "Perfil de regressão (JSON C)" com um cenário ativo | Linha "Registro de replay: N/500 operações" (amarela a partir de 450) |
| 13.12 | (Opcional, longo) passar de 500 operações num cenário | Histórico avisa "Registro de replay no limite (500)…", os painéis B/C mostram alerta vermelho e **Exportar** é recusado com a mesma mensagem; **Desfazer** a última operação volta a permitir exportar |
| 13.13 | Sair do cenário; F5 | Cidade oficial igual à anotada (a única mudança possível é de estado de deslocamento de quem não tem rota, aplicada pelo próprio jogo) |
| 13.14 | (Efeito colateral registrado) De dia, com um morador que já voltou para casa (HOME) e rota existente, construir ou demolir qualquer rua | Ele sai de novo para o trabalho (nova tentativa após mudança de vias). Anotar se esse comportamento é aceitável |
| 13.15 | F4 → Inspetor → Cidadãos → um órfão do KD-22 (moradia demolida) | `estado` pode ser HOME, mas `moradia` mostra "(inexistente — inconsistência de integridade)" e a integridade continua acusando o cidadão |

