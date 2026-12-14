# Sprint 32 — Corrupção e abuso de poder

**Destino:** 0.10.0 | **Pré-requisito:** Sprint 31 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Corrupção governamental e intervenção estatal em bens privados como comandos abstratos rastreáveis, com consequências econômicas, sociais, jurídicas e políticas.

## 2. Escopo
- Desvio, enriquecimento ilícito, favorecimento, nepotismo, fraude, corrupção eleitoral, abuso de autoridade e confisco ilegal.
- Intervenções: fiscalização, multa, apreensão, desapropriação, confisco, interdição, remoção de objetos, retaliação.
- Separação tesouro × patrimônio pessoal do prefeito.
- Órgãos de controle e auditoria.

## 3. Fora do escopo
- Variação completa por regime (34/36).

## 4. Dependências
- 31, 25, 23 (bens), 13 (denúncias).

## 5. Requisitos funcionais
- Todo desvio gera lançamento e registro descobrível.
- Intervenção ilegítima gera consequências obrigatórias.
- Exemplo da cama do opositor reproduzível em teste.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- O cliente não altera registros; base legal padrão até a 34.

## 7. Contratos
- `GovernmentAction { kind, target, legalBasis }`, `AbuseRecord`.

## 8. Tarefas
1. Modelo.
2. Comandos.
3. Consequências.
4. UI.

## 9. Riscos
- Ação sem consequência
- Conteúdo sensível

## 10. Estratégias de mitigação
- **Ação sem consequência** → testes de consequência obrigatória
- **Conteúdo sensível** → diretrizes de conteúdo

## 11. Testes
- Rastreabilidade contábil.
- Consequências obrigatórias.
- Exemplo da cama.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Corrupção auditável e com efeitos coerentes.

## 13. Validação manual
1. Desviar recursos e acompanhar. Esperado: serviços pioram, risco de investigação sobe, nada some do razão.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/CRIME_E_JUSTICA.md`, `docs/ECONOMIA_PRIVADA.md`
