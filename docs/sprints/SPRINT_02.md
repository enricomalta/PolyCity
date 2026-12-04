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

## Defeitos conhecidos atribuídos a esta sprint (consolidação da baseline 0.6.0.2)

Os defeitos abaixo estão reproduzidos em `tests/regression/pending/` com um par
evidência + `it.fails`. Ao corrigi-los, o `it.fails` passa a falhar ("Expect test to
fail"). Mova a regra desejada para `tests/unit` ou `tests/integration` como teste
normal, apague a evidência e atualize `docs/BASELINE_0.6.0.2.md` §9.4,
`docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e `docs/PROGRESSO.md`. Nunca use
`it.skip` nem apague sem promover. Detalhes de cada KD em `docs/BASELINE_0.6.0.2.md`.

| KD | Defeito | Teste atual |
|---|---|---|
| KD-01 | Relógio perde 1 minuto em fronteiras exatas de segundo (divisão em ponto flutuante + `floor`; 21 000 ms → 20 min; 539 de 4321 amostras em 3 dias) | `tests/regression/pending/pure-logic.test.ts` |

A correção deve preservar 1 s real = 1 min de jogo e a sincronização visual desta sprint.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
