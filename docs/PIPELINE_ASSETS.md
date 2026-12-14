# Pipeline de assets 3D (Tripo AI → Blender → GLB) e Asset Registry

> 📋 Planejamento (2026-12-14). A arquitetura é avaliada na Sprint 00.5 e implementada na 19.1. Os interiores e a mobília (22/23) usam o mesmo registro.
> Os modelos low poly atuais (geometria procedural em `components/game/Building.tsx`, `Road.tsx` e `Bridge.tsx`) são **provisórios**. O proprietário pretende substituí-los aos poucos por assets gerados no Tripo AI e tratados no Blender. **A substituição não bloqueia o desenvolvimento das mecânicas.**

## 1. Catálogo funcional × catálogo gráfico

- **Funcional** (✅ existe: `lib/game/buildings.ts`): tipo, custo, `size`, população, empregos, produção e consumo, felicidade. Define as regras.
- **Gráfico** (📋 Asset Registry): como cada tipo é desenhado.
- **Trocar o modelo visual NÃO altera** capacidade populacional, empregos, valor econômico, identidade da construção, coordenadas nem regras de negócio. Um teste garante que o catálogo funcional não depende do registro gráfico.

## 2. Entrada do Asset Registry (`asset_definitions`, conceitual)

| Campo | Observação |
|---|---|
| `asset_id`, `version` | Versionamento imutável. Uma construção referencia `asset_id` com política de versão (fixa ou mais recente aprovada) |
| `category` | construção, via, mobília, veículo, vegetação |
| Dimensões, footprint, escala, origem, orientação | Devem bater com o `size` funcional. A validação recusa divergência |
| Pontos de acesso | porta e vaga, alinhados à via e ao passeio |
| Bounding box, representação de colisão | colisão simplificada (caixa ou casca convexa) |
| Materiais, texturas | compartilhados quando possível (atlas) |
| LODs | URLs por nível (LOD 0–3) ou impostor |
| Interior associado | modelo de interior (22), quando aplicável |
| Licença e origem | registro dos direitos de uso comercial (§5) |
| Status | `RASCUNHO` → `VALIDADO` → `PRODUÇÃO` → `DESCONTINUADO` |

Os arquivos GLB e as texturas ficam em armazenamento estático ou object storage com CDN, **nunca** no banco relacional (`docs/ARQUITETURA_ALVO.md` §6).

## 3. Pipeline de importação

1. Geração no Tripo AI.
2. Importação no Blender.
3. Inspeção da malha: manifold, normais, faces duplicadas, contagem de triângulos.
4. Correção de escala (1 tile = 1 unidade) e origem (base no chão, centro do footprint).
5. Correção de materiais (PBR simples, sem materiais exóticos).
6. Otimização de geometria.
7. Retopologia, quando necessária.
8. Geração de LODs.
9. Otimização de UVs e texturas (resolução máxima por categoria).
10. Exportação GLB.
11. Compressão.
12. Cadastro no Asset Registry (status `RASCUNHO`).
13. Validação gráfica: dia, noite (o visual noturno deve ser preservado) e mobile.
14. Benchmark: draw calls, triângulos e memória antes e depois. Só então o status passa a `PRODUÇÃO`.

Nenhum modelo gerado por IA entra no catálogo de produção sem passar pelos passos 3 a 14.

## 4. Tecnologias a avaliar (sem adotar automaticamente)

glTF/GLB com `GLTFLoader`, Meshopt, Draco, KTX2/Basis Universal, atlas de texturas, instanciamento e colisão simplificada.

Cada tecnologia só entra com medição de compatibilidade (Safari e WebKit, mobile) e de ganho. Novas dependências exigem autorização (regra do proprietário: nenhuma dependência desnecessária).

## 5. Direitos de uso

Verificar e registrar os termos de uso comercial dos assets do Tripo AI no plano usado pelo proprietário. ⏳ Responsabilidade do proprietário, com registro no `asset_definitions.license`.

## 6. Carregamento no cliente

- Componentes conceituais: `AssetRegistry`, `AssetManager`, `ResourceCache`.
- **Lazy loading:** nunca carregar todos os modelos no início.
- Cache com contagem de referências e reutilização de geometrias, além de descarte seguro: nunca liberar um recurso usado por outra instância.
- **Fallback visual:** o modelo procedural atual continua disponível como fallback quando um asset falha ou ainda não carregou.
- Indicadores de carregamento, tratamento de falhas e versionamento (cache busting por `version`).
- Testes de vazamento de GPU, como em `docs/CHUNK_STREAMING.md` §5.
