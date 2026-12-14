# Sprint 34 — Instituições e legislação

**Destino:** 0.11.0 | **Pré-requisito:** release 0.10.0 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Estrutura governamental, poderes, leis e direitos como dados versionados que definem as permissões políticas.

## 2. Escopo
- Leis versionadas (`laws`).
- Poderes e independência institucional.
- Direitos dos cidadãos.
- Permissões por lei e por papel.

## 3. Fora do escopo
- Regimes (36).

## 4. Dependências
- 33.

## 5. Requisitos funcionais
- Ações de governo validadas contra as leis.
- Mudar uma lei tem efeito a partir de um instante definido (sem retroagir).

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Regras como dados, não código espalhado.

## 7. Contratos
- `Law`, `PermissionSet`.

## 8. Tarefas
1. Modelo.
2. Validação.
3. UI de legislação.

## 9. Riscos
- Complexidade excessiva

## 10. Estratégias de mitigação
- **Complexidade excessiva** → conjunto mínimo de leis

## 11. Testes
- Validação de permissões.
- Vigência temporal.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Leis aplicadas corretamente.

## 13. Validação manual
1. Aprovar uma lei de desapropriação. Esperado: a ação passa a ser permitida com indenização.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/GOVERNANCA_E_REGIMES.md`
