# Sprint 17.1 — Compra e desbloqueio de chunks

**Destino:** 0.8.0 | **Pré-requisito:** Sprint 17 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Permitir que a prefeitura adquira chunks adjacentes de 32 × 32, com preço parametrizado, validação autoritativa e persistência, preservando os saves e o chunk inicial (0,0).

## 2. Escopo
- Ação `PURCHASE_CHUNK { cx, cz, commandId }` com transação atômica (débito + registro).
- Somente chunks adjacentes ao território; coordenadas negativas permitidas.
- Bloqueio de construção, edição de terreno e zoneamento fora do território adquirido.
- UI: chunks disponíveis, preço, preview do terreno (gerado pela seed) e confirmação.
- Redefinição da conexão externa (AR-08): borda do território ou pontos de conexão regional (⏳).
- Validação de todas as ações que recebem coordenadas (generalizar `validation.ts`).

## 3. Fora do escopo
- Streaming e LOD (17.2/17.3).
- Venda de chunks (⏳).
- Limite definitivo de chunks sem benchmark.

## 4. Dependências
- 17 (coordenadas globais e terreno contínuo).
- 00.3 (`city_chunks`, transações e comandos).
- Sprint 01 (caixa e regra de caixa negativo).

## 5. Requisitos funcionais
- Compra com saldo suficiente debita o preço exatamente uma vez.
- Compra repetida ou concorrente do mesmo chunk é recusada sem débito.
- Sem saldo, a compra é recusada.
- Construção em chunk não adquirido é recusada com mensagem clara.
- Importação e exportação continuam funcionando no chunk (0,0) e passam a usar a nova regra de borda.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Chave única `(city_id, cx, cz)`.
- Preço em `balance.ts` (proposta) com fórmula documentada.
- Índice espacial B-tree.

## 7. Contratos
- `PURCHASE_CHUNK`; `CityState.territory: { cx, cz }[]`; `isOwnedTile(gx, gz)`.

## 8. Tarefas
1. Generalizar a validação de coordenadas.
2. Implementar a ação e a persistência.
3. Implementar a regra de borda e conexão externa.
4. UI de aquisição.
5. Testes e documentação.

## 9. Riscos
- Mudar a regra de borda quebra a importação e a exportação da Sprint 01
- Preço desbalanceado

## 10. Estratégias de mitigação
- **Mudar a regra de borda quebra a importação e a exportação da Sprint 01** → paridade no chunk (0,0)
- **Preço desbalanceado** → parâmetro proposto e validado pelo proprietário

## 11. Testes
- Compra duplicada, sem saldo, concorrente em duas abas e não adjacente.
- Coordenadas negativas.
- Construção em território bloqueado.
- Migração de saves (território = {(0,0)}).
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Todos os testes acima verdes; saves antigos idênticos; ECO-S inalterado no chunk (0,0).

## 13. Validação manual
1. Comprar o chunk a leste. Esperado: débito do preço e terreno contínuo na fronteira.
2. Tentar construir num chunk não comprado. Esperado: recusa.
3. Clicar duas vezes rápido em comprar. Esperado: uma compra só.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/EXPANSAO_TERRITORIAL.md`
