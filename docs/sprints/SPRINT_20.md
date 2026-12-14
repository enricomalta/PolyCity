# Sprint 20 — Gate de relevo e release 0.8.0

**Destino:** 0.8.0 | **Pré-requisito:** Sprint 19 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Validar topografia integrada e concluir a versão 0.8.0.

## Implementação solicitada
Executar regressão das sprints 01–19 em mapas planos e elevados, incluindo simulação offline, orçamento, eleições, serviços, resíduos, transporte, redes e mobile. Cenário de cidade em montanha com vias conectadas, casas sustentadas, ponte e comércio. Testar alterações de terreno inválidas e compatibilidade dos saves 0.6/0.7. Medir performance com mapas e cidades maiores, validar persistência e rollback. Atualizar versão real para 0.8.0, changelog e documentação; não incluir desastres naturais completos, rodoviária/intermunicipal ou congestionamento avançado sem autorização. Gate de commit/tag/deploy só após validação.

## Critérios de aceite e validação
Build, typecheck, lint quando disponível, testes automatizados e checklist manual documentados; sem regressão crítica em flat/elevado. Versão 0.8.0 somente após aceite explícito. Informar limitações de dispositivos/testes que não puderam ser executados.

## Complemento de planejamento (2026-12-14)

### Escopo adicional do gate 0.8.0 (complemento 2026-12-14; os requisitos originais acima ficam preservados)
Validar também:
- a expansão territorial (17.1), o streaming (17.2), o LOD (17.3) e o pipeline de assets (19.1, com pilotos);
- a persistência e o desempenho nos cenários de 1, 4, 9, 25 e 49 chunks (100 exploratório), com as medidas de `docs/PLANO_ESCALABILIDADE.md` §5;
- as regras de pontes e transporte.

Nenhuma promessa de quantidade de chunks sem evidência medida. FPS só vale como evidência se medido em GPU real.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
