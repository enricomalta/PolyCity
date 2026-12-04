# Sprint 02 — Dia/noite e clima visual

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 01 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Corrigir o escurecimento incompleto por volta das 19h e a diferença visual após F5; preservar relógio funcional.

## Implementação solicitada
Inspecione `clock.ts`, `CityScene.tsx` (`LiveDayNightController`), iluminação, fog, céu, `BuildingMesh`, HUD e `SYNC_TIME_STAGE`. Use a mesma fonte de tempo e fator de iluminação para céu, luzes, sombras e edifícios. Avalie chamada de `clock.getDelta()` dentro de `useFrame`, use delta recebido quando apropriado; evitar dois controladores sobrescrevendo estado visual. Transições contínuas de amanhecer/entardecer, estado noturno coerente sem refresh, sem alterar 1s=1min. Clima aqui significa correção visual relatada, não sistema meteorológico novo. Sincronize estado de trabalho sem depender de render a cada frame.

## Critérios de aceite e validação
Com relógio de teste, observar 18h, 19h, noite plena, amanhecer e virada de dia; F5 em cada etapa deve manter aparência equivalente. Reabrir após período offline e verificar HUD/edifícios/céu. Medir ausência de regressão no relógio, desempenho e viagens dia/noite.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Aguardar aprovação humana para commit e próxima sprint; sem push/deploy.
