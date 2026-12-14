# Sprint 21 — Fundação do modo cidadão

**Destino:** 0.9.0 | **Pré-requisito:** release 0.8.0 aprovada (Sprint 20) | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Permitir selecionar um cidadão existente, assumir e liberar o controle e alternar entre os modos prefeito, cidadão e inspeção, sobre um estado único compartilhado.

## 2. Escopo
- Seleção de cidadão (inspeção) e ação 'assumir controle' / 'liberar'.
- Vínculo `controlled_by` (um controlador por cidadão).
- Comandos básicos de intenção (ir até um lugar, ir ao trabalho, voltar para casa) validados no servidor.
- Retorno à rotina autônoma ao liberar.
- Modo inspeção somente leitura.
- Decisão de UX: controle direto × comandos de interação (⏳).

## 3. Fora do escopo
- Interiores (22), mobília (23), necessidades (24), economia pessoal (25).
- Atividades ilícitas (28).

## 4. Dependências
- 00.4 (motor, LOD S0, AR-01 resolvido).
- 13 (identidade).
- 03 (imigração válida).

## 5. Requisitos funcionais
- Alternar modos não duplica cidadão nem patrimônio.
- Cidadão controlado mantém casa, emprego e histórico.
- Os demais cidadãos continuam simulados.
- Ao liberar, a rotina recomeça do estado atual.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- O controle é estado de servidor (não só do cliente); expira ao fechar a sessão (⏳ tempo).
- Permissões por modo validadas no servidor.

## 7. Contratos
- `TAKE_CONTROL { citizenId }`, `RELEASE_CONTROL`, `CITIZEN_INTENT { kind, target }`.
- `CityState.controlledCitizenId?`.

## 8. Tarefas
1. Modelar o vínculo de controle.
2. Implementar comandos e permissões.
3. UI de alternância e inspeção.
4. Testes de invariantes.

## 9. Riscos
- Duplicação de cidadão ao alternar
- Comandos burlando regras

## 10. Estratégias de mitigação
- **Duplicação de cidadão ao alternar** → o controle é só um vínculo; teste de contagem
- **Comandos burlando regras** → validação no servidor

## 11. Testes
- Invariantes: contagem de cidadãos e patrimônio antes e depois de alternar.
- Dois controladores simultâneos recusados.
- Cidadão controlado continua pagando e recebendo como antes (paridade econômica).
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Invariantes verdes; alternância fluida em desktop e mobile.

## 13. Validação manual
1. Selecionar um cidadão e assumir o controle. Esperado: câmera o acompanha e os dados são os mesmos do inspetor.
2. Liberar o controle. Esperado: ele volta à rotina.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/SIMULACAO_INDIVIDUAL.md`, `docs/VISAO_PRODUTO.md`
