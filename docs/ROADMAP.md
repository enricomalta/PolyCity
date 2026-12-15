# Roadmap PolyCity — 0.6.0.2 → 0.7.0 → 0.8.0 → 0.9.0 → 0.10.0 → 0.11.0 → 1.0.0

> Atualizado em 2026-12-14 (expansão para simulador de sociedade + território, streaming, LOD e assets). Os requisitos originais da 0.7.0 e da 0.8.0 foram **preservados integralmente**. A numeração original não mudou. Sprints inseridas usam sufixo (00.3–00.5, 17.1–17.3, 19.1) ou números novos (21–42).
> Legenda de status: PENDENTE · EM EXECUÇÃO · AGUARDANDO VALIDAÇÃO · APROVADA. Complexidade estimada: P (pequena) · M (média) · G (grande) · GG (muito grande). A estimativa é relativa e **não** é percentual de esforço.
> **Planejamento aprovado pelo proprietário em 2026-12-14** (decisões D-01..D-09, complementadas por D-10..D-12 na aprovação final e por D-13..D-16 na decisão sobre o KD-06 e os ambientes). A aprovação não homologa sprints implementadas.
> Visão e princípios: `docs/VISAO_PRODUTO.md`. Arquitetura-alvo: `docs/ARQUITETURA_ALVO.md`. Escalabilidade: `docs/PLANO_ESCALABILIDADE.md`.

## Decisões do proprietário — aprovação do planejamento (2026-12-14)

O proprietário aprovou o planejamento consolidado das **52 sprints** (aprovação final da documentação e autorização do merge do PR #8 na mesma data):
- 00, 00.1, 00.2;
- 01–20;
- 00.3–00.5, 17.1–17.3 e 19.1;
- 21–42.

**Esta aprovação vale para o planejamento e não homologa sprints implementadas.** As Sprints 00, 00.1 e 01 continuam AGUARDANDO VALIDAÇÃO.

> **Atualização (2026-12-14, homologação):** as Sprints 00, 00.1 e 01 foram **aprovadas** pelo proprietário, com ressalvas de validação manual parcial (`docs/ROTEIRO_VALIDACAO_MANUAL.md` §7). A Sprint 02 foi implementada e está **AGUARDANDO VALIDAÇÃO**. A Sprint 00.3 só começa com autorização.

| # | Decisão | Onde se aplica |
|---|---|---|
| D-01 | **Opção A** de execução: homologar 01 → 02 → 00.3 → 00.4 → 00.5 → 03 … | Ordem abaixo; `docs/PLANO_ESCALABILIDADE.md` §7 |
| D-02 | **Ordem da 0.9.0:** 21 → 22 → 25 → 23 → 24 → 26 → 27, sem renumerar | Sprints 23 e 25 |
| D-03 | **Reconciliação financeira offline limitada a 24 horas reais por período de ausência**, para receitas e despesas. **Sem** piso negativo e **sem** apagar dívidas | `docs/sprints/SPRINT_01.md` §10; implementação na Sprint 00.4 |
| D-04 | Tributação mantida em 0–100%, com consequências socioeconômicas progressivas nas sprints futuras | R-02; Sprints 03, 11, 13, 25 e 38 |
| D-05 | Pontes integradas à malha viária, inclusive para ônibus, **sem** pontos de parada sobre elas | Sprints 06, 07, 12, 18 e 19 |
| D-06 | Classificação do `BUS_BRIDGE` investigada na Sprint 12 | Sprint 12 |
| D-07 | Coeficientes econômicos da Sprint 01 **aprovados provisoriamente**, como parâmetros de balanceamento ajustáveis | `lib/game/balance.ts`; Sprint 16 |
| D-08 | Planejamento de chunks, streaming, LOD e substituição progressiva dos assets pelo pipeline Tripo AI → Blender mantido | Sprints 17–17.3, 19.1 e 20 |
| D-09 | Projeto Supabase **polycity-dev** criado pelo proprietário (RLS automático), com as cinco variáveis cadastradas na Vercel e em `.env.example` (commit `a848d65`). As variáveis do Firebase continuam disponíveis para a migração. Nenhuma migration foi executada | Sprint 00.3 |
| D-10 | **Desgaste offline:** na Sprint 00.4, o mesmo limite de **24 horas reais por período contínuo de ausência** passa a valer para o desgaste das vias e a deterioração da infraestrutura. O desgaste já acumulado é preservado. Relógio global e ciclo dia/noite não são afetados. Recarregamentos, reconexões e várias abas não podem gerar processamento duplicado. **Somente documentado** | `docs/sprints/SPRINT_00.4.md`; `docs/sprints/SPRINT_01.md` §10; relação com o KD-06, antecipado para a 00.4 (D-13) |
| D-11 | **Ambiente hospedado:** as cinco variáveis do Supabase estão no ambiente **Production** da Vercel, que hoje é o **único** ambiente hospedado e é usado para desenvolvimento e testes. A separação definitiva entre homologação e produção virá depois. As variáveis do Firebase continuam disponíveis durante a migração. Valores de credenciais nunca são pedidos nem registrados | `docs/sprints/SPRINT_00.3.md` §4; `docs/API_E_SEGURANCA.md` §6 |
| D-12 | **Correção documental:** `.env.example` passou de `NODE_ENV=prodution` para `NODE_ENV=production`. Os campos de credenciais continuam vazios | `.env.example`; O-11 |
| D-13 | **KD-06 antecipado da Sprint 07 para a Sprint 00.4.** A correção integra o motor de simulação e a reconciliação temporal, com: desgaste proporcional ao tempo efetivamente processado; checkpoints temporais autoritativos; idempotência e ausência de processamento duplicado; consistência entre abas e após recarregamento; limite de 24 h reais por período contínuo de ausência; preservação do desgaste acumulado; independência entre renderização e simulação. **Não implementado nesta tarefa.** O `it.fails` do KD-06 permanece intacto até a correção efetiva | `docs/sprints/SPRINT_00.4.md` §2 e §11; `docs/sprints/SPRINT_07.md`; R-09 |
| D-14 | **Supabase e ambientes na Sprint 00.3:** as variáveis continuam na Vercel Production. As regras são:<br>• desenvolvimento e testes em ambiente **local e isolado**;<br>• **nenhum teste destrutivo** no banco hospedado;<br>• Firebase preservado durante a transição;<br>• **sem escritas simultâneas indiscriminadas** nos dois bancos;<br>• **fonte autoritativa definida em cada etapa**;<br>• **sem fallback silencioso** para o Firebase após a migração definitiva;<br>• credenciais nunca em logs, documentação ou commits.<br>A separação entre homologação e produção acontece depois, antes do lançamento oficial | `docs/sprints/SPRINT_00.3.md` §4 (etapas E0–E4); `docs/API_E_SEGURANCA.md` §10 |
| D-15 | **Critérios de atividade e reformulação do teste do KD-06** (aprovação de D-13/D-14). A reformulação na 00.4 verifica: ausência de processamento duplicado; equivalência entre frequências de requisição para a mesma sequência de atividade e ausência; limite de 24 h por período contínuo de ausência; preservação do desgaste acumulado; independência entre renderização e simulação; consistência entre abas. **Requisição automática, polling ou reconexão não caracteriza, sozinha, nova sessão ativa.** Critérios confiáveis de atividade definidos na 00.4. Atualizações descritivas autorizadas: mapeamento da matriz, rótulo do `describe` e comentário do código para "00.4", sem mudar asserções nem comportamento | `docs/sprints/SPRINT_00.4.md` §11; `docs/sprints/SPRINT_01.md` §10 |
| D-16 | **`PERSISTENCE_BACKEND` aprovado** como nome da variável de seleção de persistência, com os valores conceituais `firebase` e `postgresql`. Implementação e validação **exclusivamente na Sprint 00.3**. Uma única fonte autoritativa por ambiente. Nenhuma variável nova foi configurada na Vercel nesta etapa | `docs/sprints/SPRINT_00.3.md` §4.1 (T-5) |

## Decisão do proprietário — Sprint 02.1 (prompt 9, 2026-12-14)

O proprietário aprovou tecnicamente a Sprint 02 e **autorizou a Sprint 02.1 — DebugTools** entre a 02 e a 00.3. A ordem passa a ser **02 → 02.1 → 00.3 → 00.4 → 00.5 → 03 …** e o roadmap passa de 52 para **53 sprints**. Nenhuma sprint existente foi removida ou renumerada. Decisões registradas:
- correção do KD-01 e janelas graduais mantidas;
- sincronização do relógio do navegador com um horário autoritativo do servidor passa a ser **requisito da Sprint 00.4**;
- as 5 falhas esperadas (`it.fails`) continuam preservadas;
- a validação manual da 02 é feita **em conjunto** com a 02.1, usando os controles de tempo do DebugTools (`docs/ROTEIRO_VALIDACAO_MANUAL.md` §10);
- regra permanente: toda sprint futura atualiza os registros do DebugTools (`docs/PROMPT_MESTRE.md`, seção "Integração com DebugTools").

## Sequência real de execução (histórico, sem reescrita)

| Ordem | Etapa | Data | PR / merge em `newArena` | Status |
|---|---|---|---|---|
| 1 | Sprints 00 + 00.1 (baseline técnica, consolidação) | 2026-12-04 | PR #1 → `4724982` | **APROVADA** (2026-12-14, com ressalvas) |
| 2 | Diagnóstico de desempenho + auditoria de dependências | 2026-12-05 | PR #2 → `1f78189` | registrado |
| 3 | Sprint 00.2 (P1, P4, P5, P6, painel F3) e ajustes | 2026-12-05 | PR #3 → `034e993`, PR #4 → `a1b3557`, PR #5 → `1bf11db` | APROVADA (2026-12-14) |
| 4 | Sprint 01 (economia e arrecadação; KD-02/13/14) | 2026-12-14 | PR #6 → `b85cc08` | **APROVADA** (2026-12-14, com ressalvas) |
| 5 | Sprint 01, retificação tributária (0–100%) | 2026-12-14 | PR #7 → `f63c7eb` | **APROVADA** (junto com a 01) |
| 6 | Planejamento: expansão do roadmap (este documento) | 2026-12-14 | PR de documentação para a `newArena` | **APROVADO** (planejamento; D-01..D-09) |
| 7 | Decisões D-13..D-16 (KD-06 → 00.4; transição do Supabase) | 2026-12-14 | PR #9 → `fc894c0` | registrado (documentação) |
| 8 | Sprint 02 (dia/noite, céu, iluminação e sincronização; KD-01) | 2026-12-14 | PR #10 → `8e65c19` | **AGUARDANDO VALIDAÇÃO** (aprovada tecnicamente; validação manual conjunta com a 02.1) |
| 9 | Sprint 02.1 (DebugTools: God Mode, Simulation Control Center, Runtime Editor) | 2026-12-14 | PR #11 (merge na `newArena`; hash no `git log`) | **AGUARDANDO VALIDAÇÃO** |

As Sprints 00.3–00.5 foram registradas **depois** da execução da Sprint 01. Elas não precedem a 01 historicamente, apesar da numeração "00.x", que indica caráter técnico.

**Ordem aprovada a partir daqui** (D-01 e D-02; justificativa em `docs/PLANO_ESCALABILIDADE.md` §7): homologar 01 → **02** → **02.1** → 00.3 → 00.4 → 00.5 → 03 → … → 16 → 17 → 17.1 → 17.2 → 17.3 → 18 → 19 → 19.1 → 20 → 21 → 22 → **25 → 23** → 24 → 26 → 27 → 28 … 42. A alternativa B (00.3–00.5 antes da 02) foi descartada.

## Tabela completa

| Sprint | Versão | Objetivo | Dependências | Status | Critérios de encerramento | Compl. |
|---|---|---|---|---|---|---|
| 00 | baseline | Documentação, testes automatizados, CI e baseline | Baseline 0.6.0.2 | **APROVADA** (com ressalvas) | Validação manual do proprietário | M |
| 00.1 | baseline | Saneamento técnico: typecheck, lint, concorrência, validação, perfil, emulador, regras, E2E, CI | 00 | **APROVADA** (com ressalvas) | Emulador/E2E/WebKit na CI ✅; jogo manual pendente | G |
| 00.2 | baseline | Desempenho: P1, P4, P5, P6 e painel F3 | Diagnóstico de desempenho | **APROVADA** | — | G |
| 01 | 0.7.0 | Economia, arrecadação, base temporal e orçamento (+ retificação 0–100%) | 00, 00.1, 00.2 | **APROVADA** (com ressalvas) | Validação manual (§6 e §9 do relatório) e decisões do §8 | G |
| 02 | 0.7.0 | Dia/noite, céu, iluminação e sincronização (KD-01) | 01 | **AGUARDANDO VALIDAÇÃO** | KD-01 promovido; visual noturno preservado; validação manual conjunta com a 02.1 | M |
| 02.1 | 0.7.0 (ferramenta) | DebugTools: God Mode, Simulation Control Center e Runtime Editor (F4), com registros de módulos/parâmetros/comandos/eventos/entidades/cenários, cenários experimentais isolados, snapshots, JSON A/B/C e regressão | 02 | **AGUARDANDO VALIDAÇÃO** | Controles reais e verificáveis; categorias futuras bloqueadas; autorização no servidor; cidades reais intactas; seção "Integração com DebugTools" no PROMPT_MESTRE | GG |
| 00.3 | técnica | Migração para Supabase e PostgreSQL + contratos de coordenadas e territórios | 01 homologada e 02 (D-01); projeto `polycity-dev` criado (D-09); ⏳ autenticação | PENDENTE | Paridade total nos dois adaptadores; RLS deny-by-default; migração idempotente | GG |
| 00.4 | técnica | Motor de simulação, persistência inteligente, LOD de simulação, AR-01, limites offline (D-03/D-10) e **KD-06** (antecipado, D-13) | 00.3 | PENDENTE | Paridade com a Sprint 01; simulação sem aba aberta; GET sem escrita indevida; **KD-06 promovido** (regra reformulada para a D-10) | GG |
| 00.5 | técnica | Escalabilidade e observabilidade; reavaliar P2/P3/P7; orçamento gráfico e de assets | 00.4 | PENDENTE | Relatório de benchmarks e orçamentos aprovado | G |
| 03 | 0.7.0 | Imigração válida e emigração animada (KD-03, KD-12, KD-19) | 01–02; **00.3–00.5** | PENDENTE | KDs promovidos; ocupação decidida no servidor | G |
| 04 | 0.7.0 | Primeiro clique de demarcação de bairros | 03 | PENDENTE | Defeito reproduzido e corrigido | P |
| 05 | 0.7.0 | Mobile: câmera, gestos e HUD responsiva | 04 | PENDENTE | Testes em toque e orientações | M |
| 06 | 0.7.0 | Pontes contínuas e altura dos veículos (+ regras de pontes/transporte) | 05 | PENDENTE | Superfície compartilhada por todos os veículos | M |
| 07 | 0.7.0 | Fundação operacional dos serviços, verbas e manutenção (ponte só em roads; reparo de vias). KD-06 antecipado para a 00.4 (D-13) | 06; 00.4 | PENDENTE | Regressão do KD-06 preservada; ponte não gera cobertura de transit | GG |
| 08 | 0.7.0 | Resíduos, aterro, incineração e reciclagem | 07 | PENDENTE | Cenários de resíduos | G |
| 09 | 0.7.0 | Saúde, doenças, poluição e cemitérios | 08 | PENDENTE | Cenários de saúde | G |
| 10 | 0.7.0 | Educação, segurança, prevenção e comunidade | 09 | PENDENTE | Cenários de serviços | G |
| 11 | 0.7.0 | Indústria, comércio, importações e construção | 10 | PENDENTE | Cadeia econômica coerente | G |
| 12 | 0.7.0 | Transporte urbano e pontos sobre a estrada (sem paradas sobre pontes) | 11 | PENDENTE | Linhas, garagem, terminal; `BUS_BRIDGE` auditado | GG |
| 13 | 0.7.0 | Identidade, opinião e rede social (KD-04) | 12 | PENDENTE | KD-04 promovido; feed limitado e extensível | G |
| 14 | 0.7.0 | Bancos e empréstimos | 13 | PENDENTE | Contratos reconciliados; idempotência | G |
| 15 | 0.7.0 | Eleições semanais reais | 14 | PENDENTE | Relógio injetável; > 51% | G |
| 16 | 0.7.0 | Integração, balanceamento e release 0.7.0 | 00–15 (+ 00.3–00.5) aprovadas | PENDENTE | Aceite explícito; versão 0.7.0 | G |
| 17 | 0.8.0 | Relevo, ferramentas e contrato territorial (coordenadas globais, continuidade) | 0.7.0 aprovada | PENDENTE | Saves planos idênticos; bordas contínuas | GG |
| 17.1 | 0.8.0 | Compra e desbloqueio de chunks | 17; 00.3 | PENDENTE | Compra atômica, sem duplicidade; construção bloqueada fora do território | G |
| 17.2 | 0.8.0 | Chunk streaming | 17.1; 00.4; 00.5 | PENDENTE | Memória estável; simulação independente | GG |
| 17.3 | 0.8.0 | LOD e otimização gráfica | 17.2; 00.5 | PENDENTE | Ganho medido em GPU real; visual aprovado | G |
| 18 | 0.8.0 | Estradas, pontes e redes em elevação (+ entre chunks) | 17.3 | PENDENTE | Redes contínuas entre chunks | GG |
| 19 | 0.8.0 | Edificações, fundações, overlays e tráfego em relevo (+ entre territórios) | 18 | PENDENTE | Tráfego entre territórios | GG |
| 19.1 | 0.8.0 | Pipeline de assets (Tripo AI → Blender → GLB) e Asset Registry | 19; 17.3; 00.5 | PENDENTE | Pilotos aprovados; gameplay independente do visual | G |
| 20 | 0.8.0 | Integração e release 0.8.0 (território, streaming, LOD, assets) | 17–19.1 aprovadas | PENDENTE | Aceite explícito; versão 0.8.0 | G |
| 21 | 0.9.0 | Fundação do modo cidadão | 20; 00.4; 13 | PENDENTE | Alternar modos sem duplicar cidadão ou patrimônio | G |
| 22 | 0.9.0 | Interiores procedurais | 21; 19.1 | PENDENTE | Layout determinístico; carregamento sob demanda | GG |
| 23 | 0.9.0 | Sistema de mobília (executada depois da 25, D-02) | 22; **25** | PENDENTE | Conservação do dinheiro; idempotência | G |
| 24 | 0.9.0 | Necessidades e rotinas individuais | 23 | PENDENTE | Reconciliação determinística; sem escrita por segundo | GG |
| 25 | 0.9.0 | Economia pessoal e familiar (executada antes da 23, D-02) | 22; 11; 14 | PENDENTE | Paridade do tesouro; conservação | GG |
| 26 | 0.9.0 | Famílias e relações sociais | 24; 25 | PENDENTE | Integridade referencial | G |
| 27 | 0.9.0 | Integração e release 0.9.0 (+ avaliação do sandbox) | 21–26 | PENDENTE | Aceite explícito; versão 0.9.0 | G |
| 28 | 0.10.0 | Criminalidade individual | 27; 25; 10 | PENDENTE | Multifatorial; conservação | G |
| 29 | 0.10.0 | Polícia e ocorrências | 28 | PENDENTE | Autonomia offline | G |
| 30 | 0.10.0 | Investigações | 29 | PENDENTE | Encaminhar ≠ condenar | M |
| 31 | 0.10.0 | Sistema jurídico e prisional | 30 | PENDENTE | Devido processo | G |
| 32 | 0.10.0 | Corrupção e abuso de poder (+ intervenção em bens privados) | 31; 25; 23 | PENDENTE | Rastreabilidade; consequências obrigatórias | G |
| 33 | 0.10.0 | Integração e release 0.10.0 | 28–32 | PENDENTE | Aceite explícito; versão 0.10.0 | G |
| 34 | 0.11.0 | Instituições e legislação | 33 | PENDENTE | Permissões por lei | G |
| 35 | 0.11.0 | Partidos e oposição | 34; 15 | PENDENTE | Regras da 15 preservadas | G |
| 36 | 0.11.0 | Regimes políticos | 35 | PENDENTE | Transições válidas | GG |
| 37 | 0.11.0 | Instituições militares | 36 | PENDENTE | Eventos abstratos coerentes | M |
| 38 | 0.11.0 | Protestos e crises sociais | 37; 13; 25 | PENDENTE | Cenário de 100% de imposto coerente | G |
| 39 | 0.11.0 | Integração e release 0.11.0 | 34–38 | PENDENTE | Aceite explícito; versão 0.11.0 | G |
| 40 | 1.0.0 | Integração geral | 39 | PENDENTE | Causalidade bidirecional comprovada | G |
| 41 | 1.0.0 | Escalabilidade e balanceamento final | 40 | PENDENTE | Metas de desempenho e custo atingidas | GG |
| 42 | 1.0.0 | Release 1.0.0 | 41 | PENDENTE | Aceite explícito; versão 1.0.0 | G |

Prompts operacionais: `docs/sprints/SPRINT_<n>.md` (todos existem, de 00 a 42, incluindo 00.3–00.5, 17.1–17.3, 19.1 e 02.1 — 53 sprints).

### Texto original da organização (preservado)

A Sprint 00 é o gate obrigatório de preparação; não altera gameplay ou versão. A Sprint 00.1 (inserida após a aprovação parcial da 00) resolve os bloqueios técnicos do relatório da 00, também sem alterar gameplay ou versão; ver `docs/sprints/SPRINT_00.1.md`. A Sprint 00.2 (inserida após `docs/DIAGNOSTICO_DESEMPENHO.md`) aplica só as otimizações autorizadas P1, P4, P5 e P6 e corrige o painel F3, sem mudar gameplay, visual ou versão; P2 (instancing), P3 (sombras) e P7 (respostas parciais) ficam como propostas, ver `docs/sprints/SPRINT_00.2.md` §5. Os defeitos remanescentes foram distribuídos entre as sprints na consolidação da baseline (tabela abaixo e `docs/BASELINE_0.6.0.2.md` §9.4). Todas as demais sprints devem manter a suíte cumulativa e a documentação técnica estabelecidas nela.

## Análise de dependências (2026-12-14)

| Dependência exigida | Situação no plano | Observação / proposta |
|---|---|---|
| Economia municipal antes da individual | ✅ 01 (feito) e 11/14 antes de 25 | — |
| Persistência escalável antes da expansão populacional | ✅ 00.3 antes de 03 (recomendado) | A 03 aumenta a população; sem a 00.3 há risco de passar de 1 MiB |
| Motor de simulação antes do modo cidadão | ✅ 00.4 antes de 21 | O AR-01 deve estar resolvido antes da 21 |
| Identidade persistente antes de relacionamentos | ✅ 13 antes de 26 | — |
| Propriedade antes de compra e venda de bens | ⚠️ na numeração proposta, a 23 (mobília: compra e venda) vem **antes** da 25 (patrimônio e contas) | **Proposta:** executar 25 antes de 23 (ordem 21 → 22 → 25 → 23 → 24 → 26 → 27), sem renumerar. Alternativa: a 21 cria o razão mínimo |
| Patrimônio público e privado antes da corrupção | ✅ 25 antes de 32 | — |
| Criminalidade → investigação → julgamento | ✅ 28 → 30 → 31 | — |
| Instituições antes de mudança de regime | ✅ 34 antes de 36 | — |
| Opinião política antes de revoltas | ✅ 13 antes de 38 | — |
| Eleições antes de transições democráticas | ✅ 15 antes de 35/36 | — |
| Legislação antes de permissões complexas | ⚠️ a intervenção em bens privados (32) precisa de base legal, mas as leis só chegam na 34 | **Proposta:** a 32 usa uma base legal padrão "democrática" fixa, e a variação por lei e regime entra na 34/36 |
| Asset Registry antes de interiores e mobília | ✅ 19.1 antes de 22/23 | — |
| Coordenadas globais antes da compra de chunks | ✅ contrato na 00.3, implementação na 17, compra na 17.1 | — |
| Segurança municipal (10) antes da criminalidade individual (28) | ✅ | A 28 estende a 10 sem duplicar |

## Riscos do roadmap

| ID | Risco | Mitigação |
|---|---|---|
| R-01 | Limite de 1 MiB do documento Firestore antes da migração | 00.3 antes da 03; monitorar o tamanho (alerta > 800 KB) |
| R-02 | Alíquota de 100% sem freio até as sprints de consequência (só a felicidade reage) | D-04: consequências progressivas a partir de 30% (`TAX_DISCONTENT_REFERENCE`), começando pela emigração por renda disponível (03) e pela opinião (13), sem alterar os limites |
| R-03 | Dívida offline sem limite (≈ −$841 por dia real para infraestrutura sem moradores) | D-03: cobrança limitada a 24 h reais por ausência, a implementar na 00.4 (até lá, vale a regra atual sem limite). Empréstimos na 14 |
| R-09 | O limite de desgaste (D-10) exige uma âncora de desgaste idempotente, cuja falta é a causa do KD-06 (atribuído à Sprint 07). Implementar D-10 na 00.4 sem resolver a âncora não garante a ausência de processamento duplicado | 📋 **Mitigação planejada (D-13/D-15):** KD-06 antecipado para a 00.4, junto com a D-10, com critérios de atividade e reformulação do teste. **O risco continua aberto** até a correção ser implementada e aprovada pelo proprietário |
| R-10 | Um único ambiente hospedado (Vercel Production) serve de desenvolvimento e teste (D-11). Se as variáveis do Supabase estiverem cadastradas só em Production, os deploys de preview (PRs) não as recebem | D-14: seleção explícita do banco por configuração e por etapa, sem fallback silencioso. Até o cutover, o Firebase é a fonte autoritativa declarada. Desenvolvimento e testes em banco local isolado. Separar homologação e produção antes do lançamento oficial |
| R-04 | Escopo da 1.0.0 muito grande (22 sprints novas) | Gates por versão; módulos nascem só quando necessários |
| R-05 | Troca de provedor (Firebase → Supabase) | Adaptadores paralelos e paridade; fonte autoritativa única por etapa (D-14); cutover só com autorização |
| R-06 | Desempenho com território grande e assets de IA | Orçamento gráfico (00.5), LOD (17.3), benchmark obrigatório (19.1) |
| R-07 | Conteúdo sensível (crime, golpes) | Diretrizes de abstração (`docs/GAME_DESIGN_DOCUMENT.md` §7) |
| R-08 | Não havia planejamento técnico de Supabase no repositório | ✅ Mitigado: planejamento aprovado (2026-12-14) e projeto `polycity-dev` criado (D-09) |

## Diretrizes de tributação para sprints futuras (retificação da Sprint 01, 2026-12-14)

Decisão do proprietário: as alíquotas vão de **0% a 100%** da base de cada imposto (`TAX_RATE_LIMITS`, `lib/game/balance.ts`), sem teto de 30% ou 50%, preservando a liberdade do jogador mesmo em decisões extremas. O freio para impostos altos deve vir das **consequências** simuladas, não de um limite. 📋 Nada abaixo está implementado na Sprint 01; serve de requisito para as sprints de economia, população e governança (03 imigração/emigração, 11 indústria e comércio, 13 identidade e opinião, 14 bancos, 15 eleições e as sprints de governança abaixo).

1. Tributação acima de **30%** (`TAX_DISCONTENT_REFERENCE`, só documental) poderá gerar descontentamento **progressivo**.
2. Tributação excessiva poderá reduzir consumo, qualidade de vida, produtividade e aprovação.
3. Impostos extremos poderão causar emigração, sonegação, greves, protestos, crises econômicas e revoltas.
4. A reação da população deve considerar renda disponível, custo de vida, qualidade dos serviços públicos, ideologia e características individuais de cada cidadão.
5. A arrecadação continua baseada em **atividade econômica real** (trabalhadores empregados e consumo efetivo, regra da Sprint 01). Sonegação, queda de consumo e emigração devem reduzir a base, nunca criar receita artificial.

Restrições: as regras de ideologia atuais não mudam sem autorização. A penalidade de felicidade vigente (`taxRate × 0,8`) continua sendo a única consequência até essas sprints.

## Propostas de expansão futura (não implementadas)

Registradas por decisão do proprietário (2026-12-14) e **incorporadas ao roadmap** como Sprints 21–42 (expansão "simulador de sociedade", mesma data). A arquitetura-alvo está em `docs/ARQUITETURA_ALVO.md`. **Nada implementado:** cada sprint exige autorização própria do proprietário.

| Proposta | Escopo | Sprint(s) | Documento |
|---|---|---|---|
| Modo prefeito × modo cidadão | Alternar entre a gestão da cidade (atual) e a vida de um morador | 21 | `docs/VISAO_PRODUTO.md` §3 |
| Controle individual de moradores | Selecionar e comandar um cidadão | 21 | `docs/SIMULACAO_INDIVIDUAL.md` §2 |
| Interior das residências | Visualizar e editar o interior das casas | 22 | `docs/SIMULACAO_INDIVIDUAL.md` §4 |
| Mobília | Comprar e gerenciar móveis | 23 | `docs/SIMULACAO_INDIVIDUAL.md` §5 |
| Necessidades individuais | Fome, descanso, lazer, saúde etc. por cidadão | 24 | `docs/SIMULACAO_INDIVIDUAL.md` §3 |
| Propriedade privada | Imóveis e bens pertencentes a cidadãos | 25 | `docs/ECONOMIA_PRIVADA.md` |
| Crime e corrupção governamental | Criminalidade e desvio de recursos públicos | 28, 32 | `docs/CRIME_E_JUSTICA.md` |
| Polícia e sistema judicial | Investigação, prisão, julgamento | 29–31 | `docs/CRIME_E_JUSTICA.md` |
| Regimes políticos | Democracia, ditaduras e mudanças de governo | 36, 37 | `docs/GOVERNANCA_E_REGIMES.md` |
| Crises institucionais e revoltas populares | Consequência extrema de governança e tributação (ver diretrizes acima) | 38 | `docs/GOVERNANCA_E_REGIMES.md` §6 |

## Defeitos conhecidos remanescentes (consolidação da baseline 0.6.0.2)

Distribuição definida pelo proprietário. Cada KD tem um par evidência + `it.fails` em
`tests/regression/pending/`. A sprint de destino corrige o defeito e **promove** o teste
para o gate (protocolo em `docs/TESTES.md`). Nenhum deles foi corrigido nas Sprints
00/00.1.

> **Atualização (2026-12-14, D-13):** o KD-06 foi antecipado da Sprint 07 para a Sprint 00.4. Distribuição vigente dos KDs abertos: **02** KD-01 · **03** KD-03, KD-12, KD-19 · **00.4** KD-06 · **13** KD-04.
>
> **Atualização (2026-12-14, Sprint 02):** KD-01 corrigido e promovido (CLK-14..16). KDs abertos: **03** KD-03, KD-12, KD-19 · **00.4** KD-06 · **13** KD-04 (5 `it.fails`).

> **Atualização (Sprint 02.1, prompt 21):** o KD-22 (registrado na 02.1 com destino à 03) foi **antecipado e corrigido na Sprint 02.1**. O DEMOLISH de residência não deixa mais moradores órfãos (CID-I-30..40), e a reconciliação administrativa do save oficial está em `docs/RECONCILIACAO_KD22.md`. KDs abertos continuam: **03** KD-03, KD-12, KD-19 · **00.4** KD-06 · **13** KD-04 (5 `it.fails`). A Sprint 03 mantém a saída animada e reutiliza a regra de `lib/game/residents.ts`.

| KD | Defeito | Sprint |
|---|---|---|
| KD-01 | Relógio perde 1 min em fronteiras exatas de segundo | **02** — ✅ corrigido (CLK-14..16), aguardando validação da sprint |
| KD-02 | Gabinete prevê arrecadação contando casas vagas | **01** |
| KD-03 | Spawn de moradores ignora energia/água | **03** |
| KD-04 | `calculateCitizenOpinion` devolve 6 de 12 dimensões | **13** |
| KD-06 | Desgaste das vias depende do padrão de acesso | **00.4** (antecipado da 07, D-13) |
| KD-12 | `MOVE` ignora a regra de terreno no servidor | **03** |
| KD-13 | `/game` trata qualquer erro de carga como "cidade não criada" | **01** |
| KD-14 | Save sem `prices` + cidadãos → 500 no carregamento | **01** |
| KD-19 | Mensagem do `MOVE` com texto corrompido (U+FFFD) | **03** |

Na **Sprint 03**, a correção do KD-12:

- deve valer para **todas as construções** e para as ações que posicionam
  construções (BUILD e MOVE);
- deve cobrir validação de terreno, ocupação e conectividade (vias e utilidades);
- deve vir de uma regra única no servidor;
- **não** pode antecipar o relevo da 0.8 (Sprints 17–20).

O KD-19 acompanha o KD-12, porque é a mensagem do mesmo ramo `MOVE`.

Todos os status iniciais: PENDENTE. Nenhum código alterado por este planejamento. A ordem mantém as seis correções inicialmente discutidas e adia a antiga Sprint 7 de relevo para depois da 0.7. A divisão adicional de serviços é uma decisão de planejamento para facilitar validação e reduzir regressões.

## Evidências do snapshot analisado
- `lib/game/economy.ts`: `deriveBudget` calcula receita com população/vagas e alíquota agregada; despesas com base por serviço. `MayorPanel.tsx` usa capacidade de prédios inclusive vagos para previsão. A divergência do cenário observado precisa ser reproduzida, não presumida.
- `lib/game/traffic.ts`: `findVacantConnectedHouses` verifica vaga, abertura e via alcançável, mas não utilidades. `server.ts` já verifica `hasBuildingUtility` para energia e saneamento em `OCCUPY`, logo o spawn e o servidor divergem. Conectividade não garante capacidade de fornecimento.
- `server.ts`: `VACATE` remove residentes imediatamente, sem viagem de saída; `TrafficSystem` tem apenas OCCUPY/WORK/HOME, reservas locais e loop de spawn. Há risco de concorrência em múltiplas abas.
- `CityScene.tsx`: `previewZone` pode ser definido como null e posteriormente lido por `regionColor`; `GameHUD` publica preview de forma condicional e limpa seleção antes de aguardar confirmação. Causa provável do primeiro clique, a reproduzir.
- `CityScene.tsx` tem `LiveDayNightController` com iluminação contínua, mas `BuildingMesh` usa estágio de `state`; existem múltiplas fontes visuais. A causa exata do descompasso precisa de teste.
- `CameraController.tsx` só trata teclado; `ResourceBar.tsx` usa `flex-wrap` e cartões grandes; `GameHUD` oculta relógio em telas pequenas.
- `Bridge.tsx` usa `TILE_SIZE * 0.98` no tabuleiro e rampas rotacionadas; `TrafficSystem` usa alturas 0.72/0.12 independentes da superfície. Investigar frestas e desníveis.
- `types/city.ts` já tem `CitizenPost`, `CitizenOpinion`, `FundingLevel`, `maintenance` das vias. `calculateCitizenOpinion` no trecho inspecionado retorna menos dimensões do que a interface declara; conferir typecheck real. Não criar um segundo modelo paralelo.
- `server.ts` degrada estradas por tempo real desde último tick no carregamento e usa caminho distinto nas ações. `MayorPanel` mostra níveis 0/30/50/100 e bloqueios de importação. Corrigir a integração sem permitir gasto/recuperação duplicados.
- `types/game.ts` e `BuildMenu` já contêm `CAR_DEALERSHIP`, `BUILDING_SUPPLY_STORE`, `BUS_STOP`, `BUS_TERMINAL`, `BUS_BRIDGE` e as construções públicas listadas. Reutilizar, corrigir rótulos e migrar IDs legados com segurança.
- `Tile` possui apenas x/z, terreno e ocupação; `CityScene` posiciona construções em y=0. Relevo requer contrato compartilhado, não apenas mesh visual.

As evidências vêm da inspeção estática de arquivos do commit indicado; não foi executado o jogo nem a suíte de testes nesta sessão. Confirmar HEAD, stack traces e estado efetivo antes de aplicar correções.
