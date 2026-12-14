# Sprint 30 — Investigações

**Destino:** 0.10.0 | **Pré-requisito:** Sprint 29 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Investigações com evidências simuladas, testemunhas e suspeitos, com encaminhamento judicial.

## 2. Escopo
- Evidências e testemunhas com confiabilidade.
- Investigação com duração e recursos.
- Arquivamento ou encaminhamento.

## 3. Fora do escopo
- Julgamento (31).

## 4. Dependências
- 29.

## 5. Requisitos funcionais
- A chance de esclarecimento depende das evidências, dos recursos e da cooperação.
- Encaminhar não significa condenar.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Eventos e prazos no motor.

## 7. Contratos
- `Investigation`, `Evidence`, `Witness`.

## 8. Tarefas
1. Modelo.
2. Fluxo.
3. UI.

## 9. Riscos
- Opacidade para o jogador

## 10. Estratégias de mitigação
- **Opacidade para o jogador** → explicações dos fatores

## 11. Testes
- Fluxo completo com relógio injetável.
- Aleatoriedade semeada.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Investigações coerentes e auditáveis.

## 13. Validação manual
1. Acompanhar uma investigação. Esperado: estado e motivos visíveis.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/CRIME_E_JUSTICA.md`
