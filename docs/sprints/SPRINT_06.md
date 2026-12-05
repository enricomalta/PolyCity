# Sprint 06 — Pontes sem frestas

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 05 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Corrigir espaçamento entre segmentos de ponte e continuidade visual/viária.

## Implementação solicitada
Inspecione `Bridge.tsx`, `Road.tsx`, `roadAutoTile.ts`, `TrafficSystem.tsx`. Tabuleiro 0.98*TILE_SIZE é indício de fresta; rampas rotacionadas podem encurtar projeção. Defina geometria por pontos de borda compartilhados, largura e alturas contínuas, sem z-fighting. Alinhe meio-fio, tabuleiro e encontro estrada-ponte; manter conexões e regras sobre água. Compartilhe função de altura da superfície com veículos, usando coordenadas corretas (tiles versus mundo). Não implementar montanhas nesta sprint. Preserve pontes existentes e fechamento por manutenção.

## Defeito registrado (2026-12-04, investigação de desempenho da baseline)
**"Os veículos não acompanham a inclinação das rampas das pontes, passando horizontalmente pela estrutura."** Apenas registrado; **não corrigido** fora desta sprint.

Evidência no código (newArena 4724982, idêntico à baseline 986e8cb):
- `components/game/TrafficSystem.tsx`, `Car` → `heightAt(point)` devolve só dois níveis: `0.72` quando o tile é `BRIDGE` e `0.12` caso contrário. Entre centros de tile a altura é interpolada linearmente, sem considerar onde a rampa começa/termina nem a altura real do tabuleiro.
- O carro só recebe `rotation.y` (rumo); `rotation.x`/`rotation.z` (arfagem) nunca são definidos, então ele sobe e desce "na horizontal".
- `components/game/Bridge.tsx` modela a rampa com `BRIDGE_HEIGHT = 0.32`, `ROAD_HEIGHT = 0.06` e `RAMP_ANGLE = atan2(BRIDGE_HEIGHT - ROAD_HEIGHT, TILE_SIZE)`; esses valores não são compartilhados com o tráfego.

Correção futura exigida (nesta sprint):
- Altura do veículo derivada da mesma função de superfície usada para desenhar estrada, rampa e tabuleiro (coordenadas de mundo coerentes com tiles).
- Inclinação (arfagem) acompanhando a rampa e voltando a zero no tabuleiro e na estrada.
- Movimento contínuo, sem saltos de altura ou rotação, na **subida, travessia e descida**, nos **dois sentidos** de cada eixo (N↔S e L↔O) e em pontes de um único tile de rampa.
- Teste automatizado da função de superfície (alturas e ângulos nas bordas e no meio da rampa, nos quatro sentidos) e roteiro manual com câmera lateral.

## Critérios de aceite e validação
Pontes retas longas, extremidades/rampas nos quatro sentidos e curvas/interseções permitidas, zoom próximo e distante. Sem riscos de terreno entre segmentos, sobreposição ou carros flutuando/atravessando malha. Veículos sobem, atravessam e descem acompanhando altura e inclinação da rampa, de forma contínua, nos dois sentidos. Tráfego e redes mantidos, interdição respeitada.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
