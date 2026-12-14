# Sprint 41 — Escalabilidade e balanceamento final

**Destino:** 1.0.0 | **Pré-requisito:** Sprint 40 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Validar grandes populações, múltiplas cidades, jogadores simultâneos, mobile, persistência, custos e progressão.

## 2. Escopo
- Benchmarks de grande escala.
- Múltiplas cidades e jogadores simultâneos.
- Custos de infraestrutura.
- Progressão e balanceamento final.

## 3. Fora do escopo
- Novos sistemas.

## 4. Dependências
- 40, 00.5.

## 5. Requisitos funcionais
- Metas de desempenho e custo aprovadas atingidas.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Observabilidade em todos os domínios.

## 7. Contratos
- Relatório final de capacidade.

## 8. Tarefas
1. Benchmarks.
2. Otimizações autorizadas.
3. Balanceamento.

## 9. Riscos
- Custo acima do previsto

## 10. Estratégias de mitigação
- **Custo acima do previsto** → otimização ou decisão do proprietário

## 11. Testes
- Carga e desempenho.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Relatório aprovado.

## 13. Validação manual
1. Sessões em vários dispositivos. Esperado: desempenho dentro do orçamento.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/PLANO_ESCALABILIDADE.md`
