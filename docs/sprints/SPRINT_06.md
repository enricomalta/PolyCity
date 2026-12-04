# Sprint 06 — Pontes sem frestas

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 05 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Corrigir espaçamento entre segmentos de ponte e continuidade visual/viária.

## Implementação solicitada
Inspecione `Bridge.tsx`, `Road.tsx`, `roadAutoTile.ts`, `TrafficSystem.tsx`. Tabuleiro 0.98*TILE_SIZE é indício de fresta; rampas rotacionadas podem encurtar projeção. Defina geometria por pontos de borda compartilhados, largura e alturas contínuas, sem z-fighting. Alinhe meio-fio, tabuleiro e encontro estrada-ponte; manter conexões e regras sobre água. Compartilhe função de altura da superfície com veículos, usando coordenadas corretas (tiles versus mundo). Não implementar montanhas nesta sprint. Preserve pontes existentes e fechamento por manutenção.

## Critérios de aceite e validação
Pontes retas longas, extremidades/rampas nos quatro sentidos e curvas/interseções permitidas, zoom próximo e distante. Sem riscos de terreno entre segmentos, sobreposição ou carros flutuando/atravessando malha. Tráfego e redes mantidos, interdição respeitada.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
