# Progresso das sprints

> Atualizar ao fim de cada sprint. Status possíveis: **PENDENTE**, **EM EXECUÇÃO**, **AGUARDANDO VALIDAÇÃO**, **APROVADA**.
> Uma sprint só fica APROVADA depois da validação humana (teste manual, `docs/TESTES.md` §7). Compilar não basta.

| Sprint | Entrega (ROADMAP) | Status | Hash base | Hash final | Evidências | Bloqueios / decisões |
|---|---|---|---|---|---|---|
| 00 | Documentação, testes automatizados, CI e baseline | **APROVADA** (proprietário, 2026-12-14, com ressalvas: validação manual parcial; ver `docs/ROTEIRO_VALIDACAO_MANUAL.md` §7) | `986e8cb` | commit da consolidação (`v0.6.0.3: establish documentation, automated tests and technical baseline`; hash no `git log`) | `docs/BASELINE_0.6.0.2.md` §1–8, `docs/MATRIZ_DE_TESTES.md`, `docs/TESTES.md` | Bloqueios do relatório → Sprint 00.1 |
| 00.1 | Saneamento técnico: KD-15/16, concorrência, validação, perfil, P-03, P-04, E2E, CI + validação final (P-02, KD-12/13, roteiro local, CI) | **APROVADA** (proprietário, 2026-12-14, com ressalvas: validação manual parcial; ver `docs/ROTEIRO_VALIDACAO_MANUAL.md` §7) | `986e8cb` | mesmo commit da consolidação (Sprints 00 + 00.1 juntas) | `docs/sprints/CHECKPOINT_00_00.1.md`, `docs/sprints/SPRINT_00.1.md` §5–7, `docs/BASELINE_0.6.0.2.md` §9–10, `docs/VALIDACAO_LOCAL.md` | Firestore Emulator (EMU-01..16), E2E-10, WebKit, Safari real, `pnpm build` com rede e jogo manual: **pendentes** até os resultados do proprietário. Publicação da CI depende de autorização |
| 00.2 | Otimização de desempenho (P1, P4, P5, P6) e painel F3 | **APROVADA** (proprietário, 2026-12-14) | `1f78189` | merge na `newArena` (hash no `git log`; commits `42199b9` P6, `4f238e1` P5, `db416c4` P4, `cd83b72` P1, `dcb58a5` F3) | `docs/sprints/SPRINT_00.2.md` §3 (antes × depois), PERF-01..32 | GPU real, WebKit/Safari e Firestore Emulator não executados. P2/P3/P7 e atualização do `next` dependem de autorização |
| 01 | Economia, arrecadação, base temporal e orçamento (+ retificação 0–100%) | **APROVADA** (proprietário, 2026-12-14, com ressalvas: validação manual parcial; ver `docs/ROTEIRO_VALIDACAO_MANUAL.md` §7) | `1bf11db` | PR #6 → `b85cc08`; retificação PR #7 → `f63c7eb` | `docs/sprints/SPRINT_01.md` §3 (antes × depois), §6 (roteiro manual), §9 (retificação da tributação); ECO-01..41, ECO-I-01..09, POL-I-06, ECO-S-01..07, PER-06..08, UI-20..34 | KD-02, KD-13, KD-14 corrigidos e promovidos. Retificação: alíquotas 0–100% centralizadas (decisão 1 do §8 resolvida). Pendentes no §8: dívida offline, coeficientes, ponte no transporte |
| 02 | Dia/noite, céu, iluminação e sincronização | **AGUARDANDO VALIDAÇÃO** (aprovada tecnicamente no prompt 9; validação manual conjunta com a 02.1) | `8df2290` | PR #10 → `8e65c19` | `docs/sprints/SPRINT_02.md` §Registro; roteiro manual `docs/ROTEIRO_VALIDACAO_MANUAL.md` §8; CLK-14..28, UI-40..44 | **KD-01 corrigido e promovido** (CLK-14..16). 5 falhas esperadas preservadas (KD-03, 04, 06, 12, 19) |
| 02.1 | DebugTools: God Mode, Simulation Control Center e Runtime Editor (F4) | **AGUARDANDO VALIDAÇÃO** | `8e65c19` | PR #11 → merge na `newArena` (hash no `git log`) | `docs/sprints/SPRINT_02.1.md`; `docs/DEBUGTOOLS*.md`; roteiro conjunto `docs/ROTEIRO_VALIDACAO_MANUAL.md` §10; DBG-01..29, DBG-I-01..51, CLK-29..31, UI-45..50 | ativação exige `DEBUGTOOLS_ENABLED=true` + uid em `DEBUGTOOLS_ALLOWED_UIDS` (decisão do proprietário; nenhuma variável foi cadastrada) |
| 00.3 | Migração para Supabase e PostgreSQL + contrato territorial | PENDENTE · 📋 | | | | ordem aprovada (D-01: depois da 02 e da 02.1, prompt 9); projeto `polycity-dev` criado (D-09); AR-02/04/05/06 |
| 00.4 | Motor de simulação e persistência inteligente | PENDENTE · 📋 | | | | AR-01; sincronização do relógio do navegador com horário autoritativo do servidor (prompt 9); rebobinar do DebugTools; limite offline de 24 h reais para finanças (D-03) e desgaste (D-10); **KD-06** (antecipado da 07, D-13) |
| 00.5 | Escalabilidade e observabilidade | PENDENTE · 📋 | | | | reavaliação de P2/P3/P7 (sem implementar) |
| 03 | Imigração válida e emigração animada | PENDENTE | | | | KD-03, KD-12 (todas as construções; sem relevo), KD-19 |
| 04 | Primeiro clique de demarcação de bairros | PENDENTE | | | | |
| 05 | Mobile: câmera, gestos e HUD responsiva | PENDENTE | | | | |
| 06 | Pontes contínuas e altura dos veículos | PENDENTE | | | | regras de pontes/transporte (2026-12-14) |
| 07 | Fundação operacional dos serviços, verbas e manutenção | PENDENTE | | | | KD-06 antecipado para a 00.4 (D-13); reparo de vias |
| 08 | Resíduos, aterro, incineração e reciclagem | PENDENTE | | | | |
| 09 | Saúde, doenças, poluição e cemitérios | PENDENTE | | | | |
| 10 | Educação, segurança, prevenção e comunidade | PENDENTE | | | | |
| 11 | Indústria, comércio, importações e construção | PENDENTE | | | | |
| 12 | Transporte urbano e pontos sobre a estrada | PENDENTE | | | | sem paradas sobre pontes (D-05); investigar `BUS_BRIDGE` (D-06) |
| 13 | Identidade, opinião e rede social | PENDENTE | | | | KD-04 |
| 14 | Bancos e empréstimos | PENDENTE | | | | |
| 15 | Eleições semanais reais | PENDENTE | | | | |
| 16 | Integração, balanceamento e release 0.7.0 | PENDENTE | | | | |
| 17 | Dados e ferramentas de relevo + contrato territorial | PENDENTE | | | | |
| 17.1 | Compra e desbloqueio de chunks | PENDENTE · 📋 | | | | AR-03, AR-08 |
| 17.2 | Chunk streaming | PENDENTE · 📋 | | | | |
| 17.3 | LOD e otimização gráfica | PENDENTE · 📋 | | | | P2/P3 só com autorização |
| 18 | Estradas, pontes e redes em elevação | PENDENTE | | | | |
| 19 | Edificações, fundações, overlays e tráfego em relevo | PENDENTE | | | | |
| 19.1 | Pipeline de assets e Asset Registry | PENDENTE · 📋 | | | | ⏳ direitos comerciais (Tripo AI) |
| 20 | Integração e release 0.8.0 | PENDENTE | | | | |
| 21 | Fundação do modo cidadão | PENDENTE · 📋 | | | |  |
| 22 | Interiores procedurais | PENDENTE · 📋 | | | |  |
| 23 | Sistema de mobília | PENDENTE · 📋 | | | | ordem aprovada: depois da 25 (D-02) |
| 24 | Necessidades e rotinas individuais | PENDENTE · 📋 | | | |  |
| 25 | Economia pessoal e familiar | PENDENTE · 📋 | | | | ordem aprovada: antes da 23 (D-02) |
| 26 | Famílias e relações sociais | PENDENTE · 📋 | | | |  |
| 27 | Integração e release 0.9.0 | PENDENTE · 📋 | | | |  |
| 28 | Criminalidade individual | PENDENTE · 📋 | | | |  |
| 29 | Polícia e ocorrências | PENDENTE · 📋 | | | |  |
| 30 | Investigações | PENDENTE · 📋 | | | |  |
| 31 | Sistema jurídico e prisional | PENDENTE · 📋 | | | |  |
| 32 | Corrupção e abuso de poder | PENDENTE · 📋 | | | |  |
| 33 | Integração e release 0.10.0 | PENDENTE · 📋 | | | |  |
| 34 | Instituições e legislação | PENDENTE · 📋 | | | |  |
| 35 | Partidos e oposição | PENDENTE · 📋 | | | |  |
| 36 | Regimes políticos | PENDENTE · 📋 | | | |  |
| 37 | Instituições militares | PENDENTE · 📋 | | | |  |
| 38 | Protestos e crises sociais | PENDENTE · 📋 | | | |  |
| 39 | Integração e release 0.11.0 | PENDENTE · 📋 | | | |  |
| 40 | Integração geral | PENDENTE · 📋 | | | |  |
| 41 | Escalabilidade e balanceamento final | PENDENTE · 📋 | | | |  |
| 42 | Release 1.0.0 | PENDENTE · 📋 | | | |  |

## Sprint 02.1 — registro (DebugTools)

- **Data:** 2026-12-14. **Base:** `newArena` @ `8e65c19` (merge do PR #10). **Autorização:** prompt 9 do proprietário (Sprint 02.1 entre a 02 e a 00.3; 53 sprints). A Sprint 00.3 **não** foi iniciada.
- **Entregas (implementadas):**
  - painel **F4** (`components/debug/`), independente do F3; os dois podem ficar abertos; barra lateral por categoria, busca global sem acento, favoritos, histórico do cenário + console, inspetor de entidades, importação/exportação com prévia, snapshots, desfazer/refazer, minimizar/expandir/redimensionar;
  - registros (`lib/debug/registry/`): **50 módulos** (10 implementados, 8 parciais, 32 bloqueados com sprint/versão/dependências/critério), 44 comandos (41 de servidor, 3 locais/visuais; `game.action` no prompt 11, `traffic.completeTrips` no prompt 17), 16 parâmetros (7 substituíveis no cenário), 12 eventos (4 reais, 8 bloqueados), 5 inspetores, 4 presets;
  - rota `/api/debug` com autorização no servidor (`DEBUGTOOLS_ENABLED` exato + `DEBUGTOOLS_ALLOWED_UIDS`; `NODE_ENV` ignorado), allowlist de comandos e argumentos, limite de taxa, `commandId` idempotente, revisão esperada (409), histórico completo e limites de tamanho;
  - **cenários experimentais isolados** (`debugSandboxes/`, `debugSnapshots/`, `debugUsers/`): em branco, cópia somente leitura da própria cidade, importação de cenário; até 5 por usuário; cidades reais nunca recebem escrita;
  - motor de cenários (`lib/debug/server/engine.ts`) que reutiliza as regras do jogo (`reconcileCityDoc`, `applyActionToCityDoc`, `buildNewCityDoc`, `settleHousehold`, `cityDocToState`) — tempo (pausar, velocidade, ticks, avançar minutos→anos, ir para horário/dia com escolha das consequências), economia, balanceamento (7 coeficientes com efeito real), população sintética com integridade, felicidade com override explícito, construções, vias, God Mode, eventos e presets;
  - relógio **visual** local (só céu, luz e janelas) para validar a Sprint 02 sem tocar servidor/caixa;
  - contratos JSON **A** (patch de configuração), **B** (cenário, com replay determinístico) e **C** (perfil de regressão, executado no servidor com invariantes e tolerâncias).
- **Mudanças no motor do jogo (sem alterar regras):** extração/exportação de funções puras em `lib/game/server.ts`; `EngineOptions` opcional (coeficientes, fluxos congelados, desgaste/rotina congelados, fonte de aleatoriedade com padrão `Math.random`); `BudgetCoefficients` em `balance.ts` com os mesmos valores da Sprint 01; `applyBudgetTicks(..., flow?)` em `economy.ts`. Todos os testes anteriores continuam iguais.
- **Bloqueado de propósito:** rebobinar para instante arbitrário (00.4), KD-06 e reconciliação offline (00.4), persistência PostgreSQL (00.3), todas as categorias das sprints futuras.
- **Testes:** lint e typecheck sem erros; Vitest **522 aprovados + 5 falhas esperadas (527)** em 42 arquivos; `CI_GATE_BUILD=offline pnpm test:ci` **APROVADO**; matriz com 527 casos; DBG-01..25 (unidade), DBG-I-01..39 (integração), CLK-29..31, UI-45..49 (DOM). E2E, emuladores e WebKit rodam na CI; no sandbox ficaram **não executados**.
- **Correção funcional (prompt 11):** o cenário selecionado no F4 passou a ser a **fonte ativa** do jogo inteiro (mapa, HUD, relógio, céu, vias, Inspetor, Gabinete); ações normais vão para o cenário via `game.action`; pausa/velocidade controlam o relógio exibido; indicador "Cenário" com Sair; cidade oficial nunca escrita. Integridade: 4 `referentialIntegrity` vindos da cidade oficial (DEMOLISH de casa ocupada não remove moradores) — só diagnosticado. Vitest **544 aprovados + 5 falhas esperadas (549)**. Detalhes: `docs/sprints/SPRINT_02.1.md`.
- **Merge do PR #13 (prompt 12):** `59e6d45` na `newArena`, CI pós-merge verde. **Não é homologação.** Indicador de integridade expansível (recolhido por padrão; tipo, entidade e descrição). Diagnóstico do cenário do proprietário: os 4 órfãos de `b_bfdryauc` vêm da cidade oficial (DEMOLISH de casa ocupada) → **KD-22** (Sprint 03, `it.fails`). Vitest **545 + 6 falhas esperadas (551)**.
- **Prompt 13 (PR aberto, sem merge):**
  - **Duplicação de integridade a cada cenário: não reproduzida.** Ver `docs/sprints/SPRINT_02.1.md`.
    - Cinco cenários seguidos da mesma oficial com 4 inconsistências terminaram com 4 cada, sem duplicatas, UI igual ao backend e oficial intacta (DBG-I-43, ASC-13).
    - 4 → 32 é compatível com novos órfãos do KD-22 na oficial entre as criações, a confirmar pelo novo **Copiar JSON**.
  - **Rolagem do F4 corrigida:** a barra superior agora tem limite e o detalhe do resumo rola por dentro, sem vazar a rolagem para o jogo (ASC-14).
  - Vitest **549 + 6 falhas esperadas (555)**.
- **Merge do PR #15 (prompt 14):** `94adc83` na `newArena`, CI pós-merge verde. **Não é homologação.**
- **Prompt 14 (PR aberto, sem merge):** extensão aditiva da integridade.
  - `total`, `truncated` e `storedLimit` foram adicionados.
  - A recusa de comandos usa a contagem **real**, corrigindo um defeito latente acima de 50 (DBG-I-44).
  - Novo `GET ?integrity=all` paginado e sob demanda.
  - O F4 mostra o total real e copia tudo.
  - Contratos A, B e C e registro inalterados.
  - A investigação **4 → 32 continua aberta** (pendência 6).
  - Vitest **554 + 6 falhas esperadas (560)**.
- **Pendências registradas (não corrigir agora):** (1) compatibilidade retroativa de JSON em mudanças aditivas do registro; (2) KD-22; (3) validação manual do cenário ativo; (4) E2E reais do DebugTools no navegador em ambiente de teste autorizado, sem enfraquecer a segurança de produção; (5) auditoria e eliminação de redundâncias na interface; (6) investigação do aumento 4 → 32 inconsistências: **encerrada como KD-22 no prompt 16**. **Prompt 15:**
  - **Causa provável identificada pelo proprietário: KD-22 na cidade oficial.** Os órfãos estão em `b_bfdryauc` (4), `b_vkb4jw21` (24, era `LOW_INCOME_APARTMENT`) e `b_04jfnxw4` (4), e os números fecham: população 32 − 24 − 4 + 4 = 8, cidadãos 36 + 4 = 40.
  - **Efeitos dos órfãos verificados (nada corrigido):**
    - ficam com as vagas de emprego;
    - não geram veículos e travam em `TO_WORK`;
    - zeram impostos de renda e de consumo;
    - aparecem como trabalhadores no Gabinete e no Inspetor.
  - Encerramento formal a critério do proprietário.
  - Vitest **556 + 6 falhas esperadas (562)**.
- **Merge do PR #17 (prompt 16):** `57c1085` na `newArena`, CI pós-merge verde. **Não é homologação.** **Pendência 6 (4 → 32) encerrada como KD-22** (Sprint 03; save oficial intocado). **Nova entrada separada: veículos infinitos** (ocorre também em cenário em branco, portanto não é KD-22).
- **Prompt 17 (PR aberto, sem merge) — correções reais:**
  - tráfego interno casa↔trabalho sem depender da borda; nada entre redes desconexas; imigração continua exigindo borda + energia + esgoto;
  - veículos infinitos: novo ciclo de vida (`lib/game/trafficController.ts`) — um veículo por cidadão + finalidade, confirmação pelo estado do servidor, espera crescente após recusa, cancelamento quando a necessidade some, limite de 20 carros;
  - ocupação, ida e volta no cenário: chegadas em **lote** pelo novo comando `traffic.completeTrips` (motor real, recusado com o cenário pausado, histórico acumulado; sem requisição por veículo). Extensão aditiva do registro (43 → 44); versão decidida no prompt 18 (02.1.2, opção C);
  - pausa: nada nasce, carros param, nada é enviado; avanço manual respeita as opções e não retoma; velocidade dos carros acompanha a simulação;
  - câmera: foco centraliza e enquadra a entidade (zoom adaptado à altura), descarta a inércia e preserva a navegação; recentralizar volta à pose inicial;
  - 33 testes novos (CID-T-01..17, CID-V-01..06, UI-C-01..09, ASC-16); roteiro manual §12. Nenhum teste rodou em navegador real (cena 3D).
  - Vitest **589 + 6 falhas esperadas (595)**.
- **Prompt 18 (mesmo PR #18, sem merge) — decisões do proprietário aplicadas:**
  - **contratos (opção C):** registro **02.1.2** + tabela explícita de compatibilidade (`lib/debug/compatibility.ts`); arquivos 02.1.0/02.1.1/02.1.2 aceitos e validados pela própria versão; desconhecidos recusados; arquivos reais dos builds antigos nos fixtures; política permanente no `PROMPT_MESTRE.md`;
  - **cidadãos sem rota:** sem caminho a viagem não começa (TO_WORK → HOME, TO_HOME → WORK), nova tentativa a cada virada e quando a infraestrutura muda; vale para a cidade oficial e cenários; órfãos do KD-22 deixam de ficar em TO_WORK (KD-22 segue aberto);
  - **replay:** limite de 500 operações registrado como pendência; corte explícito (contador, aviso, painéis B/C) e exportação infiel recusada (409);
  - 34 testes novos (DBG-26..29, DBG-I-47..51, CID-R-01..06, CID-V-07..08, UI-50/50b); evidência KD-22 atualizada; roteiro manual §13.
  - Vitest **623 + 6 falhas esperadas (629)**.
- **Diretriz de responsividade (2026-12-15):** registrada em `PROMPT_MESTRE.md` e `sprints/SPRINT_05.md`. Viewports genéricas, nada direcionado a modelo de aparelho, motor × responsividade separados. Migração dos projetos/CI com preset do iPhone 12 Pro: Sprint 05.
- **Merge do PR #18 (prompt 19):** `f02f6c1` na `newArena` (`gh pr merge 18 --merge`), sobre o head `eb6b81a` (CI do PR 9/9 verde). **Não é homologação.** CI pós-merge (run 49586942365): Typecheck, Lint, Unit + integração + regressões pendentes, Build de produção, E2E Chromium (desktop + mobile emulado), Firebase Emulator e Auth Emulator **aprovados**; **E2E WebKit / iPhone 12 Pro travado no passo `playwright install --with-deps webkit`** (antes de qualquer teste; mesmo sintoma do run 49577103124, que passou ao ser reexecutado) — **pendência de infraestrutura da CI**, sem alteração de código. O agregador "CI aprovada" depende desse job.
- **Correção definitiva das redundâncias do DebugTools (prompt 20; pendência 5 do prompt 15).** Auditoria completa de categorias, módulos, comandos, parâmetros, eventos, formulários, seletores, botões e indicadores:
  - 17 redundâncias encontradas e eliminadas (R-01..R-17);
  - matriz do local único de cada funcionalidade em `DEBUGTOOLS_MODULOS.md` §0;
  - regra permanente no `PROMPT_MESTRE.md`;
  - visual, motor, contratos, persistência, segurança e versão do registro (02.1.2) inalterados;
  - 15 testes novos (DBG-30..37, UI-52..58);
  - UI-51 e ASC-03/04/07 adaptados (mesmas verificações, sem digitar id e sem select de presets);
  - capturas de todas as categorias em `docs/screenshots/debugtools/redundancias/` (componente real com `/api/debug` simulado; `/game` exige login Firebase, indisponível no sandbox).
  - Vitest **640 + 6 falhas esperadas (646)**; `test:ci` APROVADO (build offline). PR para `newArena` aberto, **sem merge** (aguarda autorização).
- **Merge do PR #19 (prompt 20):** `05fa203` na `newArena` (`gh pr merge 19 --merge`), CI pós-merge (run 49604958568) **9/9 aprovada**. **Não é homologação.** A interface reorganizada do DebugTools aguarda a validação do proprietário.
- **Prompt 21: correção definitiva do KD-22 e reconciliação do save oficial** (KD-22 **antecipado da Sprint 03 para a 02.1**, tarefa isolada; PR aberto, **sem merge**):
  - **Correção preventiva (motor real):** o `DEMOLISH` de residência remove os moradores pela **mesma regra do VACATE** (`lib/game/residents.ts` › `removeResidentsOf`, regra única também usada pelo VACATE). A remoção acontece na mesma escrita atômica da demolição, as vagas são redistribuídas e viagens e veículos do cidadão removido são cancelados pela reconciliação do tráfego. Custos, reembolso de 25% e permissões não mudaram. Vale para a cidade oficial e para os cenários (mesmo `applyActionToCityDoc`).
  - **Reconciliação do save oficial (operação administrativa):**
    - lógica em `lib/admin/orphanReconciliation.ts`, script do proprietário em `scripts/reconcile-orphans.mjs` e procedimento em `docs/RECONCILIACAO_KD22.md`;
    - remove **só** os 36 cidadãos autorizados (`scripts/data/kd22-authorized-orphans.json`) que ainda estiverem órfãos;
    - dry-run por padrão, backup integral local e no banco, transação com sha256 do diagnóstico, idempotente, com auditoria e restauração.
    - **O agente não tem acesso ao Firestore de produção: nada foi executado no save oficial.** A execução fica com o proprietário, depois de conferir o dry-run.
  - **Testes:**
    - 21 novos: CID-I-30..40 (`integration/kd22-demolish`) e PER-R-01..10 (`integration/orphan-reconciliation`);
    - KD-22 promovido: o `it.fails` virou CID-I-30 e as 3 evidências foram apagadas;
    - ASC-12 usa um save legado com órfãos semeados;
    - DBG-I-44 e DBG-I-46 foram para `integration/debugtools-integrity-guard`, onde o comando que piora a integridade é simulado, porque o gatilho deles era o próprio KD-22.
  - Vitest **658 + 5 falhas esperadas (663)**: KD-03, KD-04, KD-06, KD-12 e KD-19 intactos.
  - Regra permanente "Integridade referencial em operações sobre entidades" no `PROMPT_MESTRE.md`.
- **Validação manual:** **não executada** (roteiro conjunto 02 + 02.1 em `docs/ROTEIRO_VALIDACAO_MANUAL.md` §10 e §11). Requer que o proprietário configure `DEBUGTOOLS_ENABLED`/`DEBUGTOOLS_ALLOWED_UIDS` no ambiente em que validar.
- **Status:** **AGUARDANDO VALIDAÇÃO**.

## Sprint 02 — registro

- **Data:** 2026-12-14. **Base:** `newArena` @ `8df2290` (igual a `fc894c0` em conteúdo; os commits `f2f01e8`/`8df2290` do proprietário não alteram a árvore).
- **Autorização:** homologação das Sprints 00, 00.1 e 01 e início da Sprint 02 pelo proprietário (2026-12-14). A Sprint 00.3 **não** foi iniciada.
- **Causa principal:** `LiveDayNightController` chamava `clock.getDelta()` dentro do `useFrame`. O R3F já consome o delta antes dos callbacks, então o fator de suavização ficava ≈ 0 e o céu congelava no valor do carregamento. Por isso o escurecimento ficava incompleto às 19h e só o F5 corrigia.
- **Outras causas:**
  - fundo e neblina dependiam do estágio do servidor e eram recriados a cada troca;
  - janelas e luzes das casas dependiam da ida e volta do `SYNC_TIME_STAGE`;
  - uma falha de rede nesse pedido nunca era repetida;
  - KD-01: `floor` sobre divisão em ponto flutuante.
- **Solução:**
  - `lib/game/dayNight.ts` é a fonte única, com a curva e a paleta da baseline;
  - controlador determinístico, sem `getDelta`;
  - prédios no mesmo relógio, via `hooks/useDayNightVisual.ts` (1 Hz, re-render só nos degraus);
  - repetição do `SYNC_TIME_STAGE` com espera exponencial;
  - KD-01 corrigido com aritmética inteira em `createGameClock`.
  - Detalhes em `docs/sprints/SPRINT_02.md`.
- **Testes:**
  - lint e typecheck sem erros;
  - Vitest **450 aprovados + 5 falhas esperadas (455)**;
  - `test:coverage` aprovado (`clock.ts` e `dayNight.ts` com 100%);
  - `CI_GATE_BUILD=offline pnpm test:ci` **APROVADO**;
  - matriz com 455 casos;
  - E2E, emuladores e WebKit rodam na CI; no sandbox ficaram **não executados** (sem browsers Playwright nem Java).
- **Falhas esperadas preservadas:** KD-03, KD-12, KD-19 → 03 · KD-06 → 00.4 · KD-04 → 13. O KD-01 foi corrigido na própria sprint de destino (02), como exige o critério de encerramento do roadmap.
- **Supabase:** nenhuma mudança de persistência, contrato de dados ou variável. O `SYNC_TIME_STAGE` continua sendo uma ação automática; pela D-15, ela não caracteriza atividade do jogador (critérios na 00.4).
- **Status:** **AGUARDANDO VALIDAÇÃO** (roteiro em `docs/ROTEIRO_VALIDACAO_MANUAL.md` §8).

## Homologação das Sprints 00, 00.1 e 01 (2026-12-14)

- **Decisão do proprietário:** as três sprints estão **APROVADAS**, considerando os resultados automatizados (CI verde em todos os merges) e a validação manual feita por ele.
- **Funcionalidades validadas manualmente** (relato do proprietário; ambiente não informado):
  - carregamento de cidade existente;
  - construção de residência;
  - demolição de residência;
  - receitas e despesas municipais;
  - alteração de impostos;
  - persistência após recarregamento.
- **Ressalvas** (registradas sem declarar execução):
  - a **criação de nova cidade não foi executada** manualmente (já existia uma cidade cadastrada): roteiro §3.2 e §4.1;
  - os demais passos do roteiro consolidado **não** foram declarados como executados e ficam como **não executados**. Entre eles: guarda de produção, concorrência em duas abas, renomeação, inspector, payload inválido, mobile, regressão noturna da 00.2, valores exatos do Gabinete, caixa negativo, retificação A/B/C e save antigo;
  - a correspondência item a item está em `docs/ROTEIRO_VALIDACAO_MANUAL.md` §7.

## Planejamento — expansão do roadmap (2026-12-14, ✅ planejamento aprovado)

- **Base:** `newArena` @ `f63c7eb`. Trabalho só de documentação: nenhuma funcionalidade, migration, dependência ou mudança de versão.
- **Entregas:**
  - novos documentos de visão, game design, simulação individual, economia privada, crime e justiça, governança, arquitetura-alvo, escalabilidade, território, streaming, LOD e assets;
  - 29 novos prompts de sprint (00.3–00.5, 17.1–17.3, 19.1, 21–42);
  - complementos nas Sprints 06, 07, 12, 13, 15, 17, 18, 19 e 20.
- **Status:** planejamento **aprovado** pelo proprietário (decisões D-01..D-09 em `docs/ROADMAP.md`). A aprovação não homologa sprints implementadas: 00, 00.1 e 01 seguem AGUARDANDO VALIDAÇÃO. A Sprint 02 não foi iniciada.
- **Entrega:** PR #8 de documentação para a `newArena`. Aprovação final e merge autorizados pelo proprietário, com as decisões D-10..D-12.
- **Validação manual consolidada das Sprints 00, 00.1 e 01:** `docs/ROTEIRO_VALIDACAO_MANUAL.md`.
- **Decisões D-13..D-16 (2026-12-14, documentação e referências descritivas):** D-15 trata dos critérios de atividade e da reformulação do teste do KD-06; D-16 aprova `PERSISTENCE_BACKEND` (`firebase` | `postgresql`) para a 00.3. O mapeamento da matriz, o rótulo do teste e o comentário do código do KD-06 foram atualizados para "00.4", sem mudar asserções nem comportamento.
- **Decisões D-13 e D-14 (2026-12-14, só documentação):** KD-06 antecipado da 07 para a 00.4; regras de ambiente e transição do Supabase para a 00.3. Nenhuma correção, teste, migration ou deploy foi feito. As Sprints 00, 00.1 e 01 continuam aguardando validação, e a 02 não foi iniciada.

### Progresso por versão (contagem de sprints ≠ esforço)

| Versão | Sprints | Aprovadas | Aguardando validação | Pendentes | Observação |
|---|---|---|---|---|---|
| baseline / técnica | 00, 00.1, 00.2 | 3 (00, 00.1 com ressalvas; 00.2) | 0 | 0 | — |
| 0.7.0 | 01–16 + 00.3–00.5 + 02.1 (20) | 1 (01, com ressalvas) | 2 (02, 02.1) | 17 | 00.3/00.4 são GG; o peso real da 0.7.0 está nelas e na 07/12 |
| 0.8.0 | 17–20 + 17.1–17.3, 19.1 (8) | 0 | 0 | 8 | — |
| 0.9.0 | 21–27 (7) | 0 | 0 | 7 | — |
| 0.10.0 | 28–33 (6) | 0 | 0 | 6 | — |
| 0.11.0 | 34–39 (6) | 0 | 0 | 6 | — |
| 1.0.0 | 40–42 (3) | 0 | 0 | 3 | — |

## Sprint 01 — registro

- **Data**: 2026-12-14. **Base**: `newArena` @ `1bf11db`.
- **Escopo executado**: orçamento discriminado por dia de jogo sobre bases efetivas (renda de trabalhadores, consumo efetivo, imposto regional substitutivo), custos de serviço administrativos + operação só com prédio, manutenção de equipamentos em operação, importação/exportação de energia e água, caixa em centavos sem piso (negativo bloqueia construções), ticks centralizados no servidor, Gabinete com a mesma fonte de cálculo (rascunho = estimativa), KD-02, KD-13 e KD-14.
- **Resultado principal**: cidade inicial com política padrão passou de −$392 **por tick de 30 s** (−$18.816 por dia de jogo) para ≈ $0/dia (média +$0,41; −$7,54..+$12,90 conforme a família). Tabela completa em `docs/sprints/SPRINT_01.md` §3.
- **Testes**: lint e typecheck sem erros; Vitest 422 aprovados + 6 falhas esperadas (KD-01, 03, 04, 06, 12, 19). Emuladores e E2E rodam na CI.
- **Decisões pendentes**: `docs/sprints/SPRINT_01.md` §8.
- **Retificação da tributação (2026-12-14)**: alíquotas de 0% a 100% da base de cada imposto, sem teto de 30% ou 50%, com limites numa fonte única (`TAX_RATE_LIMITS` em `lib/game/balance.ts`) usada por servidor, validação e Gabinete. As consequências de impostos altos e as expansões futuras estão só documentadas (`docs/ROADMAP.md`, `docs/ARQUITETURA.md` §7). Relatório em `docs/sprints/SPRINT_01.md` §9.

## Sprint 00.2 — registro

- **Data**: 2026-12-04/05.
- **Escopo executado**: P6 (`deriveState` calcula a conectividade das redes uma vez), P5 (cache da malha viária e das rotas com invalidação por assinatura), P4 (props primitivas e `memo` em `BuildingMesh`/`Road`/`Bridge`), P1 (pool fixo de 8 luzes noturnas + janelas acesas em todas as casas ocupadas + pré-compilação), painel F3 (histórico de 60 s, congelamentos persistentes, correlação com long tasks, shaders e estado da cidade).
- **Resultado principal** (SwiftShader null-draw, M): relinks de shader ao anoitecer 51 → 0, à noite 87 → 0, ao amanhecer 54 → 0; pausas >250 ms ao anoitecer 31 → 1; `deriveState` L 832 → 1,4 ms; ação do servidor L 942 → 17 ms. Tabelas completas em `docs/sprints/SPRINT_00.2.md` §3.
- **Não implementado (sem autorização)**: P2, P3, P7; atualização do `next` (proposta em §6.3).
- **Riscos registrados**: documento da cidade ≈ 770 KB no cenário L, perto do limite de 1 MiB do Firestore (§4).

## Sprint 00 — registro

- **Data**: 2026-12-04.
- **Escopo executado**: inventário do repositório, 9 documentos técnicos + `README.md`, infraestrutura Vitest/RTL/Playwright/Emulator, 205 testes + 18 regressões pendentes, 12 E2E executados no Chromium, CI proposta (`.github/workflows/ci.yml`, não publicada), cobertura baseline.
- **Sem alterações** em código de produção, gameplay, versão ou dados.
- **Decisões pendentes do responsável**:
  1. KD-15: corrigir os 22 erros de typecheck (e depois remover `ignoreBuildErrors`) na Sprint 01 ou aceitar o gate vermelho temporariamente?
  2. KD-16: adotar ESLint (P-01) e com qual conjunto de regras?
  3. Sprint de destino para os KD transversais (KD-05, 07, 08, 09, 10, 12, 13, 18).
  4. Ponte do Auth Emulator no cliente (P-03), para habilitar o E2E completo.
  5. Publicação de `firestore.rules` (P-04).
  6. Autorização para commit/push do branch e para publicar o workflow de CI.
- **Não executado neste ambiente**: emulador (sem Java), WebKit, E2E completo, build com Google Fonts real, cena 3D (validação manual).

## Sprint 00.1 — registro

- **Data**: 2026-12-04. **HEAD inicial e final**: `986e8cbd448412105d475e947b73c0e4a5a5c802` (nenhum commit; árvore com as alterações das Sprints 00 e 00.1). Hash do planejamento `6e7936e3…` continua ausente (O-19); referência = HEAD real.
- **Escopo executado**: KD-15 (22 → 0 erros), KD-16 (ESLint 9, 0 problemas), KD-05/KD-17 (transações), KD-07..11 e KD-18 (validação), KD-20 (perfil com merge), KD-21 (novo, hook condicional), P-03 (Auth Emulator com guarda fail-closed, **executado**), P-04 (auditoria estática executada; casos de emulador escritos), CI revisada, documentação.
- **Testes**: 9 `it.fails` promovidos para testes normais (KD-05, 07, 08, 09, 10, 11, 17, 18, 20); 9 continuam como expected-fail (KD-01, 02, 03, 04, 06, 12, 13, 14, 19). Números finais em `docs/BASELINE_0.6.0.2.md` §9.
- **Sem alteração** de versão (`package.json` 0.1.0 / baseline 0.6.0.2), dados de produção, regras publicadas ou workflow publicado. Sem nova funcionalidade de gameplay.
- **Decisões pendentes do responsável**:
  1. Validar a sprint (roteiro manual em `docs/BASELINE_0.6.0.2.md` §9.6).
  2. P-02: remover `ignoreBuildErrors` (build com tipos medido: exit 0).
  3. P-04: publicar `firestore.rules` depois de rodar o job `emulator` com Java.
  4. Sprint de destino para KD-12 e KD-13 (triagem).
  5. Autorização para commit/push e para publicar o workflow.
- **Não executado neste ambiente**: Firestore Emulator (sem Java; downloads bloqueados), E2E-10, WebKit, Safari real, build com Google Fonts real, cena 3D.

## Sprint 00.1 — validação final

- **Data**: 2026-12-04.
- **Resultado da sprint**: aprovação técnica parcial pelo proprietário. A validação
  final foi executada sem commit; HEAD continua `986e8cb`.

**Executado** (sandbox Linux; detalhes em `docs/sprints/SPRINT_00.1.md` §7.1):

| Comando | Resultado |
|---|---|
| `pnpm typecheck` | 0 |
| `pnpm lint` | 0 |
| `pnpm test` | 324 aprovados + 9 expected fail = **333** |
| `pnpm test:coverage` | 315/315; linhas 39,79%, branches 37,48% |
| `pnpm build:offline` | 0, com checagem de tipos |
| gate offline | APROVADO |
| `pnpm test:matrix` | 333 |
| canário | OK |
| `pnpm test:emulator:auth` | 4/4 |

**Decisões e entregas:**

- **P-02 aplicada.** `ignoreBuildErrors` removido, sem alternativa que ignore tipos.
- **P-04 encerrada como desnecessária.** `firestore.rules` é idêntico às regras de
  produção (deny-all). O novo RUL-07 protege contra divergência. O controle de acesso
  é do backend.
- **KD-12 e KD-13** analisados individualmente e **não corrigidos** (sem
  autorização). Severidade média nos dois; sprint de destino proposta: **01** (o KD-13
  junto com o KD-14).
- **Concorrência:** 15 IDs em 16 casos; 13/16 falham contra o HEAD (corrige o registro
  "11/14").
- **Novos testes:**
  - EMU-13..16, concorrência com transações reais (escritos, pendentes de Java);
  - RUL-07.
- **CI:**
  - Temurin 21;
  - pnpm 9.15.9;
  - job agregador `ci-ok`;
  - sem `continue-on-error`;
  - não publicada.
- **Validação local:**
  - `docs/VALIDACAO_LOCAL.md` (Windows/PowerShell, só emulador e `demo-polycity`);
  - scripts de infraestrutura compatíveis com Windows (`shell` em win32);
  - RUL-* aceitam CRLF.

**Decisões pendentes do responsável:**

1. Executar `docs/VALIDACAO_LOCAL.md` no Windows e registrar os resultados:
   `test:emulator` (EMU-01..16), E2E-10, WebKit.
2. Validar a baseline (roteiro manual em `docs/BASELINE_0.6.0.2.md` §9.6, agora só
   com o emulador).
3. ~~Confirmar a sprint de destino de KD-12 e KD-13.~~ Definida na consolidação.
4. ~~Autorizar commit/push.~~ Autorizado na consolidação. A publicação do workflow
   continua pendente de autorização.

## Consolidação da baseline (Sprints 00 + 00.1)

- **Data**: 2026-12-04.
- **Aprovação técnica** dos itens executados:
  - remoção do `ignoreBuildErrors`;
  - TypeScript e ESLint sem erros;
  - 324 aprovados + 9 falhas esperadas;
  - gate local offline;
  - correções para Windows;
  - correção dos testes instáveis;
  - deny-all preservado;
  - P-04 encerrada.
- **Distribuição dos KD remanescentes:**
  - Sprint 01: KD-02, KD-13, KD-14;
  - Sprint 02: KD-01;
  - Sprint 03: KD-03, KD-12 e KD-19. O KD-12 cobre todas as construções (terreno,
    ocupação e conectividade), sem antecipar o relevo da 0.8;
  - Sprint 07: KD-06;
  - Sprint 13: KD-04.

  Registrada em ROADMAP, BASELINE §9.4/§10, MATRIZ, sprints 01/02/03/07/13 e nos
  rótulos dos testes pendentes. **Nenhuma correção foi implementada.**
- **Processo:** o `PROMPT_MESTRE.md` passou a exigir commit e push na branch de
  desenvolvimento ao fim de cada sprint, depois da aprovação dos testes
  automatizados. O avanço continua condicionado à aprovação do proprietário.
- **Commit e push** autorizados na branch `arena/f632fb0c-polycity`, com a mensagem
  `v0.6.0.3: establish documentation, automated tests and technical baseline`. A
  versão continua 0.6.0.2.
- **Pendente:** validação local do proprietário (`docs/VALIDACAO_LOCAL.md`). Os
  resultados não executados ficam pendentes até serem apresentados.
- **Sprint 01:** não iniciada.

## Ajuste do fluxo de desenvolvimento (branch `newArena`)

- **Data**: 2026-12-04.
- **Decisão do proprietário:** toda implementação se destina à branch oficial
  **`newArena`** (nome exato no Git). Regra permanente no `PROMPT_MESTRE.md`, seção
  "Fluxo de branches":
  - sem criar ou excluir branches;
  - sem merge na `main`;
  - sem deploy;
  - conflitos são apresentados antes de prosseguir.
- **Responsabilidades:** os testes automatizados são do agente; a validação manual
  de funcionamento e mecânicas é do proprietário. Verificações indisponíveis ficam
  documentadas como não executadas.
- **Diferença antes da transferência:** `newArena` = `main` = `986e8cb` (base da
  sessão). A branch de transporte `arena/f632fb0c-polycity` tinha 1 commit à
  frente (`7749829`) e 0 atrás, portanto **sem conflitos**.
- **Transferência:** PR `arena/f632fb0c-polycity → newArena` com merge commit
  (histórico preservado). Nenhuma branch criada ou excluída.
- **CI real no GitHub Actions** (disparado pelo push de `7749829`): todos os jobs
  foram aprovados, inclusive os que o sandbox não consegue rodar.

| Job (run `47436870777`, commit `7749829`) | Comando | Conclusão |
|---|---|---|
| Typecheck | `pnpm typecheck` | aprovado |
| Lint | `pnpm lint` | aprovado |
| Unit + integração + regressões pendentes | `pnpm test:coverage`, `test:regression`, `test:runner-canary` | aprovado |
| Build de produção | `pnpm build` (com rede, Google Fonts) | aprovado |
| Auth Emulator | `pnpm test:emulator:auth` | aprovado |
| Firebase Emulator (Java 21) | `pnpm test:emulator` (EMU-01..16) | aprovado |
| E2E smoke Chromium | `pnpm test:e2e` | aprovado |
| E2E smoke WebKit | `pnpm test:e2e:webkit` | aprovado |
| Agregador `ci-ok` | todos os anteriores | aprovado |

  Os logs dos jobs não puderam ser baixados do sandbox (domínio de armazenamento
  bloqueado). Por isso estão registradas só as **conclusões**, sem contagem de
  testes. O E2E-10 **não** roda no CI (exige `E2E_FIREBASE_EMULATOR=1`) e continua
  pendente, assim como Safari real, o jogo manual e a validação visual 3D.
- **Falha intermitente encontrada pelo CI e corrigida:** no run do PR
  (`47439282391`), EMU-14 (duas construções paralelas no mesmo tile) estourou o
  limite padrão de 5 s do Vitest. Nos runs `47436870777` e `47439260092`, com o
  mesmo código, passou. Causa: espera de lock e repetição da transação perdedora
  no Firestore Emulator. Correção: `testTimeout`/`hookTimeout` de 30 s **só** no
  projeto `emulator` do Vitest. Nenhuma asserção alterada. O merge em `newArena`
  só foi feito depois de o CI ficar verde de novo.
- **Sprint 01:** não iniciada; aguarda aprovação do proprietário.

## Investigação de desempenho da baseline (antes da Sprint 01)

- **Pedido:** o FPS cai momentaneamente a zero durante a validação manual da `newArena`.
- **Resultado:** diagnóstico concluído, sem correção implementada. Ver `docs/DIAGNOSTICO_DESEMPENHO.md`.
  - **Não é regressão:** a baseline `986e8cb` e a `newArena` `4724982` medem igual.
  - **Causa do congelamento:** `<pointLight>` por residência ocupada à noite. A troca do número de luzes recompila os shaders e reavalia o programa de todos os materiais. Medido: 35–38 s com zero quadros em 100 s após as 18:00 (cidade M, GPU por software).
  - **Fatores agravantes:**
    - draw calls por malha sem instancing;
    - `ContactShadows` renderizando a cena a cada quadro;
    - estado completo a cada ação, com `memo` anulado e rotas recalculadas;
    - `deriveState` O(B × rede) no servidor.
- **Correções propostas** (P1–P7) aguardam autorização do proprietário.
- **Auditoria de dependências:**
  - `next` 16.3.0 tem avisos críticos; atualização na mesma major (≥ 16.4.5) recomendada, sujeita a autorização.
  - Demais avisos majoritariamente fora do runtime.
  - Node mínimo: 22.22.2 ou 24.15.0.
- **Sprint 06:** defeito das rampas de ponte registrado, sem correção.
- **Ferramentas:** `tests/perf/`, fora do `pnpm test` e do CI.

