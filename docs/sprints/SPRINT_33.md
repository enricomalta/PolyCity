# Sprint 33 — Integração e release 0.10.0

**Destino:** 0.10.0 | **Pré-requisito:** Sprints 28–32 aprovadas | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Integrar economia, crime e justiça, balancear, medir e homologar a versão 0.10.0.

## 2. Escopo
- Regressão 01–32.
- Balanceamento.
- Desempenho e segurança.
- Versão 0.10.0 após aceite.

## 3. Fora do escopo
- Regimes (0.11.0).

## 4. Dependências
- 28–32.

## 5. Requisitos funcionais
- Invariantes criminais e jurídicos verdes.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Checklist de segurança.

## 7. Contratos
- Versão 0.10.0.

## 8. Tarefas
1. Regressão.
2. Balanceamento.
3. Changelog (sem deploy).

## 9. Riscos
- Regressões cruzadas

## 10. Estratégias de mitigação
- **Regressões cruzadas** → suíte cumulativa

## 11. Testes
- Suíte completa.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Aceite explícito do proprietário.

## 13. Validação manual
1. Sessão completa com crime, investigação e julgamento. Esperado: coerência.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/CRIME_E_JUSTICA.md`
