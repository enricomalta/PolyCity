# Changelog

Formato: entradas por sprint e por release. Datas só quando verificáveis.

## [Não lançado] — Sprint 02.1: DebugTools (God Mode, Simulation Control Center, Runtime Editor)

Base `newArena` @ `8e65c19`. Versão inalterada (0.6.0.2). Sem migration, deploy ou dependência nova. Regras do Firestore inalteradas. **AGUARDANDO VALIDAÇÃO** (validação manual conjunta com a Sprint 02).

### Decisões registradas (prompt 9)
- Sprint 02 aprovada tecnicamente; KD-01 e janelas graduais mantidos; sincronização do relógio com o servidor → requisito da 00.4.
- Sprint 02.1 inserida entre a 02 e a 00.3; roadmap com **53 sprints**.
- Regra permanente "Integração com DebugTools" no `docs/PROMPT_MESTRE.md`.

### Adicionado
- Painel **F4** (`components/debug/`), independente do F3: categorias do roadmap, busca sem acento, favoritos, inspetor, histórico e console, snapshots, importação/exportação com prévia.
- Rota `/api/debug` com autorização no servidor (`DEBUGTOOLS_ENABLED` + `DEBUGTOOLS_ALLOWED_UIDS`, declaradas vazias em `.env.example`), allowlist, limite de taxa, idempotência e revisão esperada.
- Cenários experimentais isolados (`debugSandboxes/`, `debugSnapshots/`, `debugUsers/`) com motor de cenários sobre as regras do jogo: tempo, economia, balanceamento, população, felicidade, construções, vias, God Mode, eventos, presets.
- Relógio visual local para validar o dia/noite sem tocar o servidor.
- Contratos JSON A/B/C, replay determinístico e perfis de regressão.
- Documentos: `docs/DEBUGTOOLS.md`, `DEBUGTOOLS_MODULOS.md`, `DEBUGTOOLS_CONTRATOS.md`, `DEBUGTOOLS_SEGURANCA.md`, `DEBUGTOOLS_TESTES.md`, `docs/sprints/SPRINT_02.1.md`; roteiro manual §9–§10.

### Alterado (sem mudar regras)
- Layout do painel F4 reformulado (somente apresentação, `components/debug/`): janela compacta ~420 px arrastável/redimensionável/minimizável/maximizável, 14 categorias recolhíveis, módulos bloqueados agrupados em "Funcionalidades futuras", comandos em linhas compactas com valor atual, informações técnicas em tooltips e "Detalhes técnicos", histórico/console recolhível e rodapé com atalhos. Comandos, permissões, contratos, persistência e motor inalterados. Capturas em `docs/screenshots/debugtools/`.
- `lib/game/balance.ts`, `economy.ts`, `server.ts`: coeficientes como objeto, opções explícitas e funções puras exportadas. Sem opções, o resultado é idêntico (DBG-I-38 e toda a suíte anterior).
- `CityScene`/`useDayNightVisual`: instante do céu via `visualClockNow` (no modo real, igual ao `Date.now()`). `CameraController`: evento de foco.
- `lib/api/client.ts`: `apiRequestRaw`. `tests/support/fakeFirestore.ts`: `Transaction.delete`.

### Corrigido — integração do cenário ativo com o jogo (prompt 11)
- O cenário selecionado no F4 agora é a fonte ativa do jogo: mapa, construções, vias, população, caixa, felicidade, energia, água, impostos, orçamento, relógio, iluminação, Inspetor e Gabinete mostram o cenário (`lib/debug/activeScenario.ts`, `hooks/useGame.tsx`). Antes, o jogo continuava na cidade oficial.
- Pausa e velocidade do cenário controlam o relógio do HUD e o céu; o preset Entardecer muda a luz; desgaste 100 interdita a via na cena; restaurar snapshot muda o estado renderizado.
- Ações normais (construir, demolir, mover, girar, terreno, regiões, Gabinete, fechar/abrir/desocupar) vão para o cenário pelo novo comando `game.action` (extensão aditiva autorizada; registro 42 → 43, `DEBUGTOOLS_REGISTRY_VERSION` 02.1.0 → 02.1.1 — arquivos exportados antes devem ser reexportados). Ações automáticas e SYNC_TIME_STAGE não saem com cenário ativo. A cidade oficial nunca é escrita.
- Indicador discreto "Cenário" no jogo e no Gabinete (Sair volta à cidade oficial). Fechar o F4 não descarrega o cenário.
- Painel de integridade: cada problema mostra a invariante e a origem (cidade oficial, cenário ou desconhecida). Os 4 problemas relatados vêm da cidade oficial (DEMOLISH de casa ocupada não remove moradores); **não corrigidos** — decisão separada.

### Corrigido — KD-22: demolição de residência sem moradores órfãos (prompt 21; antecipado da Sprint 03)
- `DEMOLISH` de residência ocupada removia a construção e mantinha os moradores, com `homeBuildingId` apontando para construção inexistente e as vagas de emprego retidas. Agora os moradores saem pela **mesma regra do VACATE** (`lib/game/residents.ts`, novo módulo puro), na mesma escrita atômica. Efeitos:
  - as vagas são redistribuídas;
  - população, orçamento e estados derivados são recalculados;
  - chegadas atrasadas do cidadão removido são recusadas;
  - o cliente cancela os veículos dele.

  Custos, reembolso de 25% e permissões não mudaram. A correção vale para a cidade oficial e para os cenários do DebugTools.
- **Adicionado — reconciliação administrativa de saves com órfãos:** `lib/admin/orphanReconciliation.ts` + `scripts/reconcile-orphans.mjs` (+ `scripts/lib/ts-loader-hooks.mjs`, `scripts/data/kd22-authorized-orphans.json`, `docs/RECONCILIACAO_KD22.md`).
  - Abrange **um** save por vez e só os cidadãos autorizados que ainda estiverem órfãos.
  - Dry-run por padrão, backup integral, transação protegida por sha256, idempotência, auditoria (`adminAudit/`) e restauração (`adminBackups/`).
  - Sem dependência nova. `firestore.rules` inalterado (deny-all cobre as coleções novas). `/admin-backups/` adicionado ao `.gitignore`.
- **Não executado:** a reconciliação do save oficial (o agente não tem acesso ao banco de produção); fica com o proprietário.
- **Testes:**
  - CID-I-30..40 e PER-R-01..10;
  - KD-22 promovido de `regression/pending`;
  - ASC-12, DBG-I-44 e DBG-I-46 reescritos sem depender do defeito, com a mesma intenção.

  Vitest 658 + 5 falhas esperadas (663).
- Regra permanente "Integridade referencial em operações sobre entidades" (`PROMPT_MESTRE.md`).

### Correção definitiva das redundâncias do DebugTools (prompt 20)
- **Local único por funcionalidade** (`components/debug/organization.ts`, fonte única). O inspetor genérico com abas Cidadãos/Construções/Vias/Bairros/Chunks, que aparecia em quatro módulos, virou um inspetor de **um** tipo por módulo, sem abas e sem comandos de outro domínio. Chunks ficam sem seletor até a 17.1.
- **Entidade selecionada usada automaticamente:**
  - Demolir e Fechar/abrir usam x, z da construção;
  - Definir desgaste usa a via, com o desgaste atual pré-preenchido;
  - Desocupar residência usa a residência do cidadão, recusada se inexistente ou não residencial (KD-22).
- **Busca e favoritos** só navegam até o controle original e o destacam. Antes, renderizavam cópias dos formulários.
- **Removidas 17 redundâncias** (lista R-01..R-17 em `docs/DEBUGTOOLS_MODULOS.md` §0):
  - construir/demolir/fechar repetidos em Recursos;
  - desfazer/refazer no módulo Snapshots;
  - presets como lista e como select;
  - botão extra do relógio visual;
  - `time.step` ≡ `time.advance`;
  - eventos equivalentes a comandos;
  - controles bloqueados repetidos;
  - todos os parâmetros só no Balanceamento;
  - horário e caixa repetidos no resumo;
  - descrição repetida;
  - indicador de replay em B e C;
  - exportar, histórico e console repetidos no rodapé;
  - `game.action`/`traffic.completeTrips` como internos.
- **Inalterados:** visual da janela (dimensões, cores, posição, redimensionar, minimizar, maximizar, rolagem, histórico, console), motor, contratos JSON, persistência, permissões, segurança e versão do registro (02.1.2). Só mudaram os metadados de interface dos módulos.
- Regra permanente "Funcionalidade com local único no DebugTools" no `PROMPT_MESTRE.md`. Testes DBG-30..37 e UI-52..58. UI-51 e ASC-03/04/07 foram adaptados ao fluxo de local único com as mesmas verificações. Capturas em `docs/screenshots/debugtools/redundancias/`.

### Diretriz de responsividade (proprietário, 2026-12-15) — só documentação
- `PROMPT_MESTRE.md`: nova regra permanente "Responsividade e compatibilidade de navegadores". O iPhone 12 Pro não é requisito; nada de interface por modelo de aparelho; matriz genérica de viewports (smartphones, tablets, notebooks, desktops; retrato e paisagem); testes de motor separados dos de responsividade.
- `sprints/SPRINT_05.md`: diretriz e migração planejada dos projetos Playwright, scripts e job de CI que hoje usam o preset do iPhone 12 Pro. Código, testes e CI **inalterados** nesta entrega.

### Prompt 19 — decisões sobre o PR #18 e merge
- Tratamento de cidadãos sem rota mantido também para os órfãos do KD-22 (sem exceção). HOME não é prova de residência válida: a integridade continua acusando moradia inexistente (CID-R-07, evidência KD-22 ampliada) e o Inspetor do F4 confere a moradia (UI-51). Efeito colateral de reinício de deslocamentos após mudança de vias mantido para validação manual (ROTEIRO §13.14).

### Prompt 18 — compatibilidade do registro (opção C), cidadãos sem rota e limite do replay
- **Contratos:** registro **02.1.2** com tabela explícita de compatibilidade (`lib/debug/compatibility.ts`): arquivos A/B/C 02.1.0, 02.1.1 e 02.1.2 são aceitos e validados comando a comando, parâmetro a parâmetro e argumento a argumento pelas regras da versão de cada arquivo; versões desconhecidas, futuras ou malformadas são recusadas. Arquivos reais exportados pelos builds ca3166e e 327efde em `tests/fixtures/debugtools/`. Política permanente no `docs/PROMPT_MESTRE.md`. Testes DBG-26..29, DBG-I-47..50.
- **Cidadãos sem rota:** o servidor só põe um cidadão em `TO_WORK`/`TO_HOME` se houver o mesmo caminho que o cliente usa para o veículo; sem rota ele permanece na origem e tenta de novo a cada virada e quando a infraestrutura muda (cidade oficial e cenários). Sem chegadas fictícias, sem remoção, sem veículos extras, emprego inalterado. Efeito: órfãos do KD-22 deixam de ficar presos em `TO_WORK` (KD-22 continua aberto). Testes CID-R-01..06, CID-V-07..08; evidência KD-22 atualizada.
- **Replay:** limite de 500 operações registrado como pendência; operações que saem do registro são contadas (`commandLogDropped`), avisadas no histórico e nos painéis B/C, e a exportação de replay infiel é recusada (409). Testes DBG-I-51, UI-50.
- Vitest: 623 aprovados + 6 falhas esperadas (629).

### Prompt 17 — tráfego, ocupação no cenário, deslocamentos, pausa e câmera (correções reais)
- **Corrigido — tráfego interno:** ida e volta do trabalho funcionam numa rede de ruas sem ligação com a borda (`lib/game/traffic.ts`); nenhuma viagem entre redes desconexas. Imigração continua exigindo borda, energia e esgoto (`findImmigrationTargets`).
- **Corrigido — veículos infinitos** (também em cenário em branco; não é KD-22): novo `lib/game/trafficController.ts` com ciclo de vida único — um veículo por cidadão + finalidade (ou por casa na mudança), confirmação pelo estado do servidor, espera crescente após recusa (10 s → 10 min), cancelamento quando a necessidade some ou a rua é interrompida, atendimento de quem continua em trânsito após a virada do dia. `TrafficSystem.tsx` só desenha e agenda.
- **Corrigido — ocupação, ida e volta no cenário ativo:** chegadas em lote pelo novo comando `traffic.completeTrips` (extensão aditiva; registro 43 → 44; `DEBUGTOOLS_REGISTRY_VERSION` mantido em 02.1.1 — **decisão pendente do proprietário**). Motor real, recusado com o cenário pausado, lotes consecutivos numa entrada de histórico, reexecutável no replay. Sem requisição por veículo; cidade oficial inalterada.
- **Corrigido — pausa:** pausado, nada nasce, os carros param e nada é enviado; "Ir para horário"/"Avançar tempo" respeitam as opções e não retomam; velocidade dos carros acompanha a simulação (0,5×–10×).
- **Corrigido — câmera:** "Focar câmera" centraliza e enquadra a entidade (alvo na altura do centro, zoom adaptado, azimute preservado, inércia descartada, transição de 450 ms cancelável); "Recentralizar" volta à pose inicial (`lib/game/cameraFocus.ts`).
- **Registrado:** pendência 6 (4 → 32) encerrada como KD-22 (prompt 16); motivo de cenários começarem pausados; limitações do motor não alteradas (ver `docs/sprints/SPRINT_02.1.md`).
- **Testes:** 33 novos (CID-T-01..17, CID-V-01..06, UI-C-01..09, ASC-16); PERF-05/07 passam a aceitar rotas internas extras mantendo as antigas idênticas. Vitest 589 + 6 falhas esperadas (595).

### Prompt 15 — evidências do 4 → 32 e efeitos dos órfãos (só documentação e evidência)
- **Registrado:** evidências do proprietário. As 32 inconsistências vêm de três residências demolidas na cidade oficial: `b_bfdryauc` (4), `b_vkb4jw21` (24, `LOW_INCOME_APARTMENT`) e `b_04jfnxw4` (4). Isso é o KD-22, não duplicação de cenários.
- **Verificado:** efeitos dos órfãos sobre empregos (retêm vagas), deslocamentos e veículos (não geram carros; travam em `TO_WORK`), orçamento (impostos de renda e consumo zerados) e interface (Gabinete e Inspetor os contam como trabalhadores). São 2 evidências novas em `tests/regression/pending/server.test.ts`.
- **Não alterado:** save oficial, regra do DEMOLISH (KD-22 → Sprint 03) e as 6 falhas esperadas.

### Prompt 14 — contagem real de integridade (extensão aditiva)
- **Corrigido (defeito latente):** com mais de 50 inconsistências, a recusa de comandos comparava a lista armazenada truncada (50 → 50) e aceitava comandos que pioravam a integridade. Agora a recusa usa a contagem real recalculada do estado (`integrityCountOf`) (DBG-I-44, DBG-I-46). O diagnóstico de origem passou a comparar com a cidade oficial completa.
- **Adicionado (aditivo e compatível):**
  - `IntegrityReport.total`, `truncated` e `storedLimit`;
  - `GET /api/debug?sandboxId=ID&integrity=all&offset&limit`, com todas as inconsistências paginadas e somente leitura;
  - no F4: total real, aviso de lista parcial com "Carregar todas" e Copiar JSON completo.
  Documentos antigos continuam legíveis. Formatos A, B e C e registro inalterados.
- **Mantido em aberto:** investigação do aumento 4 → 32 (pendência 6).

### Prompt 13 — integridade em cenários sucessivos e rolagem do F4
- **Investigado:** "problemas de integridade duplicam a cada novo cenário". **Não reproduzido.** Cinco cenários seguidos da mesma oficial com 4 inconsistências terminam com 4 cada: sem cidadãos duplicados, sem acúmulo, sem alteração da oficial e com a UI igual ao backend (DBG-I-43, ASC-13). A evolução 4 → 32 é compatível com novos órfãos do KD-22 na cidade oficial entre as criações, a confirmar pelo relatório JSON.
- **Corrigido:** com uma lista longa de integridade, o painel F4 não permitia chegar ao fim, porque o resumo da barra fixa crescia além da janela e empurrava o rodapé. Agora a barra superior fica limitada a 55% da janela e o detalhe do resumo rola por dentro (`overscroll-contain`). A roda e o toque não chegam ao jogo. Funciona nos modos normal, maximizado e redimensionado (ASC-14).
- **Adicionado:** botão **Copiar JSON** no indicador de integridade, com o relatório completo (`buildIntegrityReportJson`): todas as inconsistências, origem e contagem atual da oficial. Nada é limitado, ocultado ou corrigido.

### Prompt 12
- PR #13 integrado na `newArena` (`59e6d45`), CI pós-merge verde. Não é homologação.
- Indicador de integridade do F4 clicável e recolhido por padrão; lista tipo, entidade e descrição de cada item de `sandbox.integrity.issues`.
- Diagnóstico: os 4 `referentialIntegrity` do cenário do proprietário vêm da cidade oficial (DEMOLISH de residência ocupada). Registrado **KD-22** → Sprint 03 com `it.fails`. Nada corrigido.
- Pendências registradas: compatibilidade retroativa de JSON aditivo, KD-22, validação manual do cenário ativo, E2E reais do DebugTools no navegador, auditoria de redundâncias da interface.

### Testes
- Novos: DBG-01..25, DBG-I-01..39, CLK-29..31, UI-45..49. Matriz com a área "DebugTools (Sprint 02.1)".
- Prompt 11: ASC-01..12 (árvore real do jogo + rotas reais), ASU-01..07, DBG-I-40..42. 544 aprovados + 5 falhas esperadas.
- 5 falhas esperadas intactas (KD-03, 04, 06, 12, 19).

## [Não lançado] — Sprint 02: dia/noite, céu, iluminação e sincronização (KD-01)

Base `newArena` @ `8df2290`. Versão inalterada (0.6.0.2). Sem migration, deploy, nova dependência ou mudança de persistência. **AGUARDANDO VALIDAÇÃO.**

### Homologação
- Sprints **00, 00.1 e 01 APROVADAS** pelo proprietário (2026-12-14), com ressalvas de validação manual parcial.
  - Executadas: carregamento de cidade existente, construção e demolição de residência, receitas e despesas, alteração de impostos, persistência após recarga.
  - A criação de cidade nova **não** foi executada.
  - Os demais passos ficam como não executados (`docs/ROTEIRO_VALIDACAO_MANUAL.md` §7).

### Corrigido
- **Céu congelado até o F5 / escurecimento incompleto às 19h:**
  - `LiveDayNightController` usava `clock.getDelta()` dentro do `useFrame`, que devolve ≈ 0 porque o R3F já consumiu o delta;
  - o quadro agora é uma função pura do relógio (`lib/game/dayNight.ts`), sem estado acumulado e igual após recarga.
- **Fonte única de tempo e de luz:**
  - fundo e neblina não dependem mais do estágio do servidor e não são recriados na virada;
  - janelas e luzes das casas seguem o mesmo relógio e a mesma curva do céu, em degraus e sem re-render por segundo (`hooks/useDayNightVisual.ts`).
- **`SYNC_TIME_STAGE`:** uma falha de rede agora é repetida com espera exponencial (5 s → 60 s), sem pedidos simultâneos. Antes, o estágio de trabalho ficava preso até o F5.
- **KD-01:** `createGameClock` usa a multiplicação inteira antes da única divisão. 1 s real = 1 min exato em toda fronteira de segundo. Promovido para CLK-14..16, evidência apagada.
- JSDoc de `clock.ts` corrigido para o comportamento real: 24 min por dia; NIGHT de 18:00 a 05:59 (O-02).

### Preservado
- Curva (05:00–07:00 e 18:00–20:00), paleta e intensidades da baseline: visual noturno igual (CLK-17/18).
- 1 s real = 1 min de jogo. Fronteiras DAY/NIGHT inalteradas.
- O tráfego segue o estágio autoritativo do servidor.
- Pool fixo de luzes da 00.2 (sem recompilar shaders).
- 5 falhas esperadas intactas: KD-03, 04, 06, 12, 19.

### Testes
- Novos: CLK-14..28, UI-40..44.
- Vitest **450 aprovados + 5 falhas esperadas (455)**.
- `test:ci` (build offline) APROVADO.
- Matriz regenerada (`scripts/test-matrix.mjs`: KD-01 em `KD_PROMOTED`).

## [Não lançado] — Planejamento: KD-06 antecipado e regras de transição do Supabase (documentação)

Decisões do proprietário de 2026-12-14 (D-13..D-16). Documentação e referências descritivas. **Nenhuma** correção, alteração de asserção ou de comportamento, migration, variável nova na Vercel ou deploy.

### Decisões registradas
- **D-13: KD-06 antecipado da Sprint 07 para a Sprint 00.4**, integrado ao motor de simulação e à reconciliação temporal.
  - Garantias G-1..G-9 em `docs/sprints/SPRINT_00.4.md` §2: desgaste proporcional ao tempo processado, checkpoint autoritativo, idempotência, consistência entre abas e após recarga, limite de 24 h, preservação do acumulado, independência da renderização.
  - O `it.fails` do KD-06 **não foi alterado**. A promoção na 00.4 reformula a regra desejada para a D-10, como mudança de contrato aprovada.
  - Distribuição vigente: 02 KD-01; 03 KD-03/12/19; 00.4 KD-06; 13 KD-04.
- **D-15: critérios de atividade e reformulação do teste do KD-06.**
  - Polling, reconexão e requisições automáticas não caracterizam, sozinhos, nova sessão ativa.
  - A reformulação na 00.4 verifica duplicação, equivalência entre frequências, limite de 24 h, preservação do acumulado, independência da renderização e consistência entre abas.
  - Novos testes propostos: OFF-06 e OFF-07.
  - O risco R-09 permanece como mitigação planejada até a correção ser aprovada.
- **D-16: `PERSISTENCE_BACKEND`** (`firebase` | `postgresql`) aprovado. Implementação só na 00.3. Teste proposto: PBK-01.
- **Referências descritivas para "00.4"** (sem mudar asserções nem comportamento):
  - `scripts/test-matrix.mjs` (`KD_TARGET`);
  - rótulo do `describe` do KD-06 em `tests/regression/pending/server.test.ts`;
  - comentário em `lib/game/server.ts`;
  - `docs/MATRIZ_DE_TESTES.md` regenerada.
- **D-14: regras de ambiente e transição para a Sprint 00.3**, com etapas E0–E4 e fonte autoritativa por etapa (`docs/sprints/SPRINT_00.3.md` §4.1):
  - banco local isolado para desenvolvimento e testes;
  - nenhum teste destrutivo no banco hospedado;
  - Firebase preservado;
  - sem escrita dupla indiscriminada;
  - sem fallback silencioso após a migração definitiva;
  - credenciais fora de logs, documentação e commits;
  - novos itens de segurança S-16..S-19.

### Atualizado
- **Planejamento:** `docs/ROADMAP.md` (D-13, D-14, tabela, KDs, R-05/R-09/R-10), `docs/sprints/SPRINT_00.4.md`, `docs/sprints/SPRINT_07.md`, `docs/sprints/SPRINT_00.3.md`.
- **Documentos técnicos:** `docs/PROMPT_MESTRE.md`, `docs/PROGRESSO.md`, `docs/BASELINE_0.6.0.2.md` (distribuição), `docs/SIMULACAO.md`, `docs/ARQUITETURA.md`, `docs/ARQUITETURA_ALVO.md`, `docs/PLANO_ESCALABILIDADE.md`, `docs/API_E_SEGURANCA.md`, `docs/TESTES.md`, `docs/sprints/SPRINT_01.md`.
- **Roteiros:** `docs/ROTEIRO_VALIDACAO_MANUAL.md` (só a coluna de sprint do KD-06) e `tests/regression/pending/README.md` (só documentação).

## [Não lançado] — Planejamento: expansão do roadmap até a 1.0.0 (documentação)

Somente documentação (2026-12-14). **Planejamento aprovado pelo proprietário** (decisões D-01..D-09 em `docs/ROADMAP.md`). **Nenhuma** funcionalidade, regra de jogo, migration, dependência ou versão foi alterada. A aprovação não homologa sprints implementadas.

### Decisões registradas
- **Ordem de execução:**
  - D-01, Opção A: 01 → 02 → 00.3 → 00.4 → 00.5 → 03 …;
  - D-02, ordem da 0.9.0: 21 → 22 → 25 → 23 → 24 → 26 → 27.
- **D-03, offline:** reconciliação financeira limitada a 24 horas reais por período de ausência (receitas e despesas), sem piso negativo e sem perdão de dívida. Contrato em `docs/sprints/SPRINT_01.md` §10; implementação na Sprint 00.4. **Ainda não implementada.**
- **Regras mantidas:**
  - D-04: tributação de 0% a 100% com consequências progressivas;
  - D-05: pontes viárias sem paradas;
  - D-06: investigar o `BUS_BRIDGE` na Sprint 12;
  - D-07: coeficientes aprovados provisoriamente;
  - D-08: chunks, streaming, LOD e pipeline de assets mantidos.
- **Aprovação final (D-10..D-12):**
  - D-10: desgaste e deterioração offline limitados a 24 h por período contínuo de ausência (00.4, só documentado), com relação ao KD-06 registrada (R-09);
  - D-11: variáveis do Supabase no ambiente Production da Vercel, hoje o único ambiente hospedado (R-10);
  - D-12: `.env.example` corrigido de `NODE_ENV=prodution` para `NODE_ENV=production`.
- **Novo:** `docs/ROTEIRO_VALIDACAO_MANUAL.md`, com o roteiro consolidado das Sprints 00, 00.1 e 01.
- **D-09, Supabase:** projeto `polycity-dev` criado pelo proprietário (RLS automático). As variáveis estão documentadas só pelo nome (`.env.example`, commit `a848d65`). O Firebase continua ativo. Nenhuma migration foi executada.

### Adicionado (📋 planejamento)
- **Visão e design:** `docs/VISAO_PRODUTO.md`, `docs/GAME_DESIGN_DOCUMENT.md`.
- **Sistemas:**
  - `docs/SIMULACAO_INDIVIDUAL.md`, `docs/ECONOMIA_PRIVADA.md`;
  - `docs/CRIME_E_JUSTICA.md`, `docs/GOVERNANCA_E_REGIMES.md`.
- **Arquitetura:** `docs/ARQUITETURA_ALVO.md` (achados AR-01..08), `docs/PLANO_ESCALABILIDADE.md`.
- **Território:**
  - `docs/EXPANSAO_TERRITORIAL.md`, `docs/CHUNK_STREAMING.md`;
  - `docs/RENDERIZACAO_E_LOD.md`, `docs/PIPELINE_ASSETS.md`.
- **Prompts de sprint:**
  - técnicas 00.3 (Supabase/PostgreSQL), 00.4 (motor de simulação) e 00.5 (escalabilidade);
  - território 17.1 (compra de chunks), 17.2 (streaming), 17.3 (LOD) e 19.1 (assets);
  - versões 0.9.0 (21–27), 0.10.0 (28–33), 0.11.0 (34–39) e 1.0.0 (40–42).

### Alterado (documentação)
- **`docs/ROADMAP.md`:**
  - sequência real de execução e tabela completa com dependências, status, critérios e complexidade;
  - análise de dependências (proposta: 25 antes de 23, sem renumerar);
  - riscos R-01..R-08.
- **Complementos** nas Sprints 06, 07, 12, 18 e 19 (regras de pontes e transporte), 13, 15, 17 e 20, e notas de consequência tributária nas Sprints 03, 11 e 13.
- **Outros documentos:**
  - `docs/PROMPT_MESTRE.md`: princípios permanentes e decisões de 2026-12-14;
  - `docs/PROGRESSO.md`: novas sprints e progresso por versão;
  - `docs/ARQUITETURA.md` §7, `docs/SIMULACAO.md`, `docs/MODELO_DE_DADOS.md` §10, `docs/API_E_SEGURANCA.md` §10, `docs/TESTES.md` §12.
- **Correções documentais:**
  - `MODELO_DE_DADOS` e `API_E_SEGURANCA` ainda citavam a faixa 0–50, o piso de caixa 0 e o KD-14 como aberto;
  - `ARQUITETURA` §7 citava uma rota inexistente.

## [Não lançado] — Sprint 01 (retificação): tributação de 0% a 100%

Decisão do proprietário de 2026-12-14. Detalhes em `docs/sprints/SPRINT_01.md` §9.

### Alterado
- **Alíquotas de 0% a 100%** da base de cada imposto (renda e regional sobre o salário efetivo, seletivos sobre o preço do consumo efetivo). Sem teto de 30% ou 50%: decisões extremas do prefeito são permitidas.
- **Limites centralizados** em `lib/game/balance.ts` (`TAX_RATE_LIMITS`, `clampTaxRate`) e usados pelo servidor, pela migração de saves, pela validação da API (`region.taxRate`) e pelo Gabinete (campos, slider 0–100 e nota informativa).

### Documentado (não implementado)
- Diretrizes de tributação para as sprints de população e governança, mais as propostas de expansão futura: `docs/ROADMAP.md` e `docs/ARQUITETURA.md` §7.

### Testes
- Novos: ECO-37..41, POL-I-06, ECO-S-07, UI-24, UI-25.
- Ajustados para a nova faixa: POL-I-02, VAL-I-11, VAL-I-13, VAL-I-17.

## [Não lançado] — Sprint 01: economia e arrecadação

Versão inalterada (0.6.0.2). Detalhes, tabela antes × depois e decisões pendentes em `docs/sprints/SPRINT_01.md`.

### Alterado
- **Orçamento por dia de jogo, sobre bases efetivas.** Imposto de renda só sobre o salário de adultos empregados em local existente (alíquota da região, se houver, senão a da classe; nunca as duas). Impostos seletivos só sobre consumo efetivo: comércio/posto com funcionário e casas ligadas às redes. Vagas vazias, crianças, idosos e desempregados não são tributados.
- **Despesas explícitas.** Custo administrativo por nível de verba; custo por morador só quando o serviço tem prédio em operação; manutenção de 0,2%/dia dos equipamentos municipais abertos; importação do déficit de energia/água em redes ligadas à borda.
- **Exportação** do excedente de energia/água vira receita.
- **Lançamentos:** cada tick de 30 s lança 1/48 do saldo diário, em centavos. Antes, o valor exibido como "/ mês" era cobrado a cada 30 s (O-08).
- **Caixa pode ficar negativo**, sem piso em 0. Com caixa negativo nenhuma construção é aceita. A HUD mostra centavos e destaca o negativo.
- **Gabinete:** "Receitas / dia", "Despesas / dia", "Saldo / dia" e orçamento discriminado com as bases. O rascunho é calculado com a mesma função do servidor e sinalizado como estimativa.
- Coeficientes centralizados em `lib/game/balance.ts` (proposta).

### Corrigido
- **KD-02:** o Gabinete contava casas vagas (servidor $18 × Gabinete $36).
- **KD-13:** `/game` abria a criação de cidade para qualquer erro. Agora só `404 CITY_NOT_CREATED` abre a criação; 401 oferece entrar novamente e os demais erros oferecem tentar novamente.
- **KD-14:** save com política sem `prices` e com cidadãos dava 500. Agora há migração idempotente na leitura e na ação.
- Ticks aplicados por uma função única no GET e em toda ação, sem dupla cobrança entre abas.

### Testes
- ECO-01..36, ECO-I-01..09, POL-I-05, ECO-S-01..06 (cenários com 20 seeds no servidor real), PER-06..08, UI-01b, UI-20..23, UI-30..34. E2E-04 e o fluxo completo foram atualizados. KD-02/13/14 foram promovidos de `tests/regression/pending`.

## [Não lançado] — Sprint 00.2: otimização de desempenho

Sem alteração de gameplay, regras, dados, dependências ou versão (continua 0.6.0.2). Detalhes e medições em `docs/sprints/SPRINT_00.2.md`.

### Corrigido
- **Congelamentos ao anoitecer, ao amanhecer e ao ocupar casas à noite (P1).** Cada casa ocupada criava uma `PointLight`, e cada mudança no número de luzes recompilava os shaders de todos os materiais. Agora há um pool fixo de 8 luzes reposicionadas perto da câmera, e todas as casas ocupadas acendem as janelas à noite. Nas medições: relinks 51–87 → 0 e pausas >250 ms 31–41 → 0–1.
- **Painel F3 — aba oculta e verificação final (revisão `00.2-r3`).**
  - O tempo com a aba oculta não entra mais em FPS mín/méd/máx, frame time, p95/p99, frame máximo, engasgos nem congelamentos; fica registrado à parte como "renderização suspensa".
  - Antes, um último `requestAnimationFrame` executado já com a aba oculta apagava o sinalizador, e os ~11 s até a volta entravam como um quadro real (mín 0, frame máximo 11 s).
  - Os períodos ocultos agora são registrados por tempo (`visibilitychange`, `pagehide`/`pageshow` e a leitura do estado como reserva).
  - O buffer cobre 60 s a 300 Hz.
  - O rodapé mostra a revisão do monitor. As oscilações do mínimo após 60 s relatadas na validação coincidem exatamente com o código anterior ao PR #4 (reprodução determinística em `docs/sprints/SPRINT_00.2.md`).
  - Testes de longa duração PERF-43..54 com relógio simulado.
- **Painel F3 — FPS mínimo/médio/máximo de 60 s (após a validação manual).** O segundo mais antigo da janela era cortado pelo limite móvel de 60 s e aparecia como "mínimo": a 75 FPS estáveis, o mínimo oscilava entre ~1 e 75. Agora só entram segundos completos, normalizados pela duração real, e os segundos com a aba oculta ficam fora. Quedas reais continuam aparecendo sem suavização. Testes PERF-33..42.
- **Painel F3:** FPS, frame time e frame máximo não zeram mais juntos a cada 250 ms. "Sem amostras", "aguardando" e "aba oculta" agora aparecem como estados explícitos ("—"), e os congelamentos ficam registrados até o reset. Draw calls e triângulos mostram o total do quadro (antes, só a última chamada de render).

### Melhorado
- **P6:** `deriveState` calcula a conectividade de energia e água/esgoto uma vez por chamada (L: 832 → 1,4 ms; ação OCCUPY L: 942 → 17 ms).
- **P5:** o cache da malha viária e das rotas é invalidado por assinatura das ruas. Rotas com a malha inalterada (L): 191 → 0,85 ms.
- **P4:** props primitivas e `memo` em `BuildingMesh`, `Road` e `Bridge`. Uma resposta só econômica não re-renderiza nenhuma construção.

### Adicionado
- Painel F3:
  - FPS mínimo/médio/máximo, frame p95/p99/máximo em 60 s e engasgos;
  - congelamentos com causa provável (long task, shaders, atualização de estado);
  - histórico de long tasks, pico de heap, total de shaders compilados.
- Testes PERF-01..32: equivalência com os algoritmos antigos, contagem de renders, estado de luzes do three.js e rastreador do painel.
- `docs/sprints/SPRINT_00.2.md`, que inclui:
  - medições antes/depois por otimização;
  - o risco do limite de 1 MiB do Firestore;
  - o Node mínimo;
  - a proposta separada de atualização de segurança do `next`.

## [Não lançado] — Investigação de desempenho da baseline

Só diagnóstico. Sem alteração de código do jogo, gameplay ou versão (continua 0.6.0.2).

### Adicionado
- `docs/DIAGNOSTICO_DESEMPENHO.md`: medição da baseline `986e8cb` contra a `newArena` `4724982` em builds de produção. Não é regressão. Causas medidas:
  - congelamento por luzes pontuais dinâmicas que recompilam shaders;
  - ~7.100–15.000 draw calls por quadro;
  - estado inteiro substituído e rotas recalculadas a cada ação;
  - `deriveState` O(construções × rede) no servidor.
  Inclui a auditoria de dependências e o Node mínimo (22.22.2 / 24.15.0).
- `tests/perf/`: ferramentas de diagnóstico (cenários S/M/L, API real sobre `fakeDb`, medidor em Chromium, microbenchmarks). Ficam fora de `pnpm test` e do CI.
- `SPRINT_06.md`: defeito registrado, "veículos não acompanham a inclinação das rampas das pontes". Correção futura, não implementada.

## [Não lançado] — Ajuste do fluxo de desenvolvimento

Sem alteração de código, gameplay ou versão (continua 0.6.0.2).

### Alterado
- `PROMPT_MESTRE.md`: nova seção permanente "Fluxo de branches":
  - `newArena` é a branch oficial;
  - branch de sessão serve só de transporte, com PR e merge commit;
  - conflitos são apresentados antes de prosseguir;
  - sem criar ou excluir branches, sem merge na `main` e sem deploy;
  - divisão de responsabilidades: testes automatizados pelo agente, validação manual
    pelo proprietário;
  - verificações indisponíveis documentadas como não executadas;
  - evidência de CI só quando conferida.
- `VALIDACAO_LOCAL.md` §4: checkout em `newArena`; nova §9.1 com o resultado real do
  CI.
- `CHECKPOINT_00_00.1.md` e `BASELINE_0.6.0.2.md`: branch oficial `newArena`.
  Corrigido o "workflow não publicado": o workflow de CI roda no GitHub Actions a
  cada push (só leitura, sem secrets e sem deploy).

### Corrigido
- Intermitência do EMU-14 no Firestore Emulator (timeout de 5 s sob disputa real de
  transações): `testTimeout`/`hookTimeout` de 30 s só no projeto `emulator` do
  Vitest. Asserções inalteradas.

### Verificado
- CI do GitHub Actions (run `47436870777`, commit `7749829`): todos os jobs
  aprovados (typecheck, lint, testes, build com rede, Auth Emulator, Firestore
  Emulator, E2E Chromium, E2E WebKit). Contagens não conferidas: logs inacessíveis
  do sandbox.

## [Não lançado] — Consolidação da baseline (Sprints 00 + 00.1)

Commit `v0.6.0.3: establish documentation, automated tests and technical baseline`. O
rótulo foi definido pelo proprietário. **A versão do jogo continua 0.6.0.2**
(`package.json` 0.1.0, sem alteração). Sem merge, sem deploy e sem alteração de
regras do Firebase.

### Alterado
- Sprint de destino dos KD remanescentes:
  - KD-01 → 02;
  - KD-02, KD-13 e KD-14 → 01;
  - KD-03, KD-12 e KD-19 → 03. O KD-12 cobre todas as construções: terreno,
    ocupação e conectividade, sem relevo;
  - KD-06 → 07;
  - KD-04 → 13.

  Registrada em ROADMAP, BASELINE, MATRIZ (`scripts/test-matrix.mjs` gera a tabela de
  distribuição com o estado real), `SPRINT_01/02/03/07/13.md` e nos rótulos dos
  `describe` de `tests/regression/pending/`. Só os rótulos mudaram; nenhuma asserção.
- `docs/PROMPT_MESTRE.md`: ao fim de cada sprint, com os testes automatizados
  aprovados, commit e push na branch de desenvolvimento. O avanço depende de
  aprovação. `SPRINT_01..20.md` e `LEIA_ME.md` foram alinhados a essa regra.
- `docs/VALIDACAO_LOCAL.md`: atualização do checkout, roteiro de jogo manual no
  emulador e modo só interface.

### Adicionado
- `docs/sprints/CHECKPOINT_00_00.1.md` (resumo consolidado).

## [Não lançado] — Sprint 00.1, validação final (aguardando validação final da baseline)

Sem mudança de gameplay, de versão (`package.json` 0.1.0 / baseline 0.6.0.2), de
esquema ou de dados. Nada foi commitado ou publicado, e as regras de produção não
foram alteradas.

### Alterado
- **P-02**: `next.config.mjs` sem `typescript.ignoreBuildErrors`. O `next build` passa
  a reprovar erros de tipo.
- `firestore.rules`: só o cabeçalho de comentário mudou. Ele agora diz que o arquivo é
  idêntico às regras de produção (deny-all) e que o acesso é feito só pelo backend. O
  código das regras não mudou.
- `.github/workflows/ci.yml` (não publicado):
  - novo job agregador `ci-ok`, que reprova em failure, cancelled ou skipped;
  - pnpm fixado em 9.15.9;
  - `java -version` e cache do jar do Firestore Emulator;
  - comentários atualizados (P-02, EMU-13..16).
- `scripts/ci-gate.mjs`, `build-offline.mjs`, `test-matrix.mjs` e
  `verify-runner-fails.mjs`: iniciam `pnpm` com `shell` só em Windows (`pnpm.cmd`).
  No Linux o comportamento é idêntico.
- `tests/unit/firestore-rules.test.ts`: a normalização aceita CRLF (checkout Windows).
- `scripts/test-matrix.mjs`: nova seção final com os casos de emulador e E2E que o
  comando não executa. Os IDs são extraídos dos arquivos, ao lado do último resultado
  real registrado (pendentes marcados como NÃO EXECUTADO).
- `tests/integration/concurrency.test.ts`: o bloco CON-I-15 foi movido para depois do
  CON-I-13 (só a ordem; conteúdo idêntico).

### Adicionado
- **RUL-07**: o código de `firestore.rules` é idêntico às regras de produção.
- **EMU-13..16**: concorrência com transações reais do Firestore Emulator (escritos;
  pendentes de Java).
- `docs/VALIDACAO_LOCAL.md`: roteiro Windows/PowerShell para o proprietário, só com
  emulador e `demo-polycity`.

### Corrigido (testes)
- **AEM-02** era instável (~9%): construía em (15,15) fixo, mas o terreno deriva do uid
  aleatório do Auth Emulator. O mesmo risco existia no **EMU-02**. Novo
  `tests/support/buildable.ts` escolhe tiles construíveis pela regra do servidor.
  Asserções inalteradas. Ver `docs/sprints/SPRINT_00.1.md` §7.11.

### Registrado (sem correção)
- **KD-12** e **KD-13**: análise completa em `docs/sprints/SPRINT_00.1.md` §7.3–7.4.
  Sprint de destino proposta: 01.
- **P-04** encerrada como desnecessária (produção = repositório).
- Recontagem da concorrência: 15 IDs em 16 casos; 13/16 falham contra o HEAD.

## [Não lançado] — Sprint 00.1 (aguardando validação)

Sem mudança de gameplay, versão (`package.json` 0.1.0 / baseline 0.6.0.2), esquema de dados ou dados de produção. Nada publicado.

### Corrigido
- **KD-15**: 22 erros de TypeScript → 0 (tabela por erro em `docs/sprints/SPRINT_00.1.md` §5).
- **KD-16**: `pnpm lint` agora executa ESLint de verdade e termina com 0 problemas.
- **KD-05 / KD-17**: escrita transacional em `lib/game/server.ts` (GET, criação, todas as ações) e em `/api/profile`. Sem *lost update*, ocupação ou cobrança duplicadas; reexecução segura.
- **KD-07, KD-08, KD-09, KD-10, KD-11, KD-18**: validação de entrada (`lib/game/validation.ts` + rotas). Payload inválido → 400; cidade inexistente → 404; nada é gravado nem cobrado.
- **KD-20**: criar a cidade preserva o perfil (`merge`) e a renomeação única.
- **KD-21** (novo, encontrado pelo lint): `TileInspector` chamava `useGame` condicionalmente.

### Adicionado
- `eslint.config.mjs`; dependências de desenvolvimento `eslint` 9.39.5, `@eslint/js` 9.39.5, `eslint-config-next` 16.3.0, `typescript-eslint` 8.74.0, `globals` 16.4.0.
- `lib/firebase/emulator.ts` (P-03): ponte opcional para o Auth Emulator com guarda fail-closed (só `demo-*` e localhost); `lib/firebase/auth.ts` e `admin.ts` passam por ela.
- Script `test:emulator:auth` e projeto Vitest `auth-emulator` (AEM-01..04, executados contra o Auth Emulator real).
- Testes: `concurrency` (CON-I-01..15), `validation` (VAL-01..07, VAL-I-01..21), `profile` (PRF-I-01..05), `emulator-guard` (API-I-20..23), `firebase-emulator` (API-20..25), `tile-inspector.dom` (UI-10/11), `firestore-rules` (RUL-01..06), EMU-07..12 (auditoria P-04, pendentes de Java).
- `runTransaction` no Firestore em memória dos testes.
- Job `auth-emulator` na proposta de CI.

### Alterado
- Rotas `app/api/**`: códigos 400/404 explícitos (ver `docs/API_E_SEGURANCA.md` §1).
- E2E-10 ampliado (alteração de política + persistência após recarga); continua pulado sem emulador completo.
- `scripts/test-matrix.mjs`: áreas CON, VAL, PRF, AEM, EMU, RUL.
- Documentação: ARQUITETURA, MODELO_DE_DADOS, API_E_SEGURANCA, TESTES, BASELINE (§9), MATRIZ, ROADMAP, PROGRESSO, README.

### Removido
- Os 9 pares evidência/`it.fails` de KD corrigidos em `tests/regression/pending/server.test.ts` (regras promovidas para testes normais).

## [Não lançado] — Sprint 00 (aguardando validação)

Sem mudança de gameplay, versão (`package.json` 0.1.0 / baseline 0.6.0.2) ou dados.

### Adicionado
- Documentação técnica em `docs/`: `ARQUITETURA.md`, `MODELO_DE_DADOS.md`, `SIMULACAO.md`, `API_E_SEGURANCA.md`, `TESTES.md`, `BASELINE_0.6.0.2.md`, `MATRIZ_DE_TESTES.md` (gerado), `PROGRESSO.md`, `CHANGELOG.md`; `README.md` na raiz.
- Infraestrutura de testes: `vitest.config.mts` (projetos unit, integration, regression-pending, emulator), `playwright.config.ts`, `tests/**`, `scripts/{build-offline,ci-gate,verify-runner-fails,test-matrix}.mjs`.
- Scripts npm: `typecheck`, `test`, `test:watch`, `test:unit`, `test:integration`, `test:regression`, `test:coverage`, `test:emulator`, `test:e2e`, `test:e2e:webkit`, `test:e2e:emulator`, `test:runner-canary`, `test:matrix`, `test:ci`, `build:offline`.
- Dependências de desenvolvimento: `vitest` 5.1.2, `@vitest/coverage-v8` 5.1.2, `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2, `jsdom` 31.0.1, `@playwright/test` 1.65.2.
- Proposta de CI `.github/workflows/ci.yml` (sem deploy e sem secrets).
- Proposta para o emulador: `firebase.json` e `firestore.rules` (deny-all de cliente; sem deploy).
- `.gitignore`: artefatos de teste (`coverage/`, `test-results/`, `playwright-report/`, logs do emulador).

### Registrado (sem correção)
- 20 defeitos conhecidos (KD-01..KD-20) e 20 observações (O-01..O-20) em `docs/BASELINE_0.6.0.2.md`.

## 0.6.0.2 — baseline
- Commit `986e8cb` ("v0.6.0.2 baseline with initial sprints and roadmap + docs"). Histórico anterior não disponível no repositório.
