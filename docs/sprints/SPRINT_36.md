# Sprint 36 — Regimes políticos

**Destino:** 0.11.0 | **Pré-requisito:** Sprint 35 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Regimes como tabelas de regras e transições por eventos, com efeitos sobre eleições, liberdades, justiça, propriedade e legitimidade.

## 2. Escopo
- Democracia, democracia autoritária, ditadura civil e militar, governo provisório, estado de emergência, colapso e anarquia.
- Regras por regime.
- Transições com pré-condições e registro.

## 3. Fora do escopo
- Forças armadas (37).

## 4. Dependências
- 35, 31, 32.

## 5. Requisitos funcionais
- A ideologia não determina o regime.
- O autoritarismo não garante estabilidade.
- Transições respeitam as regras simuladas.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Regras como dados; transições atômicas.

## 7. Contratos
- `PoliticalRegime`, `RegimeTransition`.

## 8. Tarefas
1. Modelo.
2. Transições.
3. Efeitos.
4. UI.

## 9. Riscos
- Desbalanceamento

## 10. Estratégias de mitigação
- **Desbalanceamento** → parâmetros e testes de cenário

## 11. Testes
- Transições válidas e inválidas.
- Efeitos por regime.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Regimes funcionais e balanceados.

## 13. Validação manual
1. Declarar estado de emergência. Esperado: efeitos e prazo aplicados.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/GOVERNANCA_E_REGIMES.md`
