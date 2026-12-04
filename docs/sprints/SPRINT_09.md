# Sprint 09 — Saúde, poluição, mortalidade e cemitério

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 08 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Conectar qualidade ambiental à doença e tratamento; mortes exigem sepultamento com limite.

## Implementação solicitada
Reutilize `MEDICAL_CENTER`, `HOSPITAL`, `CEMETERY`; adicione estado de saúde individual e risco de doença por água/tratamento inadequados, saneamento, lixo e poluição industrial local. Diferencie posto (casos básicos) e hospital (casos graves) com cobertura, capacidade, utilidades, pessoal e verba. Simular progressão, tratamento e recuperação por ticks com aleatoriedade reproduzível; mortalidade compatível com idade/gravidade e parâmetros aprovados, sem colapso arbitrário. Sepultamento em cemitério municipal alcançável com capacidade finita e contagem persistente; ausência/lotação cria pendência visível, não mortes em dobro. Remover falecidos da população, trabalho, viagens, eleições futuras e atualizar ocupação quando residência ficar vazia; preservar histórico mínimo. Poluição deve ser espacial, não punição uniforme. Exibir saúde, fila, cobertura, ocupação cemiterial e causas; eventos para opinião. Não confundir incineração de lixo com funerária.

## Critérios de aceite e validação
Bairro com água tratada vs sem, perto/longe da indústria, lixo acumulado, posto/hospital dentro e fora de cobertura, lotação e corte de verba. Morte única, baixa consistente e sepultamento até limite; reload/offline não duplica. Validar que serviços existentes de água/saneamento continuam funcionando.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
