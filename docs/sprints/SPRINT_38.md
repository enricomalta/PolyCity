# Sprint 38 — Protestos e crises sociais

**Destino:** 0.11.0 | **Pré-requisito:** Sprint 37 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Greves, manifestações e revoltas por limiares com histerese, inclusive por tributação extrema, com efeitos econômicos e políticos.

## 2. Escopo
- Eventos sociais (`docs/GOVERNANCA_E_REGIMES.md` §6).
- Tributação extrema como fator (`docs/GAME_DESIGN_DOCUMENT.md` §4).
- Crises econômicas e colapso institucional.

## 3. Fora do escopo
- Alterar os limites tributários (0–100% preservado).

## 4. Dependências
- 37, 13, 25.

## 5. Requisitos funcionais
- Imposto de 100% pode provocar colapso e revolta, sem receita ilimitada.
- Escalada com histerese.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Parâmetros balanceados por teste.

## 7. Contratos
- `SocialEvent { kind, intensity, causes }`.

## 8. Tarefas
1. Modelo.
2. Escalada.
3. Efeitos.
4. UI.

## 9. Riscos
- Ciclos de revolta irreais

## 10. Estratégias de mitigação
- **Ciclos de revolta irreais** → histerese e testes

## 11. Testes
- Cenário de 100% de imposto.
- Escalada e desescalada.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Crises coerentes.

## 13. Validação manual
1. Elevar os impostos a 100% por vários dias. Esperado: descontentamento crescente, protestos e queda da base.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/GOVERNANCA_E_REGIMES.md`, `docs/GAME_DESIGN_DOCUMENT.md`
