# Sprint 04 — Demarcação de bairros

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 03 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Eliminar crash no primeiro clique sem precisar alternar categoria.

## Implementação solicitada
Reproduza em produção equivalente e capture stack trace sem publicar dados. `CityScene.tsx` limpa `previewZone` com null e chama `regionColor` sem guarda; confirme hipótese. `GameHUD.tsx` emite preview condicional e limpa antes de resposta. Modele seleção e categoria com estado tipado/valor inicial válido ou guarda explícita, sincronize abrir/fechar/salvar/cancelar sem eventos fora de ordem; manter seleção isolada para não re-renderizar Canvas. Valide no servidor nome, enum, classe, coordenadas inteiras, limites, duplicatas, regra de sobreposição e tamanho máximo; não truncar silenciosamente. Preserve dados ao falhar e retorne erro amigável. Corrija instrução contraditória de arrastar versus dois cliques.

## Critérios de aceite e validação
Abrir menu após F5 e selecionar primeiro/segundo tile sem alternar abas. Todas categorias e classes; salvar, editar, excluir, cancelar, reabrir, seleção única e retângulo invertido; falha da API conserva rascunho. Testar mobile e build Vercel equivalente sem tela de erro.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
