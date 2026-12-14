# Sprint 00.5 — Escalabilidade e observabilidade

**Destino:** técnica (ciclo 0.7.0) | **Pré-requisito:** Sprint 00.4 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Medir e estabelecer orçamentos de desempenho de servidor, banco e cliente; criar observabilidade mínima; reavaliar P2 (instancing), P3 (sombras) e P7 (respostas parciais) com benchmark; definir o orçamento gráfico e a arquitetura de assets.

## 2. Escopo
- Logs estruturados por comando, métricas de latência, payload e linhas lidas/gravadas, e conflitos de transação.
- Benchmarks S/M/L/XL de servidor e banco.
- Benchmarks de cliente em GPU real (o proprietário executa; o agente prepara roteiro e coleta) e SwiftShader só como referência relativa.
- Reavaliação documentada de P2, P3 e P7 com proposta.
- Orçamento gráfico por perfil de dispositivo (`docs/RENDERIZACAO_E_LOD.md` §4).
- Contrato do Asset Registry (`docs/PIPELINE_ASSETS.md` §2), só tipos e documento.
- Plano de métricas F3 ampliadas.
- Estimativa de custo de infraestrutura por jogador ativo.

## 3. Fora do escopo
- Implementar P2, P3 ou P7 sem autorização expressa.
- Reduzir qualidade gráfica, veículos, distância de renderização ou resolução.
- Alterar o visual noturno.
- Implementar chunks, LOD ou pipeline de assets (17.2, 17.3, 19.1).

## 4. Dependências
- 00.3 e 00.4 (o banco e o motor reais são o que se mede).
- Painel F3 da 00.2 (preservado).

## 5. Requisitos funcionais
- Painel/relatório de observabilidade acessível ao desenvolvedor (sem dados pessoais).
- Relatório com números reais e reprodutíveis, com o ambiente identificado.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Sem enviar dados a serviços externos sem autorização.
- Rotular estimativas como estimativas (memória de GPU).

## 7. Contratos
- Formato de log estruturado (`command`, `cityId` anonimizado, `durationMs`, `rowsRead`, `rowsWritten`, `payloadBytes`, `retries`).
- Interface `AssetDefinition` (só tipos).

## 8. Tarefas
1. Instrumentar rotas e repositório.
2. Gerar as fixtures XL.
3. Executar e registrar os benchmarks.
4. Escrever as propostas P2/P3/P7 com antes × depois esperado e riscos visuais.
5. Definir orçamentos e custos.

## 9. Riscos
- Medição em SwiftShader tomada como representativa
- Instrumentação com custo próprio

## 10. Estratégias de mitigação
- **Medição em SwiftShader tomada como representativa** → rotular e exigir GPU real para conclusões de FPS
- **Instrumentação com custo próprio** → amostragem e medição do overhead

## 11. Testes
- Testes dos utilitários de métrica.
- PERF-* existentes preservados; novos PERF com XL.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Relatório de benchmarks e orçamentos aprovado pelo proprietário.
- Propostas P2/P3/P7 documentadas, sem implementação não autorizada.

## 13. Validação manual
1. Abrir o F3 na cidade do proprietário e comparar com o relatório. Esperado: valores coerentes, estimativas rotuladas.

## 14. Entregáveis
- `docs/PLANO_ESCALABILIDADE.md` atualizado com números reais.
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/PLANO_ESCALABILIDADE.md`, `docs/RENDERIZACAO_E_LOD.md`, `docs/DIAGNOSTICO_DESEMPENHO.md`
