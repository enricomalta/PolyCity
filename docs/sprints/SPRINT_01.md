# Sprint 01 — Economia e arrecadação

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 00 aprovada; baseline 0.6.0.2 | **Status:** PENDENTE

## Prompt ao Arena
Leia `docs/PROMPT_MESTRE.md`, `docs/ROADMAP.md`, `docs/TESTES.md` e a baseline registrada na Sprint 00. Execute o gate cumulativo e atualize documentação e progresso. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Reproduzir o cenário inicial relatado: aproximadamente $51 de arrecadação a 50%, despesas em torno de $500 e déficit perto de $449; confirmar números reais e unidades.

## Implementação solicitada
Inspecione `economy.ts` (`deriveBudget`, `deriveState`, `applyBudgetTicks`), `server.ts`, `MayorPanel.tsx`, constantes e catálogo. Compare preview, saldo efetivamente lançado e população real versus capacidade. A fórmula atual agrega alíquotas e usa população/vagas, não bases monetárias efetivas. Substitua por cálculo discriminado sobre renda de trabalhadores efetivos e consumo efetivo (água, energia, combustível e mercado), com alíquotas por classe/seleção e regra regional sem duplicar imposto. Verifique salários de desempregados e crianças; não tributar vagas fictícias. Explicite custos fixos, variáveis, infraestrutura efetivamente em operação e importações/exportações já existentes. Evite despesas integrais de serviços inexistentes e receita artificial por construir prédios. Proponha e documente balanceamento que permita início sustentável com gestão razoável, sem depender de 50% de impostos; não garantir lucro independente de escolhas. Identifique periodicidade real do orçamento mensal e preserve a velocidade do relógio. Centralize aplicação de ticks em leituras/ações, garantindo ausência de dupla cobrança e perda de saldo concorrente. UI de gabinete deve exibir mesma fonte de cálculo do servidor; rascunho sinalizado como estimativa. Não altere regras de ideologia sem autorização.

## Critérios de aceite e validação
0% de cada imposto rende zero naquela rubrica; renda $1000 tributada a 10% rende $100 antes de arredondamento; variar base muda arrecadação. Cidade vazia, inicial, ocupada, com desemprego, impostos regionais e importações; saldo = receitas − despesas, preview igual ao servidor para mesmos dados. Repetir GET/ação e duas abas sem duplicar ticks. Testar período offline e alteração de política na fronteira do tick. Entregar tabela antes/depois e caminho viável de início sem inflação artificial.

## Defeitos conhecidos atribuídos a esta sprint (consolidação da baseline 0.6.0.2)

Os defeitos abaixo estão reproduzidos em `tests/regression/pending/` com um par
evidência + `it.fails`. Ao corrigi-los, o `it.fails` passa a falhar ("Expect test to
fail"). Mova a regra desejada para `tests/unit` ou `tests/integration` como teste
normal, apague a evidência e atualize `docs/BASELINE_0.6.0.2.md` §9.4,
`docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e `docs/PROGRESSO.md`. Nunca use
`it.skip` nem apague sem promover. Detalhes de cada KD em `docs/BASELINE_0.6.0.2.md`.

| KD | Defeito | Teste atual |
|---|---|---|
| KD-02 | Gabinete prevê arrecadação contando casas vagas (servidor $18 × Gabinete $36) | `tests/regression/pending/ui.dom.test.tsx` |
| KD-13 | `/game` abre a criação de cidade para **qualquer** erro de carga (500, 401, rede). Só `404 CITY_NOT_CREATED` deveria abrir; 401 deveria levar ao login. Análise completa em `docs/sprints/SPRINT_00.1.md` §7.4 | `tests/regression/pending/ui.dom.test.tsx` |
| KD-14 | Save com política sem `prices` e com cidadãos → HTTP 500 no carregamento (`reading 'salary'`). Exige migração retrocompatível e idempotente | `tests/regression/pending/server.test.ts` |

Corrija KD-13 e KD-14 juntos. Combinados, eles prendem o jogador num ciclo: o GET dá
500, o modal de criação abre e a criação também dá 500 (o documento não é apagado).

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
