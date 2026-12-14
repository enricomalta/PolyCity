# Sprint 35 — Partidos e oposição

**Destino:** 0.11.0 | **Pré-requisito:** Sprint 34 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Partidos, campanhas, oposição, mandatos e legitimidade, integrados às eleições da Sprint 15 sem alterar as regras aprovadas.

## 2. Escopo
- Partidos e ideologias.
- Candidaturas e campanhas.
- Oposição organizada.
- Mandatos, sucessão e destituição.

## 3. Fora do escopo
- Regimes não democráticos (36).

## 4. Dependências
- 34, 15, 13.

## 5. Requisitos funcionais
- As regras da Sprint 15 (ciclo de 168 h, vitória > 51%) são preservadas.
- O candidato adversário é um cidadão real.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Sem NPC fictício externo.

## 7. Contratos
- `Party`, `Candidacy`, `Mandate`.

## 8. Tarefas
1. Modelo.
2. Integração eleitoral.
3. UI.

## 9. Riscos
- Quebrar a Sprint 15

## 10. Estratégias de mitigação
- **Quebrar a Sprint 15** → regressão eleitoral completa

## 11. Testes
- Regressão das eleições.
- Destituição e sucessão.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Eleições com partidos funcionando.

## 13. Validação manual
1. Disputar uma eleição com partidos. Esperado: regras da 15 intactas.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/GOVERNANCA_E_REGIMES.md`
