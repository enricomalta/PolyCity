# Sprint 31 — Sistema jurídico e prisional

**Destino:** 0.10.0 | **Pré-requisito:** Sprint 30 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Processos, defesa, julgamentos, penas, prisões e reinserção, com devido processo e responsabilização de governantes.

## 2. Escopo
- Instituições fictícias (MP, Defensoria, tribunais, prisões, órgãos de controle).
- Processo → julgamento → absolvição ou condenação → pena → antecedentes.
- Recursos abstratos.
- Governantes podem ser processados.

## 3. Fora do escopo
- Variação por regime (34/36): até lá vale o padrão democrático.

## 4. Dependências
- 30.

## 5. Requisitos funcionais
- Acusação não equivale a condenação.
- A condenação exige o limiar de prova.
- Antecedentes só após condenação definitiva.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Prazos por eventos.

## 7. Contratos
- `CourtCase`, `Sentence`, `PrisonTerm`.

## 8. Tarefas
1. Modelo.
2. Fluxo.
3. UI.

## 9. Riscos
- Condenação automática indevida

## 10. Estratégias de mitigação
- **Condenação automática indevida** → testes de absolvição

## 11. Testes
- Absolvição possível.
- Pena cumprida → reinserção.
- Prefeito processado.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Devido processo comprovado.

## 13. Validação manual
1. Acompanhar um processo até a sentença. Esperado: etapas e fundamentos visíveis.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/CRIME_E_JUSTICA.md`
