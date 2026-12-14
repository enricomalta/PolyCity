# Renderização, LOD e orçamento gráfico

> 📋 Planejamento (2026-12-14). Avaliação na Sprint 00.5, implementação na 17.3 e validação na 20.
> **Regras permanentes do proprietário:**
> - nunca reduzir qualidade gráfica, quantidade de veículos, distância de renderização ou resolução para ganhar desempenho;
> - preservar o visual noturno;
> - não mascarar quedas reais de FPS;
> - FPS em renderização por software não representa GPU.

## 1. Estado medido (✅, `docs/DIAGNOSTICO_DESEMPENHO.md` §3.3 e `docs/sprints/SPRINT_00.2.md` §3)

> Os números da tabela vêm do diagnóstico de 2026-12-04, **anterior à Sprint 00.2**. A 00.2 (P1, P4, P5, P6) não introduziu instancing nem compartilhamento de geometria (P2/P3), então a contagem de malhas deve ser semelhante. Mesmo assim, os números precisam ser **remedidos na 00.5** antes de virar linha de base de orçamento.

| Item | Cidade M | Cidade L |
|---|---|---|
| Malhas | 2.720 | 6.136 |
| Geometrias únicas | 2.719 | 6.135 |
| Materiais únicos | 2.719 | 6.135 |
| `InstancedMesh` | **0** | **0** |
| Draw calls por quadro | ~7.100 | ~15.000 |
| `castShadow` | 880 | 1.492 |

- Ganhos da 00.2 que devem ser preservados:
  - P1 (luzes noturnas sem recompilar shaders);
  - P4 (memo);
  - P5 (cache de rotas);
  - P6 (`deriveState`).
- O principal custo restante por quadro são os **draw calls** (P2).
- O `ContactShadows` renderiza a cena cerca de 2,6 vezes por quadro (P3).
- **A aparência low poly não prova baixo custo:** geometrias e materiais duplicados por objeto são o problema real medido.

## 2. Reavaliação de P2 e P3 (Sprint 00.5)

Na 00.2, P2 (instancing e geometrias compartilhadas), P3 (sombras) e P7 (respostas parciais) **não foram autorizados**.

A 00.5 os reavalia **com benchmark** e entrega uma proposta. A implementação só acontece com autorização expressa, preservando o visual: o P3 muda o comportamento das sombras de contato, o que é uma decisão visual do proprietário.

Itens a investigar:
- triângulos, draw calls e duplicação de geometrias, materiais e texturas;
- luzes dinâmicas, sombras, transparências e overdraw;
- recompilação de shaders, vazamentos de memória e re-renderizações React;
- custo de carregamento de assets.

## 3. Níveis de detalhe (Sprint 17.3)

| Nível | Representação | Critério (a calibrar por benchmark) |
|---|---|---|
| LOD 0 | modelo completo | perto, ou tamanho projetado grande |
| LOD 1 | geometria simplificada | média distância |
| LOD 2 | baixa complexidade | longe |
| LOD 3 | representação mínima / impostor | muito longe |
| Fora do alcance | sem renderização detalhada (o agregado do chunk pode virar uma silhueta) | além da distância de renderização |

- **Critérios:** distância da câmera, zoom e **tamanho projetado na tela**, com histerese entre níveis para evitar popping.
- **Técnicas a avaliar:**
  - frustum culling (o three.js já faz por objeto; com instancing é preciso culling por lote ou chunk);
  - occlusion culling, só com benefício comprovado;
  - `InstancedMesh`, batching e LOD hierárquico (HLOD por chunk);
  - geometrias e materiais compartilhados;
  - Shadow LOD: só LOD 0 e LOD 1 projetam sombra (⏳ avaliar o impacto visual);
  - limite de draw calls.
- **Limites de geometria e memória** definidos por benchmark real em GPU real, nunca só por SwiftShader.

## 4. Orçamento gráfico (proposta a calibrar na 00.5)

Metas por perfil de dispositivo (desktop GPU dedicada, desktop integrada, mobile): draw calls por quadro, triângulos visíveis, memória de geometria e de texturas estimada e frame time p95. Os números são definidos depois da medição e aprovados pelo proprietário.

## 5. Painel F3: métricas adicionais (planejadas)

Os indicadores atuais da 00.2 (FPS, frame time, histórico de 60 s, congelamentos, long tasks, shaders, estado da cidade) **ficam como estão**.

Novas métricas:

| Métrica | Tipo |
|---|---|
| Total Purchased Chunks, Loaded Chunks, Visible Chunks, Cached Chunks, Pending Chunk Loads | contagem real |
| Chunk Load Time | medição real (média e p95) |
| Render Distance | configuração |
| Active Meshes, Instanced Meshes, Draw Calls, Total Triangles | real (`renderer.info`) |
| Visible Triangles | real, se instrumentado por quadro; senão **estimado** e rotulado como tal |
| Active Textures | real (`renderer.info.memory.textures`) |
| Estimated Texture Memory, Estimated Geometry Memory | **estimativa** (soma de buffers e dimensões). Nunca rotular como VRAM medida: o navegador não expõe esse dado |
| Loaded Assets, Asset Cache Hit Rate | real (contadores do cache) |
| LOD 0/1/2/3 Count, Culled Objects | real (contadores do LODManager) |
| FPS, Frame Time | real (já existentes) |

O painel diferencia **visualmente** métricas reais de estimativas.
