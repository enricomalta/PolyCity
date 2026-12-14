# Sprint 28 — Criminalidade individual

**Destino:** 0.10.0 | **Pré-requisito:** release 0.9.0 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Eventos criminais abstratos com vítimas, suspeitos, prejuízos e estatísticas, decididos por múltiplos fatores, inclusive escolhas do jogador.

## 2. Escopo
- Categorias abstratas (`docs/CRIME_E_JUSTICA.md` §2).
- Modelo de decisão multifatorial parametrizado.
- Ações ilícitas do cidadão controlado, como comandos abstratos.
- Prejuízos via razão (25).
- Estatísticas por bairro.

## 3. Fora do escopo
- Polícia operacional (29), investigação (30), justiça (31).

## 4. Dependências
- 27, 25, 10 (segurança municipal), 24.

## 5. Requisitos funcionais
- Pobreza ou desemprego sozinhos não geram crime certo.
- Prejuízo conserva o dinheiro (transferência).
- Evento criminal registrado com todos os campos.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Conteúdo abstrato, sem instruções reais.
- Geração limitada por cidade e período.

## 7. Contratos
- `CrimeEvent`, `CommitCrimeIntent { category, target }`.

## 8. Tarefas
1. Modelo.
2. Eventos.
3. Integração com necessidades e economia.
4. Estatísticas.

## 9. Riscos
- Determinismo social indevido
- Conteúdo sensível

## 10. Estratégias de mitigação
- **Determinismo social indevido** → testes de fatores isolados
- **Conteúdo sensível** → diretrizes de conteúdo e revisão

## 11. Testes
- Fatores isolados não bastam.
- Conservação do dinheiro.
- Limites de geração.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Crimes coerentes, auditáveis e balanceados.

## 13. Validação manual
1. Comparar bairros com e sem iluminação ou policiamento. Esperado: incidência diferente, sem certeza.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/CRIME_E_JUSTICA.md`
