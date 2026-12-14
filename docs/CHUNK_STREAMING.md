# Chunk streaming e independência entre simulação e renderização

> 📋 Planejamento (2026-12-14). Sprint 17.2, que depende de 17.1, 00.4 e 00.5. Inspiração conceitual: carregamento por regiões no estilo do Minecraft, sem copiar código nem assets.

## 1. Princípios

1. **Comprado ≠ carregado ≠ visível.** Adquirir um chunk não significa mantê-lo renderizado para sempre.
2. **A simulação não depende da renderização.** Um chunk descarregado visualmente continua na simulação lógica: economia, população, empregos, serviços, trânsito, redes de energia e água, transporte público, comércio, criminalidade e eventos políticos.
3. **Rotas e redes atravessam chunks.** Uma rede ou um serviço não é interrompido só porque um chunk saiu da tela.
4. **A câmera não altera resultados autoritativos.** O Simulation LOD (`docs/ARQUITETURA_ALVO.md` §4) é separado do Rendering LOD (`docs/RENDERIZACAO_E_LOD.md`).

## 2. Estados de um chunk no cliente

`NÃO_ADQUIRIDO` (preview opcional) → `ADQUIRIDO_DESCARREGADO` → `NA_FILA` → `CARREGANDO` → `CARREGADO_INVISÍVEL` (cache) → `VISÍVEL`, e o caminho de volta passa por `DESCARREGANDO` (dispose).

## 3. Componentes (nomes conceituais)

| Componente | Responsabilidade |
|---|---|
| `ChunkManager` | Decide o conjunto desejado de chunks pela posição e direção da câmera e pela distância de renderização. Aplica histerese |
| `ChunkLoader` | Fila de carregamento assíncrono com prioridade (distância e ângulo em relação à direção da câmera), cancelamento de pedidos obsoletos e limite de concorrência |
| `ChunkRenderer` | Monta a malha do chunk (terreno, vias, construções instanciadas) reutilizando geometrias e materiais compartilhados |
| `ResourceCache` | Cache de dados de chunk e de recursos de GPU com contagem de referências |
| `LODManager` | Nível de detalhe por objeto ou chunk (`docs/RENDERIZACAO_E_LOD.md`) |

## 4. Políticas

- **Carregamento:** assíncrono, com pré-carregamento de um anel além da distância visível.
- **Distância de renderização** configurável. Respeitar a regra do proprietário: não reduzir a distância nem a qualidade padrão para ganhar desempenho. Opções menores só como **escolha do usuário**.
- **Prioridade:** chunks à frente da câmera vêm antes dos laterais e dos que ficam atrás.
- **Histerese:** um chunk entra quando `d < R` e só sai quando `d > R + margem`. Isso evita carregar e descarregar várias vezes na fronteira. A margem é configurável.
- **Limites de memória:** orçamento de geometria e de texturas estimado. Ao ser excedido, descarrega primeiro os chunks invisíveis menos recentes (LRU).
- **Cancelamento:** o pedido de um chunk que saiu do conjunto desejado antes de terminar é cancelado.
- **Subdivisão de renderização:** avaliar se o chunk territorial de 32 × 32 deve ser dividido em sub-chunks de renderização (por exemplo 16 × 16 ou 8 × 8) para culling e LOD mais finos. Decidir por medição.

## 5. Descarte seguro de recursos

- `geometry.dispose()`, `material.dispose()` e `texture.dispose()` só quando a contagem de referências chega a zero. Recursos compartilhados entre instâncias (Asset Registry) nunca são liberados enquanto ainda forem usados.
- Testes de vazamento: carregar e descarregar N vezes e medir `renderer.info.memory` (geometrias e texturas). O número precisa voltar ao patamar inicial.

## 6. Dados que o cliente recebe

- O servidor envia o estado por chunk: construções, vias e overrides do chunk pedido. Hoje a resposta traz a cidade inteira, e o P7 (respostas parciais) da 00.2 é o embrião disso, ainda não implementado.
- O estado lógico global é enviado de forma resumida: orçamento, população e indicadores.
- Mudanças em chunks não carregados atualizam os agregados, mas não exigem malha.

## 7. Testes (17.2)

- Cenários de 1, 4, 9, 25 e 49 chunks, além de 100 em caráter exploratório.
- Descarregar e recarregar sem perder alterações.
- Rotas e redes entre chunks com um deles descarregado.
- A economia de um chunk descarregado continua igual à de um carregado (paridade).
- Vazamentos de memória.
- Ausência de oscilação na fronteira (histerese).
- Métricas no F3 (`docs/RENDERIZACAO_E_LOD.md` §5).
