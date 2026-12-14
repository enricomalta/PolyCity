# Sprint 40 — Integração geral

**Destino:** 1.0.0 | **Pré-requisito:** release 0.11.0 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Integrar os domínios urbano, individual, econômico, criminal, jurídico e político num único fluxo consistente.

## 2. Escopo
- Revisão das fronteiras entre módulos.
- Cenários ponta a ponta entre domínios.
- Correção de inconsistências.

## 3. Fora do escopo
- Novos sistemas.

## 4. Dependências
- 39.

## 5. Requisitos funcionais
- Causalidade nos dois sentidos comprovada (decisão → cidadão; ação individual → sociedade).

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Contratos entre módulos documentados.

## 7. Contratos
- Revisão dos contratos de todos os domínios.

## 8. Tarefas
1. Cenários.
2. Correções.
3. Documentação.

## 9. Riscos
- Acoplamento excessivo

## 10. Estratégias de mitigação
- **Acoplamento excessivo** → revisão de fronteiras

## 11. Testes
- E2E entre domínios.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Cenários integrados verdes.

## 13. Validação manual
1. Exemplo do imposto → compra adiada → opinião → voto. Esperado: cadeia observável.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/ARQUITETURA_ALVO.md`
