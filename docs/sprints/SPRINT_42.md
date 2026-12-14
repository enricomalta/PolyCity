# Sprint 42 — Release 1.0.0

**Destino:** 1.0.0 | **Pré-requisito:** Sprint 41 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Correções finais, auditoria técnica, testes completos, documentação, homologação e preparação do lançamento.

## 2. Escopo
- Auditoria técnica e de segurança.
- Testes completos.
- Documentação final.
- Versão 1.0.0 após aceite.

## 3. Fora do escopo
- Deploy sem autorização.

## 4. Dependências
- 41.

## 5. Requisitos funcionais
- Todos os critérios anteriores aceitos.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Checklist de lançamento.

## 7. Contratos
- Versão 1.0.0.

## 8. Tarefas
1. Auditoria.
2. Correções.
3. Homologação.
4. Checklist de deploy (deploy só com autorização).

## 9. Riscos
- Bloqueios de última hora

## 10. Estratégias de mitigação
- **Bloqueios de última hora** → gates anteriores rigorosos

## 11. Testes
- Suíte completa + E2E + segurança.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Aceite explícito do proprietário.

## 13. Validação manual
1. Homologação completa pelo proprietário.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/VISAO_PRODUTO.md`
