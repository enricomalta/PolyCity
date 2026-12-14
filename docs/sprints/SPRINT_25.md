# Sprint 25 — Economia pessoal e familiar

**Destino:** 0.9.0 | **Pré-requisito:** Sprint 22 aprovada (ordem de execução **aprovada**, D-02: 21 → 22 → 25 → 23 → 24 → 26 → 27) | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Contas e razão contábil para cidadãos, domicílios e empresas, integrados ao orçamento municipal sem alterar o resultado do tesouro.

## 2. Escopo
- Contas (`financial_accounts`) e lançamentos imutáveis.
- Salários, aluguel, consumo, contas de energia e água, impostos saindo das contas.
- Poupança, dívida e inadimplência; benefícios sociais (transferência do tesouro).
- Propriedade de imóveis e bens.
- Classificação transferência/arrecadação/emissão/retirada.

## 3. Fora do escopo
- Investimentos complexos e crédito pessoal (⏳ autorização).
- Corrupção (32).

## 4. Dependências
- 11 (empresas), 14 (empréstimos municipais), 00.3 (transações).
- Sprint 01 (regras do tesouro a preservar).

## 5. Requisitos funcionais
- O tesouro recebe a mesma arrecadação da regra da Sprint 01 nos mesmos cenários (paridade).
- A massa monetária só muda por emissão ou retirada declarada.
- Nenhum lançamento duplicado.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Lançamento e saldo na mesma transação.
- Agregação por tick e rubrica para limitar escrita.

## 7. Contratos
- `LedgerEntry { id, from, to, amountCents, kind, reason, at }`; `Account { ownerType, ownerId }`.

## 8. Tarefas
1. Modelar as contas.
2. Migrar os fluxos agregados para lançamentos.
3. Paridade com ECO-S.
4. UI de extrato do cidadão e do domicílio.

## 9. Riscos
- Quebra das regras econômicas da Sprint 01
- Volume de lançamentos

## 10. Estratégias de mitigação
- **Quebra das regras econômicas da Sprint 01** → paridade ECO-S obrigatória
- **Volume de lançamentos** → agregação e retenção

## 11. Testes
- Conservação do dinheiro (propriedade).
- Paridade do tesouro.
- Idempotência.
- Inadimplência e retomada.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Paridade e conservação comprovadas.

## 13. Validação manual
1. Ver o extrato de um cidadão por um dia de jogo. Esperado: salário, impostos e contas coerentes com o Gabinete.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/ECONOMIA_PRIVADA.md`
