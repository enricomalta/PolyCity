# Sprint 27 — Integração e release 0.9.0

**Destino:** 0.9.0 | **Pré-requisito:** Sprints 21–26 aprovadas | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Integrar os modos, balancear, medir desempenho e segurança, avaliar o modo sandbox e homologar a versão 0.9.0.

## 2. Escopo
- Regressão completa (01–26).
- Balanceamento de necessidades e economia pessoal.
- Desempenho com cidadãos S0/S1/S2.
- Avaliação do sandbox (`docs/GAME_DESIGN_DOCUMENT.md` §6).
- Versão 0.9.0 após aceite.

## 3. Fora do escopo
- Crime e justiça (0.10.0).

## 4. Dependências
- 21–26.

## 5. Requisitos funcionais
- Todos os invariantes da 0.9.0 verdes.
- Saves 0.8 migrados.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Checklist de segurança (`docs/API_E_SEGURANCA.md` §10).

## 7. Contratos
- Versão 0.9.0 nos locais reais de versão.

## 8. Tarefas
1. Regressão.
2. Balanceamento.
3. Benchmarks.
4. Changelog e checklist de deploy (sem deploy).

## 9. Riscos
- Regressões cruzadas
- Desempenho com muitos agentes

## 10. Estratégias de mitigação
- **Regressões cruzadas** → suíte cumulativa
- **Desempenho com muitos agentes** → LOD e benchmarks

## 11. Testes
- Suíte completa + E2E dos modos.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Aceite explícito do proprietário.

## 13. Validação manual
1. Jogar uma sessão alternando prefeito e cidadão. Esperado: consistência total.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/VISAO_PRODUTO.md`
