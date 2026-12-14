# Sprint 17 — Relevo: modelo de dados e ferramentas

**Destino:** 0.8.0 | **Pré-requisito:** release 0.7.0 aprovada (Sprint 16) | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Iniciar apenas após 0.7 aprovada. Criar montanhas e edição de elevação persistente.

## Implementação solicitada
Inspecione `Tile`, `generateTerrain`, `terrainOverrides`, `grid.ts`, `GroundTiles`, `CityScene` e persistência. Planeje contrato de altura em unidades do mundo por tile/vértice e representação de encostas contínuas; compatibilidade com seed e saves antigos planos. Criar ação autoritativa de elevar/baixar e nivelar área (ferramentas propostas), limites de altura e inclinação configuráveis, seleção de um ou vários tiles, preview e validação de ocupação. Não deformar estruturas existentes sem validação; rejeitar alteração incompatível ou propor adaptação explícita. Água, rocha, floresta e areia continuam tipos de terreno independentes de elevação. Render sem buracos e faces expostas incorretas, seleção/raycast em superfície correta. Manter performance por chunks/instâncias conforme necessidade. Sem liberar versão final nesta etapa.

## Critérios de aceite e validação
Elevar/rebaixar um tile e área, montanhas adjacentes, nivelar, limites, bordas e água. Rejeitar alteração ocupada incompatível. Salvar/recarregar e migração do mapa plano sem deslocamentos; medir FPS e selecionar tiles na encosta.

## Complemento de planejamento (2026-12-14)

### Contrato territorial (complemento 2026-12-14; os requisitos originais acima ficam preservados)
- **Coordenadas globais** `(gx, gz)` inteiras, podendo ser negativas, e chunk `(cx, cz) = floor(g/32)`. O mapa atual é o chunk (0,0), sem alterar nenhuma coordenada salva (`docs/EXPANSAO_TERRITORIAL.md` §3). O contrato foi preparado na Sprint 00.3.
- **Elevação contínua** entre chunks: o ruído é amostrado em coordenadas globais a partir da seed do mundo, sem seed por chunk que crie descontinuidade, e não pode haver buracos nas fronteiras.
- **Dependências de tamanho fixo** a revisar: `validation.ts`, `grid.ts`, `server.ts` (`starterBuildings`), `traffic.ts`/`utilityNetwork.ts` (`isMapEdge`), `CityScene.tsx`, `GroundTiles.tsx`, `tileToWorld`, `CAMERA` (`docs/EXPANSAO_TERRITORIAL.md` §1).
- **Fora desta sprint:** compra de chunks (17.1), streaming (17.2) e LOD (17.3).
- **Testes adicionais:** continuidade nas 4 bordas e cantos; conversões com valores negativos; saves planos idênticos.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
