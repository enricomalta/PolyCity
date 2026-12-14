# Sprint 22 — Interiores procedurais

**Destino:** 0.9.0 | **Pré-requisito:** Sprint 21 aprovada (ordem de execução aprovada no ROADMAP, D-02) | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Abrir residências e exibir o interior gerado de forma determinística, carregado sob demanda, com câmera interna e navegação.

## 2. Escopo
- Abertura da residência (teto removível e/ou câmera interna).
- Gerador procedural determinístico de cômodos, portas, janelas, paredes e pisos.
- Carregamento e descarregamento da cena interna.
- Navegação interna do cidadão controlado.
- Persistência só de versão e diferenças.

## 3. Fora do escopo
- Compra de móveis (23).
- Interiores de comércio e instituições (⏳ futuro).

## 4. Dependências
- 21.
- 19.1 (Asset Registry).
- 17.2 (política de descarte reaproveitada).

## 5. Requisitos funcionais
- O mesmo prédio gera sempre o mesmo layout.
- Demolir remove o interior sem órfãos.
- Interiores não visitados não ficam carregados.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Seed `hash(city.seed, building.id)`; versão do gerador gravada.
- No máximo N interiores em memória (medido).

## 7. Contratos
- `building_interiors { building_id, generator_version, diff }`; `OPEN_INTERIOR`/`CLOSE_INTERIOR` (cliente).

## 8. Tarefas
1. Gerador e testes de determinismo.
2. Cena interna e câmera.
3. Persistência das diferenças.
4. Benchmarks de memória.

## 9. Riscos
- Memória da cena interna
- Layouts inválidos (sem porta)

## 10. Estratégias de mitigação
- **Memória da cena interna** → limite e descarte
- **Layouts inválidos (sem porta)** → validação de acessibilidade no gerador

## 11. Testes
- Determinismo por seed.
- Acessibilidade (todos os cômodos alcançáveis).
- Vazamento após abrir e fechar N vezes.
- Demolição sem órfãos.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Layout estável, memória estável e navegação funcional.

## 13. Validação manual
1. Abrir uma casa, sair e abrir de novo. Esperado: mesmo layout.
2. Abrir 10 casas em sequência. Esperado: sem degradação.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/SIMULACAO_INDIVIDUAL.md`
