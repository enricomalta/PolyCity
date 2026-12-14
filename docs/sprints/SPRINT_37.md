# Sprint 37 — Instituições militares

**Destino:** 0.11.0 | **Pré-requisito:** Sprint 36 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Instituições militares fictícias, com orçamento, confiança e relação com o governo, e eventos abstratos de golpe e mudança de poder.

## 2. Escopo
- Orçamento, quartéis e efetivo.
- Confiança e relação com o governo.
- Evento abstrato de golpe por indicadores.

## 3. Fora do escopo
- Qualquer instrução operacional real.

## 4. Dependências
- 36.

## 5. Requisitos funcionais
- Golpe pode interromper mandato, suspender eleições e mudar o regime.
- Consequências: protestos, instabilidade e perda de legitimidade.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Probabilidades parametrizadas e semeadas.

## 7. Contratos
- `MilitaryInstitution`, `CoupEvent`.

## 8. Tarefas
1. Modelo.
2. Eventos.
3. UI.

## 9. Riscos
- Conteúdo sensível

## 10. Estratégias de mitigação
- **Conteúdo sensível** → abstração e diretrizes

## 11. Testes
- Probabilidade × indicadores.
- Consequências.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Eventos coerentes e abstratos.

## 13. Validação manual
1. Simular uma crise com legitimidade baixa. Esperado: risco de golpe visível e consequências.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/GOVERNANCA_E_REGIMES.md`
