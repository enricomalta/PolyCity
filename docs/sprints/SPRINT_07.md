# Sprint 07 — Verbas, conservação e serviços operacionais

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 06 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Construir base comum de capacidade, cobertura regional, condições e financiamento real.

## Implementação solicitada
Reutilize `PublicService`, `FundingLevel` 0/1/2/3 e índices existentes 0/30/50/100 como níveis de verba, não como atendimento garantido. Distinguir capacidade nominal, demanda, cobertura via rede viária (distância/custo configurável), trabalhadores, utilidades, qualidade, conservação 0–100 e estado operacional. Sem prédio não há cobertura fictícia; ausência de verba deteriora e reduz serviço progressivamente até parar; baixa mantém atendimento limitado e pode degradar; média opera regularmente dentro da capacidade; máxima recupera gradualmente, sem recuperação instantânea. Custos refletidos no orçamento e capacidade não extrapolada. Criar motor de atualização único no backend, com histórico de eventos e timestamps próprios; não derivar desgaste de lastTickAt de modo que ações o eliminem. Estradas/pontes: desgaste por passagem de veículos simulados e tempo quando aplicável; sem verba não regenera; estados regular/irregular/interditada, rerota e recuperação gradual. Não aceitar contadores arbitrários do cliente. Diferenciar fechamento manual e interdição, não permitir OPEN burlar desgaste. Mapas de cobertura por serviço/bairro. Preservar importação externa de água/energia e travas atuais até avaliar contrato, não inferir importação apenas por falta de excedente. Emitir eventos de redução/restauração de verba para Sprint 13. Não fabricar eventos repetidos em GET.

## Critérios de aceite e validação
Zero, baixa, média, máxima sob tempo controlado; redução afeta serviço real, recuperação gradual; sem instalação ou conexão/capacidade não há cobertura. Dois bairros, um servido; duas estradas com tráfego diferente; interdição e reabertura por recuperação; fechamento manual independente. Comparar offline/online, ticks repetidos e despesas proporcionais.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Aguardar aprovação humana para commit e próxima sprint; sem push/deploy.
