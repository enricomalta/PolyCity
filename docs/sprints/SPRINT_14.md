# Sprint 14 — Banco e empréstimos municipais

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 13 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Adicionar banco comercial e aba Empréstimos, com dívida real no caixa.

## Implementação solicitada
Adicionar tipo BANK se inexistente, catálogo/mesh/menu comercial, empregos e condição operacional. No `MayorPanel` adicionar aba Empréstimos preservando Gabinete, Empregos, Imobiliário e Consumos. Sem banco operacional não contratar; banco inicial deve ser acessível e permitir crédito de expansão com limite compatível com cidade pequena. Ofertas com principal, juros (unidade explícita), prazo, amortização, parcela, total a pagar e saldo devedor. Valores configuráveis e sujeitos ao aceite. Contrato persistente com ID, banco, timestamps, taxa fixa ou regra declarada, cronograma, pagamentos, atraso e status. Servidor calcula oferta, valida limite/identidade, confirma atomically depósito e contrato; receitas de empréstimo não contam como tributação. Parcelas vencidas debitadas uma única vez no tick, principal/juros discriminados, sem pagamento fictício se caixa insuficiente; inadimplência e efeito em crédito/opinião, sem game over automático não aprovado. Banco demolido/fechado bloqueia nova contratação, não elimina dívida. Mostrar extrato, parcelas, total, próxima data, saldo, alertas. Não acrescentar financiamento pessoal sem escopo.

## Critérios de aceite e validação
Sem banco, banco fechado e operacional; empréstimo inicial, limite, juros e arredondamento, última parcela, inadimplência/retomada, fechamento do banco, reload/offline e duas abas. Saldo e passivo reconciliados; repetição da requisição não duplica crédito. Provar com cronograma de exemplo e testes de datas.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
