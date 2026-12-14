# Sprint 29 — Polícia e ocorrências

**Destino:** 0.10.0 | **Pré-requisito:** Sprint 28 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Polícia operacional autônoma: atendimento, patrulhamento, denúncias, efetivo e infraestrutura, integrada à segurança e à qualidade de vida.

## 2. Escopo
- Delegacias, efetivo, viaturas abstratas.
- Atendimento de ocorrências e patrulhamento.
- Denúncias e prisões em flagrante.
- Histórico e estatísticas.

## 3. Fora do escopo
- Investigação e justiça (30/31).

## 4. Dependências
- 28, 07/10 (verba e cobertura).

## 5. Requisitos funcionais
- Funciona com o jogador controlando outro cidadão ou offline.
- A capacidade depende de verba, efetivo, distribuição e integridade.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Simulação por eventos no motor.

## 7. Contratos
- `PoliceReport`, `PatrolAssignment`.

## 8. Tarefas
1. Modelo de capacidade.
2. Eventos.
3. UI de estatísticas.

## 9. Riscos
- Custo de simulação

## 10. Estratégias de mitigação
- **Custo de simulação** → LOD e agregação

## 11. Testes
- Autonomia offline.
- Capacidade × demanda.
- Integração com segurança.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Ocorrências atendidas conforme a capacidade.

## 13. Validação manual
1. Reduzir a verba de segurança. Esperado: atendimento cai de forma gradual.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/CRIME_E_JUSTICA.md`
