# Sprint 19.1 — Pipeline de assets e Asset Registry

**Destino:** 0.8.0 | **Pré-requisito:** Sprint 19 aprovada | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Implementar o Asset Registry e o pipeline de importação de modelos gerados no Tripo AI e tratados no Blender, separando o catálogo funcional do gráfico, com substituição progressiva e fallback para os modelos atuais.

## 2. Escopo
- Asset Registry (dados versionados) e AssetManager/ResourceCache com lazy loading.
- Checklist de importação (`docs/PIPELINE_ASSETS.md` §3) e validação automática (dimensões × `size`, origem, triângulos).
- Substituição de 1 a 3 construções-piloto escolhidas pelo proprietário.
- Fallback para o modelo procedural.
- Armazenamento estático ou object storage para GLB (⏳).

## 3. Fora do escopo
- Substituição integral dos modelos.
- Adotar compressão (Draco, Meshopt, KTX2) sem medição e autorização.
- Alterar regras do catálogo funcional.

## 4. Dependências
- 19 (edificações e fundações no relevo).
- 17.3 (LOD).
- 00.5 (contrato do registro).
- ⏳ Direitos comerciais dos assets confirmados pelo proprietário.

## 5. Requisitos funcionais
- Construção-piloto renderiza com o asset novo, e população, empregos e custo continuam idênticos.
- Falha de carregamento mostra o fallback sem quebrar a cena.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Contagem de referências e descarte seguro.
- Versionamento e cache busting.

## 7. Contratos
- `AssetDefinition` (`docs/PIPELINE_ASSETS.md` §2); mapeamento `BuildingType → assetId`.

## 8. Tarefas
1. Implementar o registro e o carregador.
2. Script de validação de GLB.
3. Importar os pilotos.
4. Benchmark antes × depois.

## 9. Riscos
- Asset pesado degrada o FPS
- Licença incompatível

## 10. Estratégias de mitigação
- **Asset pesado degrada o FPS** → orçamento por categoria e benchmark obrigatório
- **Licença incompatível** → campo `license` obrigatório e validação do proprietário

## 11. Testes
- Independência gameplay × visual (o catálogo funcional não muda ao trocar o asset).
- Fallback.
- Vazamento de GPU ao trocar de asset.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Pilotos aprovados visualmente (dia e noite), com benchmark dentro do orçamento e testes verdes.

## 13. Validação manual
1. Construir a construção-piloto. Esperado: modelo novo, mesmos números no inspetor.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/PIPELINE_ASSETS.md`
