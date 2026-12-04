# PolyCity — Prompt mestre de desenvolvimento
**Baseline informada:** 0.6.0.2 | **Metas:** 0.7.0 (simulação e governança), 0.8.0 (relevo).  
**Repositório:** https://github.com/enricomalta/PolyCity  
**Referência de código inspecionada:** `6e7936e3d6726aabb32afbb6e7991d10c589a3d5`. Validar HEAD antes de modificar qualquer arquivo.

## Ordem de execução e contrato com o Arena
Atue como engenheiro responsável pela manutenção de um jogo existente, não pela criação de outro projeto. Leia este documento em `docs/PROMPT_MESTRE.md`, `docs/ROADMAP.md`, os documentos técnicos pertinentes em `docs/` e apenas o arquivo da sprint autorizada em `docs/sprints/`. A Sprint 00 é obrigatória antes da Sprint 01. Execute uma sprint por vez. Não avance automaticamente e não altere a produção. Toda implementação se destina à branch oficial `newArena` (seção "Fluxo de branches"); commit e push seguem a seção "Encerramento de sprint: commit e push" abaixo; merge na `main`, deploy e publicação de regras do Firebase continuam exigindo autorização expressa. Antes de editar, informe o estado do git, arquivos relevantes, diagnóstico reproduzível, plano, riscos e dependências. Preserve mudanças locais e não reverta trabalho alheio. Ao terminar, apresente diff/resumo, comandos e resultados reais de testes, limitações, roteiro de validação manual e alterações de schema. Ao final da sprint, com os testes automatizados aprovados, integre o trabalho em `newArena` (commit e push), conforme as seções abaixo. Aguarde aprovação explícita antes de iniciar a próxima sprint. Se o limite de contexto se aproximar, deixe checkpoint escrito. Não alegue que testou o que não executou.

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
4. **Versão.** A versão do jogo só muda nos gates de release (Sprints 16 e 20). A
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

## Arquitetura e invariantes
- Preservar Next.js, TypeScript, React, Three.js/R3F, Firebase e a arquitetura de intenções `GameAction` com servidor autoritativo. O front anima, apresenta e solicita; não define dinheiro, moradores, votos, empréstimos ou resultados oficiais.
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

## Modo de entrega
Os arquivos em `docs/sprints/` são prompts operacionais, não código implementado. Mantenha `docs/PROGRESSO.md` com status, hash, testes e pendências e `docs/CHANGELOG.md` com alterações verificadas. Leia `ROADMAP.md` para dependências, incluindo a distribuição dos defeitos conhecidos (KD) por sprint. Ao final, integre em `newArena` conforme "Fluxo de branches" e "Encerramento de sprint". Não iniciar outra sprint sem aprovação.
