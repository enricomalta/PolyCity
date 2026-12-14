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
- **KD-06 — antecipado da Sprint 07 para esta sprint (D-13, 2026-12-14).** Defeito atual: o desgaste das vias só é aplicado no GET e usa como âncora o `lastTickAt` do orçamento, que as ações também avançam. Com uma ação no dia 10, a via desgasta 20 pontos no dia 20; sem ela, 40. O resto (< 30 s) é recontado a cada leitura. A correção integra o motor de simulação e a reconciliação temporal e precisa garantir:

  | # | Garantia | Como verificar |
  |---|---|---|
  | G-1 | **Desgaste proporcional ao tempo efetivamente processado** (`Δwear = tempo processado × degradationRate`), sem perda nem recontagem de intervalos | unitário + integração |
  | G-2 | **Checkpoint temporal autoritativo** do desgaste (por exemplo `lastWearAt`, ou checkpoint do motor), separado do `lastTickAt` do orçamento e gravado na mesma transação | integração |
  | G-3 | **Idempotência:** reprocessar o mesmo instante não muda o estado | unitário |
  | G-4 | **Sem processamento duplicado:** GET, ação, reconexão e retry aplicam cada intervalo uma única vez | integração |
  | G-5 | **Consistência entre várias abas:** leituras e ações concorrentes (transação) produzem o mesmo desgaste de um acesso único | concorrência (CON-I) + emulador |
  | G-6 | **Consistência após recarregamento:** recarregar não soma desgaste extra | integração + manual |
  | G-7 | **Limite de 24 horas reais por período contínuo de ausência** (D-10); o tempo excedente é descartado e o checkpoint avança | integração |
  | G-8 | **Preservação do desgaste acumulado** antes da correção e da migração (sem reset nem reparo implícito; status `CLOSED` continua terminal até o reparo da 07) | migração + integração |
  | G-9 | **Independência entre renderização e simulação:** o cliente não envia desgaste, e câmera, chunk carregado ou aba aberta não alteram o resultado | integração + revisão |

  - Ações também processam o desgaste pendente (hoje só o GET processa). Relógio global e ciclo dia/noite ficam fora do limite.
  - Migração do save: o checkpoint inicial do desgaste é derivado de forma conservadora (por exemplo, do `lastTickAt` existente no momento da migração), sem aplicar retroativamente mais de 24 horas e sem alterar o `wear` salvo.
  - A fórmula de desgaste (2 pontos por dia real com a taxa padrão) e os limiares (55 IRREGULAR, 85 CLOSED) **não mudam**. O reparo de vias continua na Sprint 07.

## 3. Fora do escopo
- Novas mecânicas (necessidades, crimes, serviços operacionais).
- Correção do KD-03 (Sprint 03).
- Reparo de vias e operação dos serviços (Sprint 07). O KD-06 **está** no escopo desta sprint (D-13).
- Alterar fórmulas e coeficientes da Sprint 01.
- Scheduler contínuo pago sem decisão do proprietário.

## 4. Dependências
- 00.3 (repositório e transações).
- Sprint 01 (orçamento e ticks centralizados).
- Sprint 02 concluída antes (Opção A aprovada, D-01; relógio corrigido, KD-01).
- Sprint 00.1 (transações) para a garantia G-5.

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
1. Mapear todos os pontos de avanço temporal (`server.ts`, `economy.ts`, `clock.ts`, desgaste no GET, comentário KD-06 em `server.ts`).
2. Implementar o motor reproduzindo exatamente o orçamento atual (ECO-S-06 idêntico).
3. Transferir `OCCUPY`/`ARRIVE_*` para decisão no servidor mantendo o comportamento do jogador.
4. Implementar dirty tracking e lotes no repositório.
5. Medir e documentar; implementar o limite financeiro offline aprovado (D-03) e registrar os números antes × depois.
6. Definir os critérios de atividade do jogador (D-15) e a contabilidade da ausência.
7. Corrigir o KD-06 no motor (G-1..G-9), com o limite de desgaste D-10, e só então promover o teste de falha esperada, conforme o §11 (R-a..R-f).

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
- **Promoção do KD-06 (somente depois da correção efetiva; o `it.fails` e suas asserções não mudam antes disso).** O rótulo do `describe` já cita a "Sprint 00.4" (atualização descritiva autorizada em 2026-12-14).
  - O par atual compara "só GET no dia 20" com "ação no dia 10 + GET no dia 20". Essas são **sequências de atividade diferentes**: a ação do jogador no dia 10 encerra um período de ausência e abre outro. Com a D-10, o primeiro cenário processa 24 h (2 pontos) e o segundo processa 2 × 24 h (4 pontos). A expectativa literal "mesmo desgaste independentemente dos acessos" contradiz a D-10.
  - Por isso, a promoção é uma **mudança de contrato aprovada** (`docs/TESTES.md` §8, item 5), e não um enfraquecimento. A reformulação aprovada pelo proprietário (D-15) deve verificar:

    | # | Verificação | ID proposto |
    |---|---|---|
    | R-a | **Ausência de processamento duplicado:** cada intervalo é aplicado uma única vez (GET, ação, retry, reconexão) | OFF-05 |
    | R-b | **Equivalência entre frequências de requisição:** para a **mesma sequência de atividade e ausência**, o resultado é igual com 1, N ou nenhuma requisição automática intermediária (polling, `SYNC_TIME_STAGE`, reconexão) | OFF-06 |
    | R-c | **Limite de 24 h por período contínuo de ausência**, acumulado entre várias reconciliações da mesma ausência | OFF-04 / OFF-07 |
    | R-d | **Preservação do desgaste acumulado** antes da correção e da migração | OFF-04 |
    | R-e | **Independência entre renderização e simulação:** câmera, aba visível ou oculta e chunk carregado não mudam o resultado | INV-15 |
    | R-f | **Consistência entre várias abas:** acessos concorrentes (transação) dão o mesmo resultado de um acesso único | OFF-05 / CON-I |

  - O teste de evidência do KD-06 é removido no mesmo PR da correção. Atualizar `tests/regression/pending/README.md`, `docs/BASELINE_0.6.0.2.md`, `scripts/test-matrix.mjs` (`KD_PROMOTED`) e a matriz (`pnpm test:matrix`).
- **Critérios de atividade do jogador (D-15; a definir e testar nesta sprint).** Uma requisição automática, um polling ou uma reconexão **não** caracteriza, sozinha, uma nova sessão ativa nem encerra um período de ausência. Proposta inicial, a confirmar nesta sprint:
  - **Contam como atividade:** comandos iniciados pelo jogador, como construir, demolir, mover, salvar política, demarcar região, renomear ou outra intenção explícita. Talvez também um sinal de interação real (entrada do usuário com a aba visível), com taxa limitada e validado no servidor. ⏳ A escolha fica para esta sprint.
  - **Não contam:** GET de carregamento ou recarga sozinho, polling, reconexão, retry, `SYNC_TIME_STAGE` e as ações disparadas por animação (`OCCUPY`, `ARRIVE_WORK`, `ARRIVE_HOME`, que deixam de vir do cliente com o AR-01).
  - **Contabilidade da ausência:** o servidor guarda o início do período (`lastPlayerActivityAt`) e o tempo já processado nele. A soma processada numa ausência nunca passa de 24 h, mesmo com muitas reconciliações automáticas. Os mesmos critérios valem para as finanças (D-03) e para o desgaste (D-10).
  - **Antiabuso:** o sinal de atividade não pode ser usado para "renovar" o limite artificialmente sem interação real. Os critérios e seus limites ficam documentados e testados.
- Ocupação sem cliente: integração chama só o GET depois de T e confirma a população.
- Regressão: ECO-*, ECO-I-*, ECO-S-* e POL-I-* inalterados.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Orçamento e caixa idênticos aos da Sprint 01 em todos os cenários.
- Simulação avança sem a aba aberta.
- Nenhuma escrita em GET sem evento vencido.
- **KD-06 corrigido e promovido** (G-1..G-9, verificações R-a..R-f), com os limites D-03 e D-10 e os critérios de atividade (D-15) comprovados por teste.
- O risco R-09 só é encerrado depois da correção implementada **e** aprovada pelo proprietário.

## 13. Validação manual
1. Abrir a cidade, fechar a aba por 10 min e reabrir. Esperado: caixa e população reconciliados, iguais aos de quem ficou com a aba aberta.
2. Comparar duas abas, uma aberta e outra que só recarrega. Esperado: mesmo estado.
3. KD-06: anotar o `maintenance.wear` de uma via na resposta do GET da cidade (DevTools → Network; hoje a interface não mostra o desgaste), recarregar várias vezes e fazer uma ação (por exemplo, renomear a cidade). Esperado: o desgaste só cresce com o tempo decorrido, nunca com o número de recargas ou ações.

## 14. Entregáveis
- Relatório de paridade e implementação do limite offline aprovado (D-03), com a tabela antes × depois para ausências de 1 h, 24 h, 7 dias e 30 dias.
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/ARQUITETURA_ALVO.md`, `docs/PLANO_ESCALABILIDADE.md`, `docs/SIMULACAO.md`
