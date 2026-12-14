# Sprint 00 — Documentação, infraestrutura de testes e baseline

**Baseline:** 0.6.0.2 | **Destino:** preparação para 0.7.0 | **Status:** **APROVADA** (proprietário, 2026-12-14, com ressalvas: validação manual parcial, `docs/ROTEIRO_VALIDACAO_MANUAL.md` §7) | **Dependências:** nenhuma sprint de gameplay.

## Prompt ao Arena
Leia `docs/PROMPT_MESTRE.md`, `docs/ROADMAP.md` e este arquivo. Execute somente a Sprint 00. Inspecione o repositório inteiro, os contratos e os scripts reais antes de editar. O snapshot de referência do planejamento é `6e7936e3d6726aabb32afbb6e7991d10c589a3d5`; compare com HEAD, preserve mudanças locais e não faça commit, push ou deploy sem autorização. Não execute as sprints 01–20 nesta etapa.

## 1. Objetivo e escopo
Estabelecer documentação técnica do sistema existente, testes automatizados reproduzíveis e um gate de qualidade para todas as futuras sprints. Não corrigir ou rebalancear a economia, não implementar serviços, relevo, eleições ou outras funcionalidades futuras. Não reescrever a arquitetura para acomodar testes. Refatoração mínima para injetar tempo, RNG ou dependências somente quando necessária, com evidência de equivalência de comportamento e diff explícito. Se houver erro preexistente que impeça build/teste, documentar e separar uma correção técnica mínima para aprovação; não mascarar com exclusão de arquivos, `any`, mocks do objeto sob teste ou desativação de regras.

## 2. Inventário e diagnóstico inicial
- Registrar hash HEAD, branch, versão exibida, versão do package.json, gerenciador/lockfile, versões de Node e dependências, estrutura de pastas e scripts. Não confundir a versão 0.1.0 do manifesto observado com 0.6.0.2 informada pelo jogador.
- Localizar testes/configurações que eventualmente já existam. O package.json inspecionado declarava dev, build, start e lint, sem script de teste; isso por si só não demonstra ausência de todos os testes no HEAD atual.
- Executar e registrar build, typecheck e lint disponíveis antes das alterações, com códigos de saída e erros. Não usar credenciais de produção; identificar requisitos de ambiente para build.
- Mapear fluxo UI → hooks → serviço/rota autenticada → servidor → persistência → resposta; regras de construção, simulação, relógio, orçamento, moradores, redes, vias e demarcação. Verificar regras Firestore, autenticação e isolamento de proprietários, limites de documentos e concorrência. Identificar pontos críticos, sem declarar como comprovadas hipóteses de bug.

## 3. Documentação a criar dentro de docs/
Criar ou atualizar os documentos abaixo com base no código real, apontando caminhos e símbolos, diagramas Mermaid quando úteis e distinguindo implementado, incompleto, defeito conhecido e planejado. Não inventar endpoints, coleções ou módulos. Os prompts de sprint são planejamento, não documentação de código já entregue.

| Arquivo | Conteúdo obrigatório |
|---|---|
| `docs/ARQUITETURA.md` | Stack, camadas, responsabilidades, árvore de diretórios, fluxo de ações, fronteira cliente/servidor, estado e renderização, dependências e riscos. |
| `docs/MODELO_DE_DADOS.md` | Tipos City/CityState/Citizen/Building/Tile/CityPolicy, campos, unidades, estados válidos, IDs, relações, persistência, defaults, migrações e limites. |
| `docs/SIMULACAO.md` | Fórmulas atuais e unidades de economia, tempo/ticks, dia/noite, população, trabalho, tráfego, redes, serviços, manutenção, diferenças entre comportamento observado e desejado. |
| `docs/API_E_SEGURANCA.md` | Rotas reais, métodos, payloads, respostas, autenticação, autorização, validação e regras de escrita/concorrência; riscos separados de garantias existentes. |
| `docs/TESTES.md` | Estratégia, comandos, estrutura, fixtures, emulador, ambiente isolado, convenções, cobertura inicial e critérios para novas sprints. |
| `docs/BASELINE_0.6.0.2.md` | Hash, ambiente, resultados brutos de build/lint/typecheck/testes, matriz de regressões, problemas conhecidos e evidências. |
| `docs/PROGRESSO.md` | Sprint, status (pendente/em execução/aguardando validação/aprovada), hashes, evidências, bloqueios e decisões; atualizar após cada sprint. |
| `docs/CHANGELOG.md` | Histórico conhecido, com datas somente quando verificáveis; entradas por sprint e release. |

Criar índice de documentação no `README.md` da raiz ou integrar ao existente sem apagar conteúdo útil. Documentar instalação local, env vars apenas por nome/exemplo fictício e como iniciar jogo e testes. Não é necessário recriar `docs/LEIA_ME.md` do pacote. Não registrar segredos, tokens ou dados pessoais reais. Atualizar documentação afetada em cada sprint, sem substituir requisitos aprovados silenciosamente.

## 4. Infraestrutura de testes
Proposta técnica: Vitest para TypeScript (unidades e integração), React Testing Library para componentes/HUD em DOM simulado quando pertinente, Playwright para navegador/E2E e Firebase Emulator Suite para persistência/autenticação. Verificar compatibilidade com dependências, Node e lockfile do HEAD; reutilizar ferramentas equivalentes já existentes se houver, justificando. Não instalar versões arbitrárias nem migrar o framework. Manter configurações enxutas e atualizar lockfile do gerenciador vigente.

Organização proposta: `tests/unit/`, `tests/integration/`, `tests/e2e/`, `tests/fixtures/` (ou estrutura existente documentada). Criar scripts equivalentes a `test`, `test:watch`, `test:unit`, `test:integration`, `test:e2e`, `test:coverage`, `typecheck` e `test:ci`; documentar exatamente o que cada um executa. Preservar `dev`, `build`, `start` e `lint`. `test:ci` deve falhar com código não zero se qualquer etapa incluída falhar; integração/E2E que dependam de serviços devem ter um comando CI explícito e pré-requisitos reproduzíveis. Configurar runner sem watch para CI.

- Fixtures sintéticas: cidade vazia, inicial, família e residência, comércio, vias conectadas/desconectadas, componentes de água/energia, políticas e save legado; IDs/seed fixos; clock/RNG controláveis; nenhum `sleep` real para simular dias.
- Emulador: projeto `demo-*` ou equivalente isolado, endpoints locais explícitos e guarda que aborta testes se host/projectId não forem de teste. Separar testes de regras Firestore via SDK cliente de testes do servidor Admin SDK (que ignora regras); exercitar autorização do backend. Nunca limpar banco de produção ou conectar E2E a deploy real.
- Testar lógica pura sem React/WebGL. Usar mocks nas fronteiras externas, não substituir a lógica que se pretende verificar. Não comparar screenshots 3D pixel a pixel como única prova; validar cálculos, estados, eventos e smoke real, mantendo validação visual/manual.
- Proposta: CI em GitHub Actions para PR/push de desenvolvimento (sem deploy), respeitando workflows existentes: instalação congelada, typecheck, lint, unit, integração com emulador, build e E2E smoke com navegador. Se integração/E2E exigir jobs separados, explicitar gate final. Sem secrets de produção. Não alterar proteção de branches ou publicar workflow remotamente sem autorização.

## 5. Matriz de testes da baseline (comportamento atual, não o futuro)
Cada grupo abaixo deve ter pelo menos casos representativos automatizados quando o código/ambiente permitir. Para cada caso registrar ID, cenário, regra, teste/caminho, resultado atual e eventual sprint responsável. Não fixar bugs como contrato desejado. Caso a regra desejada ainda falhe, reproduzir com teste identificado como defeito conhecido e evidência de falha; executar separadamente em suite de regressões pendentes ou mecanismo explícito de expected-failure, nunca oculto. Um defeito inesperado deve falhar a suíte normal. Ao corrigir o defeito na sprint respectiva, promover o teste ao gate obrigatório.

| Área | Casos prioritários |
|---|---|
| Relógio e tempo | 1 segundo real = 1 minuto no jogo, virada de hora/dia, transição dia/noite conforme configuração real, recarga e elapsed offline; distinguir timestamp real e tempo simulado. |
| Economia | Alíquota zero, monotonicidade para mesma base, identidade receita−despesa, ticks no limite temporal, repetição GET/ação, comparação gabinete/servidor; reproduzir $51/$500 e diferenças se existirem, sem aceitar a fórmula defeituosa como regra futura. |
| Grid e construção | Coordenadas válidas, borda, água/rocha, ocupação, sobreposição legítima de redes em vias, custo debitado uma vez, rejeição sem débito, demolição e preservação de vínculos. |
| Vias e pontes | BFS, entrada na borda, caminhos válidos e inexistentes, trechos fechados, manutenção atual e regras de conectividade; casos geométricos/visuais documentados. |
| Água/energia | Rede isolada, fonte local, conexão à borda, redes separadas, remoção de trecho, excedente exportável; não confundir conectividade com capacidade. |
| Cidadãos e tráfego | Ocupação válida, falta de água/energia no servidor, spawn indevido como regressão pendente, residência ocupada/fechada, desocupação, ausência de duplicação, ida/volta ao trabalho, vínculos e capacidade de vagas. |
| Política e serviços | Normalização, faixas 0–3 e alíquotas 0–50, índices atuais, opinion e campos obrigatórios; registrar inconsistências conhecidas sem implementar degradação nova. |
| API/persistência | Usuário ausente ou inválido, isolamento A/B, ações malformadas, acesso sem autorização, reload preserva dados, save legado, duas chamadas concorrentes; testar rejeição e estado persistido. |
| UI e navegador | Abrir/criar cidade em fixture, HUD carrega, construir/selecionar, abrir gabinete, primeiro clique de zoneamento (regressão pendente se confirmado), mobile portrait/landscape, controles existentes e ausência de erros inesperados. |

E2E mínimo: iniciar ambiente isolado, autenticar usuário de teste pelo fluxo suportado, criar/carregar cidade e navegar entre mapa e governança; validar estado após recarga. Usar Chromium e, quando viável, WebKit para smoke responsivo. Emulação de iPhone 12 Pro é referência, não substitui Safari em dispositivo real; testar outras larguras e registrar limitações de WebGL/runner. Não exigir que bugs planejados para as sprints 01–06 estejam corrigidos na 00.

## 6. Gate permanente para as Sprints 01–20
- Antes de editar: rodar baseline pertinente, escrever teste que reproduz o defeito ou descreve a nova regra, registrar falha inicial esperada quando aplicável.
- Implementar a menor mudança coerente e executar o teste novo, todas as regressões anteriores, typecheck, lint e build. Executar integração e E2E dos fluxos afetados e smoke de release; CI deve ter gate completo reproduzível.
- Não remover, enfraquecer ou tornar opcionais testes anteriores para obter verde. Se o requisito aprovado mudar um contrato, atualizar o teste com justificativa e rastreabilidade.
- Gerar relatório de cobertura por arquivo/ramo, identificar módulos críticos e estabelecer baseline. Não impor 80%/100% arbitrários agora; propor metas graduais após medir, com foco em dinheiro, persistência, tempo, autorização e conectividade. Cobertura não substitui assertivas de comportamento. Não reduzir cobertura por alteração injustificada; registrar exceções.
- Documentar alterações de schema, APIs, regras e comandos, atualizar `PROGRESSO.md`, `CHANGELOG.md` e documentos afetados. Nenhuma sprint aprovada apenas porque a compilação passou: teste manual humano permanece obrigatório.
- Releases 0.7.0 e 0.8.0 só após gates e validação humana. Não subir versão nesta Sprint 00.

## 7. Critérios de aceite
1. Inventário real, documentação criada e coerente com o código; nenhuma feature futura descrita como pronta.
2. Scripts e testes reproduzíveis em checkout limpo com dependências documentadas; runner falha de propósito diante de uma assertiva incorreta (demonstrar sem deixar teste artificial quebrado).
3. Baseline verde para invariantes válidos, lista explícita de falhas preexistentes com evidências e sprint de destino. Nenhuma falha nova não explicada. Se build/typecheck/lint não puderem ficar verdes sem sair do escopo, registrar bloqueio e solicitar decisão antes da Sprint 01.
4. Emulador e fixtures não escrevem em produção; testes de isolamento e concorrência realizados ou bloqueios claramente relatados.
5. Smoke E2E e cobertura executados de fato ou limitações de ambiente justificadas com roteiro reproduzível. Não declarar execução de etapa que não rodou; não considerar gate completo se etapas obrigatórias faltarem.
6. Diff restrito a docs, testes, configs, scripts e eventuais seams mínimos justificados. Comportamento e versão do jogo preservados. Aprovação humana antes de commit, push, deploy ou Sprint 01.

## 8. Relatório final obrigatório
Informe HEAD inicial/final, arquivos criados/alterados, dependências e motivos, comandos e códigos de saída, contagem de testes aprovados/falhos/ignorados/esperadamente falhos, cobertura real (linhas e branches), problemas preexistentes e respectivas sprints, riscos de regressão e passos manuais para instalar e executar. Liste o que não foi possível testar. Entregue matriz de rastreabilidade e estado do git. Pare em `AGUARDANDO VALIDACAO`.
