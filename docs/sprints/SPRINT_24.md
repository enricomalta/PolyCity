# Sprint 24 — Necessidades e rotinas individuais

**Destino:** 0.9.0 | **Pré-requisito:** Sprint 23 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Necessidades individuais e rotinas autônomas, com evolução por taxa e evento, integradas a móveis, serviços, renda e trabalho.

## 2. Escopo
- Atributos de necessidade (`docs/SIMULACAO_INDIVIDUAL.md` §3).
- Taxas, eventos e checkpoints (sem escrita por segundo).
- Rotinas autônomas (dormir, comer, trabalhar, higiene, lazer).
- Efeitos em produtividade, felicidade e saúde.
- Integração com serviços (07–10).

## 3. Fora do escopo
- Relações familiares (26).
- Crime (28).

## 4. Dependências
- 23.
- 00.4 (LOD; S2 por coorte).
- 09/10 (saúde, segurança).

## 5. Requisitos funcionais
- Sem cama, o sono recupera menos.
- Sono ruim reduz a produtividade.
- Falta de comida reduz a saúde.
- Imposto alto reduz a renda disponível e adia compras (via 25).

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Valor = valor + taxa × Δt, limitado; recalcular a taxa só em evento.
- Coortes S2 com totais conservados.

## 7. Contratos
- `CitizenNeeds { [need]: { value, rate, since } }`.

## 8. Tarefas
1. Modelo de necessidades.
2. Rotinas.
3. Integração com móveis e serviços.
4. Balanceamento proposto.

## 9. Riscos
- Explosão de escritas
- Comportamentos degenerados

## 10. Estratégias de mitigação
- **Explosão de escritas** → checkpoints e eventos
- **Comportamentos degenerados** → testes de cenário e limites

## 11. Testes
- Reconciliação determinística (offline × online).
- Remover objeto → taxa recalculada.
- Nenhuma escrita sem evento.
- Cidadão S2 participa da economia.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Necessidades coerentes em cenários de teste; sem escrita por tick visual.

## 13. Validação manual
1. Retirar a cama de um cidadão controlado. Esperado: sono e conforto caem no tempo esperado.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/SIMULACAO_INDIVIDUAL.md`
