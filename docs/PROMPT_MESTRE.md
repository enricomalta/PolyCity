# PolyCity — Prompt mestre de desenvolvimento
**Baseline informada:** 0.6.0.2 | **Metas:** 0.7.0 (simulação e governança), 0.8.0 (relevo, território, streaming, LOD e assets), 0.9.0 (simulação de vida), 0.10.0 (crime e justiça), 0.11.0 (poder e sociedade), 1.0.0 (simulador de sociedade).  
**Planejamento atualizado em 2026-12-14** sobre `newArena` @ `f63c7eb` (expansão do roadmap; ver `docs/VISAO_PRODUTO.md` e `docs/ROADMAP.md`).  
**Repositório:** https://github.com/enricomalta/PolyCity  
**Referência de código inspecionada:** `6e7936e3d6726aabb32afbb6e7991d10c589a3d5`. Validar HEAD antes de modificar qualquer arquivo.

## Ordem de execução e contrato com o Arena
Atue como engenheiro responsável pela manutenção de um jogo existente, não pela criação de outro projeto. Leia este documento em `docs/PROMPT_MESTRE.md`, `docs/ROADMAP.md`, os documentos técnicos pertinentes em `docs/` (inclusive os de planejamento citados pela sprint: `VISAO_PRODUTO`, `ARQUITETURA_ALVO`, `PLANO_ESCALABILIDADE` e os documentos temáticos) e apenas o arquivo da sprint autorizada em `docs/sprints/`. A Sprint 00 é obrigatória antes da Sprint 01. Execute uma sprint por vez. Não avance automaticamente e não altere a produção. Toda implementação se destina à branch oficial `newArena` (seção "Fluxo de branches"); commit e push seguem a seção "Encerramento de sprint: commit e push" abaixo; merge na `main`, deploy e publicação de regras do Firebase continuam exigindo autorização expressa. Antes de editar, informe o estado do git, arquivos relevantes, diagnóstico reproduzível, plano, riscos e dependências. Preserve mudanças locais e não reverta trabalho alheio. Ao terminar, apresente diff/resumo, comandos e resultados reais de testes, limitações, roteiro de validação manual e alterações de schema. Ao final da sprint, com os testes automatizados aprovados, integre o trabalho em `newArena` (commit e push), conforme as seções abaixo. Aguarde aprovação explícita antes de iniciar a próxima sprint. Se o limite de contexto se aproximar, deixe checkpoint escrito. Não alegue que testou o que não executou.

## Fluxo de branches (regra permanente, definida pelo proprietário)

**Branch oficial de desenvolvimento: `newArena`** (nome exato no Git; "New Arena" na
fala do proprietário). Toda implementação se destina a ela. A `main` é a linha de
produção e não recebe merge sem autorização expressa.

1. **Início de sprint.** Rode `git fetch origin` e confira que o trabalho parte do
   HEAD atual de `origin/newArena`, com `git merge-base HEAD origin/newArena` e
   `git rev-list --left-right --count origin/newArena...HEAD`. Se `newArena` tiver
   commits que o trabalho não contém, apresente as diferenças antes de editar.
2. **Onde commitar.**
   - Se o ambiente permite trabalhar diretamente em `newArena`: commit e push direto
     nela (`git push origin newArena`).
   - Se o ambiente vincula a sessão a uma branch de trabalho criada automaticamente a
     partir de `newArena` (caso do Arena: `arena/<id>`), essa branch é **apenas
     transporte**. Commit e push nela; depois abra um pull request
     `<branch da sessão> → newArena` e, com testes aprovados e **sem conflitos**,
     faça o merge com `gh pr merge <n> --merge`. O merge commit preserva o histórico
     dos commits. Não use squash nem rebase.
3. **Conflitos.** Havendo conflito com `newArena`, **pare** e apresente ao
   proprietário os arquivos, os trechos e as alternativas, antes de resolver ou
   fazer merge.
4. **Proibições.** Sem autorização expressa do proprietário:
   - não criar branches;
   - não excluir nenhuma branch, incluindo a de transporte depois do merge
     (nunca use `--delete-branch`);
   - não fazer merge na `main`;
   - não fazer deploy;
   - não publicar regras do Firebase.
5. **Verificação final.** Depois do push ou merge, confirme com
   `git ls-remote origin newArena` que `newArena` aponta para o commit entregue, e
   informe esse hash.

### Divisão de responsabilidades

- **Agente de desenvolvimento:** executa e mantém os testes automatizados (unit,
  integração, regressão, build, emulador, E2E) e só entrega com eles aprovados.
- **Proprietário:** valida manualmente o funcionamento e as mecânicas do jogo
  (`docs/VALIDACAO_LOCAL.md` §8.5) e aprova o avanço de sprint.
- **Verificações indisponíveis no ambiente do agente** (por exemplo, Java ou
  browsers ausentes, rede bloqueada) ficam documentadas como **não executadas**,
  com o motivo. Nunca apresente resultado fictício.
- **CI (GitHub Actions)** roda o workflow em todo push (`.github/workflows/ci.yml`,
  só leitura, sem secrets e sem deploy). O resultado de um job só vale como
  evidência se tiver sido conferido: run, job, conclusão e, quando acessível, a
  contagem do log. Se o log não estiver acessível, registre só a conclusão do job.

## Encerramento de sprint: commit e push (vigente desde a consolidação da baseline 0.6.0.2)

Ao final de cada sprint, **depois** que os testes automatizados forem aprovados,
faça commit e push e integre o trabalho em **`newArena`** (seção "Fluxo de
branches"), para que o proprietário baixe o código e faça a validação manual. Essa regra prevalece sobre
qualquer frase "sem push" nos arquivos de `docs/sprints/`.

1. **Gate antes do commit.** Execute a suíte cumulativa:
   - `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:coverage`;
   - o build (`pnpm build`, ou `pnpm build:offline` sem rede);
   - `pnpm test:ci`;
   - os demais testes que o ambiente permitir.

   Todos devem passar, exceto as falhas esperadas catalogadas (`it.fails`). Com falha
   inesperada, **não** commite: reporte e corrija dentro do escopo da sprint.
2. **Higiene do commit.** Confira o `git status` e o diff antes de commitar. Nunca
   inclua:
   - credenciais, `.env*` (exceto `.env.example` sem valores), chaves ou service
     accounts;
   - logs do emulador ou artefatos gerados: `coverage/`, `test-results/`,
     `playwright-report/`, `.next/`, `node_modules/`, `*.tsbuildinfo` alterado por
     build, sondas temporárias.
3. **Escopo.** Commit e push só em `newArena`, ou na branch de transporte da sessão
   seguida de PR com merge em `newArena`. Sem criar ou excluir branches, sem merge na
   `main`, sem deploy, sem publicar regras do Firebase e sem alterar workflows, a
   menos que o proprietário autorize expressamente.
4. **Versão.** A versão do jogo só muda nos gates de release (Sprints 16, 20, 27, 33, 39 e 42). A
   mensagem de commit pode seguir o padrão indicado pelo proprietário, sem alterar a
   versão.
5. **Relatório.** Depois do push, informe:
   - branch (`newArena`), hash e link do commit, e o PR usado, se houver;
   - comandos e resultados reais dos testes;
   - pendências não executadas, que ficam **pendentes** até o proprietário apresentar
     resultados reais;
   - comandos para baixar e executar localmente (`docs/VALIDACAO_LOCAL.md`).
6. **Avanço.** O status da sprint passa a "AGUARDANDO VALIDAÇÃO". A próxima sprint
   **só começa com a aprovação explícita do proprietário**.

## Princípios permanentes da expansão (2026-12-14)
- **Universo único persistente.** O cidadão da simulação urbana é o mesmo da simulação individual: mesmo `id`, casa, emprego, patrimônio e histórico. Não crie universos, cópias de personagem nem um segundo modelo de cidadão.
- **Causalidade bidirecional.** Decisões administrativas produzem consequências nos cidadãos, e ações individuais produzem consequências familiares, econômicas, sociais, jurídicas e políticas.
- **A câmera não decide resultados.** Câmera, LOD visual, chunk carregado e modo de jogo nunca alteram resultados autoritativos. Simulation LOD e Rendering LOD são separados (`docs/ARQUITETURA_ALVO.md` §4).
- **Persistência seletiva.** Nunca grave movimento, passo, animação, coordenada transitória ou segundo de necessidade. Use eventos, timestamps, checkpoints e reconciliação determinística.
- **Permissão no jogo ≠ permissão técnica.** Ser prefeito ou ditador no jogo não concede acesso administrativo ao banco nem a dados de outros jogadores.
- **Conteúdo abstrato.** Crime, corrupção, golpes e repressão são eventos e indicadores abstratos, sem instruções reproduzíveis no mundo real (`docs/GAME_DESIGN_DOCUMENT.md` §7).
- **Catálogo funcional ≠ catálogo gráfico.** Trocar um modelo 3D nunca altera regras de jogo (`docs/PIPELINE_ASSETS.md`).
- **Referências conceituais** (SimCity, Cities: Skylines II, The Sims, The Crimes) são só inspiração. Nunca copie código, assets, interfaces ou conteúdo proprietário.
- Funcionalidades planejadas **não** devem ser presumidas como implementadas. Os documentos marcam ✅ implementado, 🟡 parcial e 📋 proposto.

## Arquitetura e invariantes
- Preservar Next.js, TypeScript, React, Three.js/R3F, Firebase (até a aprovação da Sprint 00.3, que planeja a migração para Supabase/PostgreSQL sem cutover de produção sem autorização expressa) e a arquitetura de intenções `GameAction` com servidor autoritativo. O front anima, apresenta e solicita; não define dinheiro, moradores, votos, empréstimos ou resultados oficiais.
- Inspecionar `types/city.ts`, `types/game.ts`, `lib/game/server.ts`, `economy.ts`, `clock.ts`, `traffic.ts`, `utilityNetwork.ts`, `buildings.ts`, `grid.ts`, `hooks/useGame.tsx`, componentes de cena/HUD/governança, rotas e persistência antes de mudar contratos. Não assumir que nomes de novos módulos já existem.
- Centralizar avanço temporal no backend, com uma função compartilhada de avanço/derivação usada nas leituras e ações; aplicar mudanças no instante correto, sem cobrar períodos anteriores com políticas novas. Garantir transações, versionamento ou controle de concorrência compatível com Firestore, repetição idempotente, proteção contra payload inválido e autenticação por proprietário. Não depender de aba aberta para eleições ou economia. Preferir reconciliação determinística por eventos/ticks no acesso, sem alegar execução contínua de servidor se não existir. Limitar lotes, histórico e crescimento do documento Firestore; se necessário propor particionamento antes de ultrapassar limites. Evitar chamadas a cada frame.
- Preservar relógio já corrigido: 1 segundo real = 1 minuto no jogo; 24 minutos reais = 1 dia no jogo. Eleições usam tempo real (168 horas), independente do relógio do jogo. Demais periodicidades devem ser explicitadas, consistentes com os contratos atuais e testadas com relógio injetável.
- Migrações retrocompatíveis, idempotentes, com defaults explícitos; preservar IDs, vínculos, coordenadas, saldo, políticas, cidades salvas e seed. Não apagar dados reais. Testar em ambiente isolado/emulador ou fixtures.
- Não duplicar funcionalidades existentes. Novas entidades devem integrar catálogo, tipos, ação, regras, previews, inspeção, render, persistência, custos e migração. Nenhum prédio meramente decorativo se sua função está no escopo.
- Separar estado operacional de capacidade nominal, fechamento manual de interdição por desgaste, aprovação de felicidade, estoque de fluxo, receita de financiamento e previsão de realizado. Não maquiar dados com constantes de UI.
- Configurar coeficientes de balanceamento num local único, com unidades e justificativas. Valores não aprovados são propostas parametrizadas; não transformar suposições em requisitos. Preservar modelos econômicos, ideologias, limites fiscais existentes e regras de importação/exportação até validação explícita de mudança.
- Preservar desempenho: contextos de seleção separados do mundo, cache/indexação de grafos, simulação em ticks, animação imperativa, não recriar Canvas a cada hover. Testar desktop e mobile Safari/Chrome, diferentes dimensões e orientação.
- Antes de fechar cada sprint: executar scripts disponíveis (`pnpm build`, `pnpm lint` se configurado, typecheck e testes existentes; conferir lockfile/package manager). Na baseline `package.json` não declara script de teste e está em 0.1.0 apesar da versão exibida 0.6.0.2; identificar fonte da versão do jogo e infraestrutura de testes sem mascarar erros preexistentes. Seguir o gate de qualidade da Sprint 00: adicionar testes reproduzíveis da regra alterada, executar a suíte acumulada e promover regressões pendentes corrigidas para o gate obrigatório. Não reduzir ou mascarar testes. Atualizar documentação técnica, progresso e changelog; registrar comandos, resultados, cobertura e bloqueios. Se lint indisponível ou ambiente Firebase ausente, registrar claramente. Não usar credenciais reais em fixtures.

## Decisões confirmadas e limites
A Sprint 00 estabelece documentação, testes e baseline, sem mudar a versão ou regras do jogo. As sprints 01–16 integram a versão 0.7.0. As sprints 17–20 integram a 0.8.0. Relevo não deve ser implementado antes do aceite da 0.7.0. Numeração é proposta de organização, não uma alteração de regras. A versão só sobe nos gates de release. Desastres naturais completos, imigração via rodoviária e engarrafamentos avançados ficam como expansão futura; preparar interfaces, sem prometer esses sistemas na 0.7/0.8. O sistema eleitoral é opcional apenas na criação, fixo durante a partida; 5 dias reais de administração, 1 de campanha, 1 de votação, resultado na virada do oitavo. Vitória somente com aprovação estritamente superior a 51%; exatamente 51% não satisfaz. Derrota encerra a partida e exige nova cidade, sem apagar automaticamente dados. A política para ausência de eleitores/candidato, e método preciso de conversão de opinião em voto, exigem validação; ver Sprint 15. A campanha não se estende para dias normais. Parada/ponto sobre o passeio da estrada, garagem para frota, terminal urbano para integração, rodoviária intermunicipal futura. Reciclagem é a alternativa mais cara e eficiente, com impacto direto de poluição nulo na abstração do jogo, sem acumular área de aterro; incineração de resíduos (não cremação funerária) é poluente.

### Decisões adicionais (2026-12-14)
- **Tributação:** alíquotas de 0% a 100% da base de cada imposto (`TAX_RATE_LIMITS`, PR #7). Não alterar os limites de novo sem decisão do proprietário. As consequências de tributação excessiva são planejadas (`docs/GAME_DESIGN_DOCUMENT.md` §4) e não implementadas.
- **Pontes e transporte:** pontes integram a malha viária para todos os veículos e participam das rotas. Sem pontos, terminais ou estações sobre pontes. Linhas atravessam pontes. Paradas ficam em terreno adjacente válido. A ponte não gera cobertura de transporte, e sua manutenção pertence à infraestrutura viária, sem cobrança duplicada (Sprints 06, 07, 12, 18 e 19).
- **Coeficientes da Sprint 01:** mantidos como parâmetros provisórios de balanceamento.
- **Versões:** 0.9.0 = Sprints 21–27; 0.10.0 = 28–33; 0.11.0 = 34–39; 1.0.0 = 40–42. As sprints técnicas 00.3–00.5 pertencem ao ciclo 0.7.0. As sprints 17.1–17.3 e 19.1 pertencem à 0.8.0. A versão só sobe nos gates 16, 20, 27, 33, 39 e 42.
- **Território:** o mapa atual (32 × 32) é o chunk (0,0). A expansão não altera as coordenadas salvas (`docs/EXPANSAO_TERRITORIAL.md`).
- **Desempenho:** continuam valendo as regras de não reduzir qualidade, veículos, distância de renderização ou resolução, de preservar o visual noturno e de não mascarar FPS. P2, P3 e P7 só podem ser implementados com autorização expressa. A Sprint 00.5 apenas os reavalia.

### Aprovação do planejamento (2026-12-14)
O planejamento das 52 sprints foi aprovado com as decisões D-01..D-09 (`docs/ROADMAP.md`). Resumo:
- **Ordem:** Opção A (01 homologada → 02 → 00.3 → 00.4 → 00.5 → 03 …). Na 0.9.0: 21 → 22 → 25 → 23 → 24 → 26 → 27.
- **Offline:** reconciliação financeira limitada a **24 horas reais por período de ausência** (receitas e despesas), sem piso negativo e sem apagar dívidas. Implementação na Sprint 00.4.
- **Coeficientes:** os da Sprint 01 estão aprovados provisoriamente.
- **Supabase:** projeto `polycity-dev` criado. As variáveis aparecem só pelo nome (`.env.example`). Firebase continua ativo até o cutover autorizado.
- **Desgaste offline (D-10):** mesmo limite de 24 horas por período contínuo de ausência para desgaste e deterioração (00.4), preservando o acumulado e sem processamento duplicado. Relógio e dia/noite ficam fora. **KD-06 antecipado da 07 para a 00.4 (D-13)**, integrado ao motor de simulação e à reconciliação temporal. A distribuição vigente dos KDs fica: 02 KD-01; 03 KD-03/12/19; 00.4 KD-06; 13 KD-04.
- **Ambiente (D-11):** Vercel Production é hoje o único ambiente hospedado (desenvolvimento e testes) e já tem as variáveis do Supabase. Nunca pedir nem registrar valores de credenciais.
- **Transição do Supabase (D-14, Sprint 00.3):**
  - desenvolvimento e testes em banco local isolado;
  - nenhum teste destrutivo no banco hospedado;
  - Firebase preservado;
  - sem escritas simultâneas indiscriminadas;
  - fonte autoritativa declarada em cada etapa;
  - sem fallback silencioso para o Firebase após a migração definitiva;
  - credenciais fora de logs, documentação e commits.
  - A separação entre homologação e produção vem antes do lançamento oficial.
  - Seleção do banco por `PERSISTENCE_BACKEND` = `firebase` | `postgresql` (D-16), implementada só na 00.3, com uma única fonte autoritativa por ambiente.
- **Atividade do jogador (D-15):** requisição automática, polling ou reconexão não caracteriza, sozinha, uma nova sessão ativa. Os critérios são definidos na 00.4. O R-09 continua aberto até a correção do KD-06 ser implementada e aprovada.
- **Escopo:** a aprovação **não** homologa sprints implementadas e **não** autoriza migrations, deploy nem início de sprint.

### Homologação e Sprint 02 (2026-12-14)
- **Sprints 00, 00.1 e 01 APROVADAS** pelo proprietário, com ressalvas de validação manual parcial (`docs/ROTEIRO_VALIDACAO_MANUAL.md` §7). A criação de cidade nova não foi executada manualmente.
- **Sprint 02** implementada (dia/noite com fonte única, KD-01 corrigido) e **AGUARDANDO VALIDAÇÃO**. A Sprint 00.3 só começa com autorização expressa.
- KDs abertos: 03 KD-03/12/19; 00.4 KD-06; 13 KD-04 (5 `it.fails`).

### Decisões do prompt 9 (2026-12-14)
- **Sprint 02 aprovada tecnicamente**; correção do KD-01 e janelas graduais mantidas. Sincronização do relógio do navegador com horário autoritativo do servidor → **requisito da Sprint 00.4**. As 5 falhas esperadas continuam preservadas.
- **Sprint 02.1 — DebugTools** autorizada entre a 02 e a 00.3 (roadmap com **53 sprints**). A validação manual da 02 é conjunta com a 02.1.

## Integração com DebugTools (regra permanente, desde a Sprint 02.1)

O DebugTools (F4; `docs/DEBUGTOOLS.md`) é a ferramenta oficial de manipulação, depuração e validação das mecânicas. **Toda sprint**, a partir da 02.1, deve:
1. **Identificar** os novos parâmetros, comandos, entidades e eventos criados ou alterados pela sprint.
2. **Atualizar os registros** em `lib/debug/registry/` (`parameters.ts`, `commands.ts`, `modules.ts` — módulos, eventos, inspetores de entidade e presets) e a versão do registro (`lib/debug/version.ts`).
3. **Adicionar controles funcionais**: cada comando novo precisa de handler real no motor de cenários (`lib/debug/server/engine.ts`), reutilizando as regras do motor do jogo — nunca duplicando nem simulando efeitos.
4. **Desbloquear** as categorias implementadas pela sprint e **manter bloqueadas** as pendentes (com nome, descrição, versão, sprint, dependências e estado). Controle parcial pode ser desbloqueado item a item (`lockedControls`).
5. **Atualizar os contratos JSON** (A: patch de configuração; B: cenário; C: perfil de regressão) quando houver campos novos (`lib/debug/contracts.ts`, `docs/DEBUGTOOLS_CONTRATOS.md`).
6. **Adicionar testes** (registro, autorização, efeito real, integridade, replay) e **documentação** (`docs/DEBUGTOOLS_MODULOS.md`, matriz de módulos).
7. **Demonstrar** no relatório da sprint os controles funcionando (teste automatizado + passo do roteiro manual).

Uma sprint sem nada manipulável pelo DebugTools precisa **justificar** isso no relatório. Nenhuma mecânica é considerada completa sem avaliar a integração. Regras invariáveis:
- controles produzem efeitos reais e verificáveis; funcionalidades futuras ficam **bloqueadas**, nunca simuladas;
- autorização sempre no servidor (`DEBUGTOOLS_ENABLED` + `DEBUGTOOLS_ALLOWED_UIDS`), nunca só no frontend, no F4 ou em `NODE_ENV`;
- comandos autoritativos **nunca** atingem cidades reais de jogadores: só cenários experimentais (`debugSandboxes/`);
- o contrato do KD-06 não muda fora da Sprint 00.4; rebobinar só por snapshot/replay;
- crime, corrupção e golpes continuam como comandos abstratos de simulação;
- exports nunca contêm credenciais, uid ou e-mail; imports nunca executam código e sempre passam por prévia;
- a ferramenta deve continuar válida após a migração para Supabase/PostgreSQL (sem dependência estrutural nova do Firebase).

### Compatibilidade de contratos do DebugTools (regra permanente, decisão do prompt 18 da Sprint 02.1 — opção C)

Os arquivos A, B e C exportados por uma versão do registro **continuam importáveis** pelas versões seguintes, por meio de uma **tabela explícita de compatibilidade** (`lib/debug/compatibility.ts`, `REGISTRY_HISTORY`). Regras obrigatórias:
1. **Toda mudança no registro** (comando, parâmetro, opção ou formato de argumento) **incrementa** `DEBUGTOOLS_REGISTRY_VERSION` (`lib/debug/version.ts`) e acrescenta **uma linha** à tabela, com origem (sprint/prompt), resumo e o que entrou (`addedCommands`, `addedParameters`) ou mudou (`argumentChanges`). A última linha é sempre a versão atual (`CURRENT`); o teste DBG-26 falha se a tabela e o registro divergirem.
2. **Validação por versão**: um arquivo de versão antiga é validado comando a comando, parâmetro a parâmetro e argumento a argumento pelas regras **daquela** versão. Comando ou parâmetro que ainda não existia na versão declarada é **recusado** (o arquivo não pode tê-lo gerado). Um perfil C não pode embutir cenário de versão mais nova que a dele.
3. **Nada é aceito por padrão**: versão ausente, malformada, futura ou fora da tabela é **recusada**. Mudança incompatível (argumento que muda de formato, comando ou parâmetro removido) marca as versões afetadas como `UNSUPPORTED` com motivo — nunca as apaga e nunca as aceita em silêncio — até existir conversão explícita e testada.
4. **Testes obrigatórios a cada nova versão**: um arquivo **real** de cada formato exportado pelo build da nova versão entra em `tests/fixtures/debugtools/registry-<versão>.json` (gerado pelo próprio exportador, nunca escrito à mão) e passa a ser coberto pelos testes de importação e replay (DBG-27 e DBG-I-47..49); os arquivos das versões anteriores continuam lá e continuam passando.
5. Importar arquivo de versão anterior gera **aviso** visível na prévia (não erro); a versão do arquivo e as regras aplicadas aparecem na mensagem.
6. Replay infiel nunca é exportado em silêncio: se operações saírem do registro de replay (limite `MAX_COMMAND_LOG`), o cenário avisa no histórico e a exportação B/C é recusada.

### Funcionalidade com local único no DebugTools (regra permanente, correção definitiva das redundâncias da Sprint 02.1)

Cada funcionalidade do DebugTools tem **um único local principal** na interface. A fonte única desse posicionamento é `components/debug/organization.ts`, e a matriz completa está em `docs/DEBUGTOOLS_MODULOS.md` (§0). Regras obrigatórias para toda sprint que mexer no F4:
1. **Comando**: aparece só no módulo dono (`CommandDef.moduleId`), uma única vez, como formulário, controle de painel (presets, snapshots, importar) ou ação do rodapé (desfazer/refazer). Nunca é listado por outro módulo (`ModuleDef.commands`) nem replicado em favoritos, busca ou inspetor.
2. **Equivalentes**: dois controles com o mesmo efeito no motor (ex.: `time.step` ≡ `time.advance`; os eventos "Choque orçamentário", "Onda migratória" e "Êxodo" ≡ ajustar saldo, população sintética e remover famílias) mantêm **um** controle. O comando oculto continua no registro, aceito pelo servidor para replay e presets, e a busca leva ao equivalente. Remover do registro exigiria nova versão (regra de compatibilidade acima).
3. **Parâmetro**: exibido só na tabela do módulo dono. Só o balanceamento é editável (Substituir parâmetro e patch A).
4. **Entidade**: cada módulo mostra no máximo o seletor da **própria** entidade (População → cidadãos; Construções → construções; Vias e manutenção → vias; Bairros → bairros; Chunks → só quando implementados). Não pode haver inspetor genérico com abas de outras entidades nem comandos de outro domínio no inspetor.
5. **Entidade selecionada**: comandos ligados a ela (`ENTITY_BINDINGS`) a usam automaticamente, sem digitar identificador. Seleção inválida para o comando (ex.: cidadão com residência inexistente) desabilita o comando com o motivo.
6. **Atalhos**: busca e favoritos **navegam** até o controle original e o destacam. Nunca renderizam cópia do formulário.
7. **Indicadores e ações**: valores (horário simulado, caixa, registro de replay) e ações de janela (desfazer, refazer, exportar, histórico, console) aparecem uma única vez.
8. **Bloqueados**: controles futuros ficam no módulo bloqueado da sprint responsável. `lockedControls` de módulo ativo não repete módulo bloqueado nem outro módulo, e nenhuma funcionalidade inexistente tem controle ativo.
9. **Testes**: DBG-30..37 (`tests/unit/debugtools-organization.test.ts`) e UI-52..58 (`tests/unit/components/debugtools-organization.dom.test.tsx`) devem continuar passando. Funcionalidade nova entra em `organization.ts` e na matriz §0 na mesma entrega.

Reutilizar um componente internamente (ex.: `CommandForm`, `ParametersTable`) **não** é redundância de interface. Redundância é o mesmo controle ou informação visível em dois lugares.

## Integridade referencial em operações sobre entidades (regra permanente, correção do KD-22 na Sprint 02.1)

Toda ação que **remove, move, fecha, substitui ou transforma** uma entidade deve tratar, na **mesma operação atômica**, todas as entidades que a referenciam. Nenhuma operação aceita pode deixar referência para entidade inexistente. Regras obrigatórias:
1. **Mapear as referências antes de implementar.** Hoje existem: cidadão → residência (`homeBuildingId`) e cidadão → local de trabalho (`workplaceBuildingId`); viagens e veículos → cidadão e construção (`lib/game/trafficController.ts`); reservas e caches derivados (rotas, redes, orçamento). Toda entidade nova declara as próprias referências e o que acontece com elas quando o alvo some.
2. **Reutilizar a regra existente, sem duplicar.** Remoção de moradores segue `lib/game/residents.ts` (`removeResidentsOf`, a mesma regra do VACATE); vagas, por `assignCitizensToWorkplaces`. O DEMOLISH de residência usa exatamente essa regra.
3. **Atomicidade.** A entidade e os dependentes mudam no mesmo commit (uma transação ou uma escrita do documento). Falha de persistência não deixa estado parcial. Cada nova operação tem teste de falha de commit.
4. **Mesmo motor na cidade oficial e nos cenários.** Os cenários do DebugTools usam `applyActionToCityDoc`. Nenhuma correção pode valer só num dos dois.
5. **A integridade continua detectando.** `lib/debug/invariants.ts` (`referentialIntegrity`) não pode ser enfraquecida para esconder dado ruim. HOME não é prova de residência válida.
6. **Dados legados não são apagados silenciosamente.** Registros inconsistentes em saves existentes só são corrigidos por operação administrativa explícita e por save, com dry-run, identificação do save, backup integral, lista autorizada, transação com controle de concorrência, idempotência, auditoria e recuperação. Exemplo: `lib/admin/orphanReconciliation.ts` e `docs/RECONCILIACAO_KD22.md`. Nunca limpar globalmente.
7. **Testes obrigatórios por operação:** entidade vazia e ocupada, vários dependentes, dependentes de outras entidades preservados, liberação de recursos (empregos, vagas), cancelamento de viagens, cenário × oficial, falha de persistência e ciclos sucessivos com `checkIntegrity` íntegro (modelo: CID-I-30..40).
8. **Migração para PostgreSQL (Sprint 00.3):** referências viram chaves estrangeiras com comportamento de remoção explícito, coerente com estas regras. A regra de negócio continua no serviço, para valer igual em qualquer persistência.

## Responsividade e compatibilidade de navegadores (regra permanente, diretriz do proprietário de 2026-12-15)

O iPhone 12 Pro **nunca foi requisito** do PolyCity: foi usado só como referência de dimensões no modo responsivo do navegador durante uma validação manual. Regras obrigatórias:
1. **Nenhuma interface direcionada a modelo específico de dispositivo.** Layout, HUD, controles e breakpoints se baseiam em faixas genéricas de viewport, orientação, densidade de pixels e capacidade de entrada (toque, mouse, teclado), nunca em nome ou preset de aparelho. Proibido detectar modelo por user agent para alterar a interface.
2. **Testes de responsividade usam viewports genéricas**, cobrindo smartphones pequenos, médios e grandes, tablets, notebooks e desktops, cada um em **retrato e paisagem** quando a orientação se aplica. Matriz mínima de referência (CSS px, largura × altura): smartphones 320×568, 360×740, 390×844, 430×932; tablets 768×1024, 820×1180, 1024×1366; notebooks 1280×800, 1366×768, 1440×900; desktops 1920×1080, 2560×1440, além das orientações invertidas de smartphones e tablets. Os valores são **amostras de faixas**, não aparelhos. Projetos e testes se nomeiam pela faixa e orientação (ex.: `phone-sm-portrait`, `tablet-landscape`, `desktop-lg`), nunca pelo aparelho.
3. **Compatibilidade entre motores é separada de responsividade.** Testes de motor (Chromium, WebKit, Firefox/Gecko quando disponível) verificam se a aplicação funciona em cada engine, normalmente em uma viewport padrão; testes de responsividade verificam o layout nas faixas de viewport, normalmente em um único motor. Um não substitui o outro, e os resultados são registrados em linhas separadas. WebKit automatizado continua **≠ Safari em dispositivo real**.
4. **Falha de infraestrutura** (ex.: instalação de navegador na CI) é registrada como pendência de infraestrutura, sem alterar código para contorná-la.
5. **Dívida existente**: os projetos Playwright `chromium-iphone12pro-portrait`, `chromium-iphone12pro-landscape` e `webkit-iphone12pro`, os scripts `test:e2e`/`test:e2e:webkit`, o job de CI "E2E smoke (WebKit / iPhone 12 Pro)" e o passo 3.9 do roteiro manual ainda usam o preset do iPhone 12 Pro. A migração para a matriz genérica e a separação motor × responsividade estão planejadas na **Sprint 05**. Até lá permanecem como estão; nenhuma sprint deve acrescentar novas referências a modelos de aparelho.

## Modo de entrega
Os arquivos em `docs/sprints/` são prompts operacionais, não código implementado. Mantenha `docs/PROGRESSO.md` com status, hash, testes e pendências e `docs/CHANGELOG.md` com alterações verificadas. Leia `ROADMAP.md` para dependências, incluindo a distribuição dos defeitos conhecidos (KD) por sprint. Ao final, integre em `newArena` conforme "Fluxo de branches" e "Encerramento de sprint". Não iniciar outra sprint sem aprovação.
