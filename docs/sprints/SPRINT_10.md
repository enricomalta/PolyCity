# Sprint 10 — Educação, segurança, prevenção e comunidade

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 09 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Dar função a escolas, polícia, bombeiros, defesa civil, parques e centro religioso.

## Implementação solicitada
Educação: ensino básico, médio e superior com vagas, alunos elegíveis, acesso, frequência/progressão temporal e efeitos nas qualificações; não promover instantaneamente. Segurança: criminalidade por região dependente de fatores locais e sociais, atendimento por posto/delegacia com cobertura distinta e capacidade; não cobrir todo mapa automaticamente. Prevenção: bombeiros atendem incêndios/ocorrências e defesa civil monitora risco e responde a incidentes de infraestrutura; preparar contrato de eventos para alagamentos/deslizamentos futuros, sem implementar catástrofes completas. Criar cenários de teste de atendimento sem confundir com sistema de desastres final. Comunidade: centro religioso aumenta felicidade e pode reduzir moderadamente criminalidade local como efeito de suporte social, sem impor religião aos cidadãos; parques preservam benefício existente, auditando se já é funcional. Aplicar recursos, verbas e condições, expor alcance/lotação/ocorrências. Impactos mensuráveis na opinião, sem regras partidárias arbitrárias.

## Critérios de aceite e validação
Comparar dois bairros, escolas com vagas e lotadas, progressão e acesso inválido; criminalidade varia por atendimento, ausência de segurança não vira crime instantâneo universal. Incidente simulado responde apenas se cobertura e capacidade. Centro religioso/parque com efeito local limitado. Cortes e recuperação conforme Sprint 07.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
