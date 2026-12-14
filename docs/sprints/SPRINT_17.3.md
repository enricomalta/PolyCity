# Sprint 17.3 — LOD e otimização gráfica

**Destino:** 0.8.0 | **Pré-requisito:** Sprint 17.2 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Introduzir níveis de detalhe, instanciamento, culling e otimizações mensuráveis, preservando a aparência e os ganhos da 00.2.

## 2. Escopo
- LOD 0–3 por tamanho projetado e distância, com histerese.
- `InstancedMesh`/batching e geometrias/materiais compartilhados (P2, se autorizado na 00.5).
- Culling por chunk ou lote; Shadow LOD (⏳ visual).
- Métricas LOD no F3.

## 3. Fora do escopo
- Reduzir qualidade, veículos, distância de renderização ou resolução.
- Alterar o visual noturno.
- Pipeline de assets (19.1).

## 4. Dependências
- 17.2.
- 00.5 (orçamento gráfico e autorização P2/P3).

## 5. Requisitos funcionais
- Sem popping perceptível; mesma aparência em LOD 0.
- Seleção e raycast funcionando com instâncias.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Limites de draw calls e triângulos conforme o orçamento da 00.5.
- Medição em GPU real para as conclusões.

## 7. Contratos
- `LODManager` com nível por objeto; contadores para o F3.

## 8. Tarefas
1. Medir o antes.
2. Implementar por etapas, medindo cada uma.
3. Ajustar a histerese.
4. Documentar o antes × depois.

## 9. Riscos
- Mudança visual não autorizada
- Seleção quebrada com instancing

## 10. Estratégias de mitigação
- **Mudança visual não autorizada** → comparação de capturas e aprovação do proprietário
- **Seleção quebrada com instancing** → testes de raycast

## 11. Testes
- Testes de seleção com instâncias.
- Benchmarks antes × depois (draw calls, frame time p95).
- Regressão visual por captura, quando disponível.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Draw calls e frame time melhores e medidos; visual aprovado pelo proprietário.

## 13. Validação manual
1. Comparar dia e noite antes e depois na cidade do proprietário. Esperado: visual equivalente e FPS igual ou maior.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/RENDERIZACAO_E_LOD.md`
