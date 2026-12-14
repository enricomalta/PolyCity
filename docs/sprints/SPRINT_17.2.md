# Sprint 17.2 — Chunk streaming

**Destino:** 0.8.0 | **Pré-requisito:** Sprint 17.1 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Carregar e descarregar chunks de forma assíncrona conforme a câmera, com cache, distância de renderização configurável, histerese e gestão de memória, sem que isso interfira na simulação.

## 2. Escopo
- ChunkManager, ChunkLoader, ChunkRenderer e ResourceCache (`docs/CHUNK_STREAMING.md` §3).
- Fila priorizada pela posição e direção da câmera, cancelamento de pedidos obsoletos e pré-carregamento.
- Descarte seguro com contagem de referências.
- API de estado por chunk (resposta parcial) mais agregados globais.
- Métricas F3 de chunks.

## 3. Fora do escopo
- LOD por objeto (17.3).
- Mudança de regras da simulação.

## 4. Dependências
- 17.1.
- 00.4 (simulação independente da renderização).
- 00.5 (orçamento gráfico, decisão sobre P7).

## 5. Requisitos funcionais
- A economia e as redes de chunks descarregados continuam funcionando.
- Sem oscilação de carga e descarga na fronteira.
- Distância de renderização configurável; o padrão não reduz a qualidade atual.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Limite de memória estimado com descarte LRU.
- Sem vazamento de geometria, material ou textura após ciclos.

## 7. Contratos
- `GET /api/cities/[id]/chunks?cx=&cz=` (proposta) ou equivalente; `ChunkPayload`.

## 8. Tarefas
1. Implementar os componentes.
2. Instrumentar o F3.
3. Testes de vazamento e de paridade de simulação.
4. Benchmarks de 1 a 49 chunks.

## 9. Riscos
- Vazamento de GPU
- Stutter ao carregar

## 10. Estratégias de mitigação
- **Vazamento de GPU** → contagem de referências + teste de ciclos
- **Stutter ao carregar** → trabalho fatiado por quadro e pré-carregamento

## 11. Testes
- Ciclos de carga e descarga com `renderer.info.memory` estável.
- Paridade econômica entre chunk carregado e descarregado.
- Histerese.
- Cenários de 1, 4, 9, 25 e 49 chunks (100 exploratório).
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Memória estável após ciclos; simulação inalterada; métricas reais no F3.

## 13. Validação manual
1. Percorrer a cidade de ponta a ponta. Esperado: chunks aparecem sem buracos e sem travadas longas.
2. Afastar-se de um bairro e voltar. Esperado: alterações preservadas.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/CHUNK_STREAMING.md`, `docs/RENDERIZACAO_E_LOD.md`
