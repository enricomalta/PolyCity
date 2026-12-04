# Sprint 13 — Identidade, opinião e rede social

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 12 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Cidadãos identificáveis e mensagens dinâmicas ligadas à simulação.

## Implementação solicitada
Estenda `Citizen` com gender masculino/feminino conforme especificação, nomes brasileiros e pronomes coerentes; geração persistente por ID, migração idempotente preservando nomes personalizados e relações. `monthlyExpenses` são despesas mensais, não renomear sem razão. Preservar idade, classe, escolaridade, emprego, casa, salário e workState. Reaproveite `CitizenOpinion` e `CitizenPost`, corrigindo divergência de dimensões em `calculateCitizenOpinion`; avaliar opinião individual por renda, despesas, tributos, habitação, cobertura real de serviços, poluição, lixo, crime, transporte, saúde e eventos de decisões. Separar aprovação do prefeito de felicidade; explicar componentes. Criar feed persistente limitado/paginado e toast discreto, com autoria por ID e nome; clicar abre perfil, residência e trabalho se existentes. Mensagens de crítica/elogio contextualizadas em bairro e evento real, com cooldown por cidadão/tema, limites globais e deduplicação. Exemplos: "O bairro está perigoso", "Cadê a coleta?", "As indústrias estão poluindo o ar", "Finalmente arrumaram nossa rua", "Na hora de cortar gastos, sempre sobra para a população". Cortes geram reação política somente quando efetivamente salvos, com intensidade proporcional e repercussão local, sem narrar privilégios como fato não simulado (pode ser opinião do NPC). Não hardcode opinião por ideologia. API autoritativa, sem LLM pago obrigatório. Integrar futura campanha eleitoral com eventos tipados sem implementá-la agora.

## Critérios de aceite e validação
Migração repetida mantém nome/ID e pronomes; dois bairros com experiências diferentes geram opiniões diferentes. Corte, restauração, imposto e poluição geram posts pertinentes; sem evento não inventa problema. Reload e múltiplas abas não duplicam; histórico limitado, acessível e toast não bloqueia mobile. Verificar ausência de posts novos de cidadão falecido/emigrado.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Aguardar aprovação humana para commit e próxima sprint; sem push/deploy.
