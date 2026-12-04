# Sprint 18 — Estradas, pontes e redes sobre relevo

**Destino:** 0.8.0 | **Pré-requisito:** Sprint 17 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Vias acompanham topografia, com transições válidas e redes contínuas.

## Implementação solicitada
Reutilize a superfície de Sprint 06. Defina perfil de elevação de estrada por bordas compartilhadas, gradiente máximo e regras de conectividade 3D; rampas compatíveis com altura do terreno, sem degraus, frestas ou vias flutuantes/enterradas. Não permita estrada em inclinação inviável sem terraplanagem/suporte explícito. Pontes devem conectar cotas reais com tabuleiro e suportes, mantendo regras de água e continuidade. Redes elétrica e saneamento seguem vias e altura correspondente, sem desconectar por mudança puramente visual; atualizar grafos com inclinação/fechamento e preservar importação/exportação. Validação e preview compartilhados, custo proposto se terraplanagem for necessária; backend autoritativo.

## Critérios de aceite e validação
Estrada plana, subida/descida, curva, interseção, crista e inclinação inválida. Ponte com margens de alturas diferentes dentro da regra; rede acompanha estrada, sem quebrar serviço. Testar alterações e reload; roteamento não atravessa degraus proibidos.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
