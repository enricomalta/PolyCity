# Sprint 00.4 — Motor de simulação e persistência inteligente

**Destino:** técnica (ciclo 0.7.0) | **Pré-requisito:** Sprint 00.3 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Extrair um motor de simulação determinístico no backend, que avance o estado entre dois instantes por eventos agendados, com checkpoints, Simulation LOD e persistência seletiva. O motor deve garantir que a simulação lógica não depende da renderização nem da aba aberta.

## 2. Escopo
- Função `advance(estado, de, até, eventos, seed)` que generaliza `applyPendingBudget`/`applyBudgetTicks` e o relógio.
- Agendador de eventos (próximo vencimento) e checkpoints periódicos.
- Simulation LOD S0/S1/S2 com conservação de totais (`docs/ARQUITETURA_ALVO.md` §4).
- Dirty tracking e gravação em lote.
- AR-01: ocupação (`OCCUPY`) e transições de trabalho passam a ser decididas pelo servidor; o cliente só anima (as regras da Sprint 03 continuam lá, e esta sprint preserva o comportamento observável atual).
- **Limite financeiro offline aprovado (D-03):** a reconciliação de receitas e despesas fica limitada a 24 horas reais por período de ausência do jogador, sem piso negativo e sem perdão de dívida. O contrato está em `docs/sprints/SPRINT_01.md` §10: definição de ausência, marcador de atividade, descarte do excedente e escopo só financeiro. 
- **Limite de desgaste offline aprovado (D-10):** o desgaste das vias (`maintenance.wear`, hoje 2 pontos por dia real) e qualquer deterioração de infraestrutura seguem o **mesmo limite de 24 horas reais por período contínuo de ausência**. Uma ausência longa soma no máximo 2 pontos com a taxa padrão.
  - O desgaste acumulado antes é preservado, sem reset e sem reparo implícito.
  - Relógio global e ciclo dia/noite **não** mudam.
  - **Sem processamento duplicado:** recarregar, reconectar ou abrir várias abas não pode aplicar o mesmo intervalo duas vezes. Para isso, o desgaste precisa de uma âncora própria, idempotente e transacional (por exemplo `lastWearAt`), separada do `lastTickAt` do orçamento.
  - ⏳ **Dependência KD-06** (desgaste depende do padrão de acesso; Sprint 07): a âncora idempotente é, na prática, a correção do KD-06. O proprietário decide se o KD-06 é antecipado para esta sprint (recomendado) ou se fica na 07. Sem autorização, o KD-06 não é corrigido aqui (risco R-09).

## 3. Fora do escopo
- Novas mecânicas (necessidades, crimes, serviços operacionais).
- Correção do KD-06 (desgaste de vias, Sprint 07) e do KD-03 (Sprint 03), salvo autorização.
- Alterar fórmulas e coeficientes da Sprint 01.
- Scheduler contínuo pago sem decisão do proprietário.

## 4. Dependências
- 00.3 (repositório e transações).
- Sprint 01 (orçamento e ticks centralizados).
- Sprint 02 recomendada antes (relógio corrigido, KD-01).

## 5. Requisitos funcionais
- Particionar o tempo em várias leituras dá o mesmo estado que uma leitura única (generaliza ECO-13), para intervalos de até 24 h. Acima disso vale o limite financeiro D-03.
- Um GET sem eventos vencidos não grava nada.
- A população e o emprego evoluem com a aba fechada, por reconciliação no próximo acesso, sem depender de animação.
- Mudar o LOD de um cidadão conserva a renda, o consumo e a população totais.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Determinismo com seed explícita, sem `Math.random()` não semeado no caminho autoritativo.
- Limite de eventos processados por requisição, com continuação idempotente para períodos offline longos.
- Métricas de tempo do `advance` por cenário (S/M/L).

## 7. Contratos
- `SimulationEngine.advance()`, `ScheduledEvent { at, kind, ref }`, `Checkpoint { cityId, at, version }`.
- Cliente: recebe intenções de animação do servidor (`pendingTrips`) em vez de decidir ocupação.

## 8. Tarefas
1. Mapear todos os pontos de avanço temporal (`server.ts`, `economy.ts`, `clock.ts`, desgaste no GET).
2. Implementar o motor reproduzindo exatamente o orçamento atual (ECO-S-06 idêntico).
3. Transferir `OCCUPY`/`ARRIVE_*` para decisão no servidor mantendo o comportamento do jogador.
4. Implementar dirty tracking e lotes no repositório.
5. Medir e documentar; implementar o limite financeiro offline aprovado (D-03) e registrar os números antes × depois.

## 9. Riscos
- Mudança involuntária de regras ao extrair o motor
- Períodos offline longos estouram o tempo da requisição
- Cliente e servidor dessincronizados na animação

## 10. Estratégias de mitigação
- **Mudança involuntária de regras ao extrair o motor** → testes de paridade com a tabela ECO-S e cenários offline
- **Períodos offline longos estouram o tempo da requisição** → lote máximo por requisição + continuação
- **Cliente e servidor dessincronizados na animação** → o servidor publica intenções; o cliente tolera atraso

## 11. Testes
- Propriedade: partições aleatórias de intervalos de até 24 h dão o mesmo estado (fast-check ou loop de seeds). Acima de 24 h, o limite D-03 quebra a invariância de propósito.
- Offline de 1 h e 24 h reais: resultado financeiro igual ao online (paridade).
- Offline de 25 h, 7 dias e 30 dias reais: lançamentos financeiros exatamente iguais aos de 24 h (D-03). O caixa negativo é preservado, sem piso e sem perdão.
- O agendador rodando várias vezes durante uma ausência não multiplica o limite (conta por ausência do jogador).
- Repetir a reconciliação após uma ausência longa não gera recobrança (idempotência).
- Desgaste (D-10): ausências de 25 h, 7 dias e 30 dias produzem o mesmo acréscimo que 24 h. O desgaste anterior é preservado. Relógio e dia/noite seguem a regra atual.
- Desgaste sem duplicação: GETs repetidos, reconexão e duas abas concorrentes (transação) aplicam cada intervalo uma única vez (OFF-04, OFF-05).
- Ocupação sem cliente: integração chama só o GET depois de T e confirma a população.
- Regressão: ECO-*, ECO-I-*, ECO-S-* e POL-I-* inalterados.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Orçamento e caixa idênticos aos da Sprint 01 em todos os cenários.
- Simulação avança sem a aba aberta.
- Nenhuma escrita em GET sem evento vencido.

## 13. Validação manual
1. Abrir a cidade, fechar a aba por 10 min e reabrir. Esperado: caixa e população reconciliados, iguais aos de quem ficou com a aba aberta.
2. Comparar duas abas, uma aberta e outra que só recarrega. Esperado: mesmo estado.

## 14. Entregáveis
- Relatório de paridade e implementação do limite offline aprovado (D-03), com a tabela antes × depois para ausências de 1 h, 24 h, 7 dias e 30 dias.
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/ARQUITETURA_ALVO.md`, `docs/PLANO_ESCALABILIDADE.md`, `docs/SIMULACAO.md`
