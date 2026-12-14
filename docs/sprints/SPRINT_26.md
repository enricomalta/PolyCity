# Sprint 26 — Famílias e relações sociais

**Destino:** 0.9.0 | **Pré-requisito:** Sprint 24 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Domicílios, relações sociais e ciclo de vida (nascimento, envelhecimento, mudança, falecimento) com histórico individual.

## 2. Escopo
- Entidade `household`.
- Relações (grafo esparso e limitado).
- Eventos de vida (`citizen_life_events`).
- Envelhecimento e falecimento; herança (via 25).
- Mudança de residência.

## 3. Fora do escopo
- Conteúdo explícito (classificação ⏳).
- Genealogia ilimitada.

## 4. Dependências
- 24, 25, 13 (identidade).

## 5. Requisitos funcionais
- Demolir uma residência não deixa relações nem domicílios inválidos.
- Falecido não publica posts (regra da 13).
- Herança conserva o dinheiro.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Retenção de histórico (últimos N eventos + agregados).

## 7. Contratos
- `Household`, `Relationship { a, b, kind, strength }`, `LifeEvent`.

## 8. Tarefas
1. Modelagem.
2. Eventos.
3. UI de perfil e família.
4. Testes.

## 9. Riscos
- Crescimento de dados
- Inconsistência referencial

## 10. Estratégias de mitigação
- **Crescimento de dados** → limites e retenção
- **Inconsistência referencial** → chaves estrangeiras e testes de demolição

## 11. Testes
- Integridade referencial.
- Conservação na herança.
- Envelhecimento por relógio injetável.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Ciclo de vida coerente e sem órfãos.

## 13. Validação manual
1. Acompanhar uma família por vários dias de jogo. Esperado: idades e eventos coerentes.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/SIMULACAO_INDIVIDUAL.md`
