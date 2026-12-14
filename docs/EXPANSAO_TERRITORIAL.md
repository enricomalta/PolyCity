# Expansão territorial e sistema de coordenadas

> 📋 Planejamento (2026-12-14). Sprints 00.3 (contratos de coordenadas e persistência), 17 (relevo e contrato territorial), 17.1 (compra de chunks), 17.2 (streaming, `docs/CHUNK_STREAMING.md`), 17.3 (LOD, `docs/RENDERIZACAO_E_LOD.md`), 18–20.
> **O sistema de chunks não existe.** Nenhuma referência documental anterior deve ser lida como implementação.

## 1. Mapa atual (✅ verificado no HEAD `f63c7eb`)

| Item | Valor no código | Arquivo |
|---|---|---|
| `GRID_SIZE` | **32** (32 × 32 tiles) | `lib/game/constants.ts` |
| `TILE_SIZE` | 1 unidade de mundo por tile | `lib/game/constants.ts` |
| Coordenadas | inteiros `x`, `z` em 0..31, sem chunk | `types/game.ts` (`Tile`), `types/city.ts` (`Building`) |
| Tile → mundo | `tileToWorld(c) = c·TILE_SIZE − GRID_SIZE·TILE_SIZE/2 + TILE_SIZE/2`, ou seja, o mapa centrado na origem | `constants.ts` |
| Geração procedural | `generateTerrain(seed, size = GRID_SIZE)`, ruído de valor fBm em coordenadas **globais** `x/6,5`. O tipo (água, areia, rocha, floresta, grama) vem de elevação + umidade | `lib/game/grid.ts` |
| Seed | `seedFromUid` (FNV-1a do uid) | `server.ts` |
| Persistência do terreno | só `seed` + `terrainOverrides` (`"x:z" → TerrainType`). O tile procedural não é gravado | `server.ts`, `docs/MODELO_DE_DADOS.md` |
| Elevação | inexistente: tudo em y = 0. A "elevação" do ruído serve só para classificar o tipo | `CityScene.tsx`, `grid.ts` |
| Câmera | `CAMERA` com distâncias de 8 a 55 em torno do centro | `constants.ts`, `CameraController.tsx` |
| Seleção e raycast | plano/tiles instanciados `GRID_SIZE²` | `CityScene.tsx`, `GroundTiles.tsx` |

**Dependências de tamanho fixo (todas precisam de revisão antes da expansão):**
1. `validation.ts`: `coord < 0 || coord >= GRID_SIZE` rejeita negativos e valores ≥ 32. Além disso, `MAX_TILES_PER_ACTION = GRID_SIZE²` (1024), enquanto `server.ts` limita o lote de terreno a 900 (limite duplicado; ver `docs/MODELO_DE_DADOS.md`).
2. `grid.ts`: `generateTerrain` gera a matriz `size × size` a partir de 0, e `isInBounds`.
3. `server.ts`: `starterBuildings` usa o centro `GRID_SIZE/2`, e `terrainWithOverrides` regenera o mapa inteiro.
4. `traffic.ts` `isMapEdge` e `utilityNetwork.ts`: a **borda do mapa é a conexão externa** de importação, exportação e chegada de veículos (AR-08).
5. `CityScene.tsx`: malha instanciada de `GRID_SIZE²` tiles, mais índices `index % GRID_SIZE`.
6. `GroundTiles.tsx`: plano e `gridHelper` com `worldSize = GRID_SIZE`, além de limites de borda.
7. `constants.ts` `tileToWorld`: centraliza pelo tamanho do mapa, de modo que mudar o tamanho **desloca** todas as posições de mundo.
8. `CAMERA`/`CameraController`: limites pensados para 32 × 32.
9. Matrizes `Tile[x][z]` indexadas a partir de 0 em rotas e redes (`traffic.ts`, `utilityNetwork.ts`).

**Observação técnica sobre o ruído:**
- `generateTerrain` amostra o ruído em coordenadas absolutas. Basta deslocar a origem do chunk para que a continuidade entre chunks seja natural, o que é favorável.
- `hash2` multiplica `seed * 2246822519` em ponto flutuante: perde precisão acima de 2^53, mas continua determinístico.
- Para coordenadas negativas, `Math.floor` funciona. Ainda assim, testes de continuidade e de determinismo são obrigatórios (§6).

## 2. Requisitos de expansão (Sprint 17.1)

- A cidade começa com **um chunk de 32 × 32**: o mapa atual vira o chunk `(0, 0)`.
- Chunks adjacentes são adquiridos aos poucos com o caixa da prefeitura, a **preços parametrizados** (⏳ proposta na sprint, por exemplo crescente com o número de chunks ou o terreno).
- **Validação autoritativa no servidor**, em transação atômica:
  - impede compra duplicada (chave única `(city_id, chunk_x, chunk_z)` e comando idempotente);
  - impede compra sem saldo (regra da Sprint 01: com caixa negativo não há construção; a compra de território segue a mesma regra, ⏳ confirmar);
  - impede construção em chunk não adquirido.
- **Interface:** visualização dos territórios disponíveis, painel de aquisição com preview do terreno (gerado pela seed, sem gravar) e destaque das bordas.
- Todos os territórios adquiridos ficam preservados. Não existe venda, ⏳ salvo decisão contrária.
- A expansão pode ser **em todas as direções**, inclusive com coordenadas negativas.
- Não há limite definitivo de chunks sem benchmark (`docs/PLANO_ESCALABILIDADE.md` §5: cenários de 1/4/9/25/49/100).
- **Conexão externa (AR-08):** a borda deixa de ser `GRID_SIZE − 1`. Ela passa a ser a borda do território adquirido, ou pontos de conexão regional (⏳ decisão na 17.1). Os testes de importação e exportação da Sprint 01 precisam continuar válidos para o chunk `(0, 0)`.

## 3. Sistemas de coordenadas (contrato preparado na 00.3, implementado na 17)

| Sistema | Definição proposta | Tipo |
|---|---|---|
| Global do mundo | `(gx, gz)` em tiles, inteiros, podendo ser negativos | inteiro (int32) |
| Chunk | `(cx, cz) = (floor(gx / 32), floor(gz / 32))` | inteiro |
| Local do tile | `(lx, lz) = (gx − 32·cx, gz − 32·cz)` ∈ [0, 31] | inteiro |
| Renderização 3D | `(wx, wy, wz) = ((gx − ox)·TILE_SIZE + ½, h(gx,gz), (gz − oz)·TILE_SIZE + ½)`, com origem `(ox, oz)` móvel | float |
| Elevação | `h(gx, gz)` por vértice ou tile, em unidades de mundo (Sprint 17) | float |

- **Compatibilidade de saves:** as coordenadas atuais `0..31` passam a ser `gx = x`, `gz = z` no chunk `(0, 0)`. **Nenhuma construção muda de coordenada** e as chaves `"x:z"` de `terrainOverrides` continuam válidas.
- **Posição de mundo:** a origem visual atual é o centro do mapa (`−16`). Na migração, a origem de renderização pode ser fixada em `(16, 16)` para que a cena antiga fique idêntica. ⏳ Validar visualmente.
- **Conversões** centralizadas em um único módulo de coordenadas, com testes de ida e volta para valores negativos, bordas (31/32/−1/−32) e números grandes.
- **Precisão numérica:** o `float32` da GPU perde precisão longe da origem. Com 100 chunks (10 × 10 → 320 tiles) não há risco. Para mundos muito maiores, avaliar *floating origin*: re-centrar `(ox, oz)` perto da câmera.

## 4. Geração procedural contínua

- Geração **determinística a partir da seed global do mundo**, amostrando o ruído em coordenadas globais `(gx, gz)`. Nunca usar uma seed por chunk de forma que crie descontinuidade.
- Continuidade garantida para elevação, rios, montanhas, florestas e tipos de terreno, sem buracos nem degraus nas fronteiras. Rios exigem um algoritmo global ou um esquema com margem de vizinhança (⏳ na 17).
- O terreno procedural fica separado das alterações do jogador (`terrain_overrides` por chunk). Só os overrides e os dados de reconstrução são persistidos.

## 5. Persistência (conceitual, 00.3/17.1)

Tabelas `city_chunks` (chunks adquiridos: preço pago, `acquired_at`), `terrain_chunks` (metadados e versão do gerador, opcional), `terrain_overrides`, `buildings`, `infrastructure`, `spatial_regions` e `asset_definitions`, descritas em `docs/MODELO_DE_DADOS.md` §10.

- Índices `(city_id, chunk_x, chunk_z)` e `(city_id, gx, gz)`.
- PostGIS só se houver necessidade comprovada.
- Nenhum tile procedural gravado individualmente.

## 6. Testes obrigatórios (17/17.1)

- Compra duplicada, compra sem saldo, compra concorrente em duas abas.
- Construção em território bloqueado e coordenadas negativas.
- Migração de saves antigos (posições e terreno idênticos).
- Continuidade do terreno nas quatro bordas e nos cantos (hash dos tiles de borda).
- Redes e rotas entre chunks; persistência das alterações.
- Paridade do orçamento da Sprint 01 no chunk `(0, 0)`.
