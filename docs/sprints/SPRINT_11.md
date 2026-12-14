# Sprint 11 — Indústria, comércio e cadeia de suprimentos

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 10 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Integrar produção, lojas, importação e custos das construções.

## Implementação solicitada
Audite todas as entradas de `buildings.ts` e `BuildMenu`: fábrica comum, construção, automóveis, tecnologia; `SHOP`, `GROCERY_STORE`, `GAS_STATION`, `CLOTHING_STORE`, `CAR_DEALERSHIP`, `BUILDING_SUPPLY_STORE`, `COMMERCIAL_BUILDING`. Mapear fornecedor/produto/demanda para cada loja, sem inventar produção local incompatível; lacunas usam importação explícita. Fábrica produz, comércio compra/estoca/vende, cidadão consome conforme orçamento; materiais de construção: fábrica → loja → obra. Obra sem cadeia local depende de compra externa mais cara; com cadeia operacional e estoque, preço reduzido; falta parcial usa importação proporcional. Simular capacidade, emprego, energia/água, rota, estoque, custos/receita/impostos sem dupla contagem e sem dinheiro infinito. Importação requer acesso externo pertinente, assim como o princípio das utilidades; documente comportamento quando nenhuma conexão existe e proponha regra de bootstrap para não impedir construção inicial. Não obrigar construção de fábrica para comércio funcionar via importação. `CAR_DEALERSHIP` já existe; ativá-la, integrar aquisição de veículos por cidadão e preço/estoque. Preservar moradores chegando de carro nesta versão; compatibilidade com veículos já existentes, sem implantar rodoviária/engarrafamentos avançados. UI de orçamento, catálogo e preço final deve usar mesma cotação do backend, revalidada em BUILD.

## Critérios de aceite e validação
Construção e loja sem fábrica, com fábrica parada, com cadeia completa e estoque insuficiente; custo externo maior e economia local efetiva. Testar cada loja, fluxo de estoque, preços, consumo, impostos e compra de carro. Sem duplicidade de inventário ou arbitragem por demolição/revenda (usar custo efetivamente pago quando pertinente).

## Complemento de planejamento (2026-12-14) — consequências tributárias (📋)

- **Falência e fuga de empresas:** ⏳ proposta de **falência ou fechamento de empresas** quando a carga tributária efetiva (renda, regional e seletivos sobre o consumo) tornar a operação inviável, com rastreio da perda de empregos e de arrecadação. Sem limite novo de alíquota. Cenário de 100% coerente (`TAX-C-01`).
- **Empresas como entidades econômicas:** esta sprint cria `businesses`/`employment_contracts` conceitualmente (`docs/MODELO_DE_DADOS.md` §10). A Sprint 25 conecta as contas pessoais.
- **Ledger:** importações e exportações já são rubricas separadas (Sprint 01). Transações empresa ↔ tesouro precisam de origem, destino e motivo (`docs/ECONOMIA_PRIVADA.md`).

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
