# Sprint 03 — Entrada e saída dos moradores

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 02 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Veículo de mudança só entra para residência válida; ao desocupar, sai da casa até a borda.

## Implementação solicitada
Em `traffic.ts`, `findVacantConnectedHouses` considera via e vaga, mas não água/energia; `server.ts` OCCUPY já exige redes ativas. Extraia regra compartilhada para residência aberta, vaga, rota real de borda, água e energia suficientes na componente conectada (não só saldo global). Use em seleção de destino, reserva e revalidação da chegada; se rede/rota some, cancelar ou recalcular sem população fantasma. Preserve entrada de família e deslocamentos WORK/HOME existentes; proíba spawn de imigração sem destino, não proíba tráfego legítimo de residentes. Em VACATE, registre evento/viagem de saída com ID estável, origem e rota até saída válida; preferir caminho inverso original quando possível, senão rota atual. Animar veículo da residência à borda e remover após chegada; se desconectada, pendência/reconciliação sem teleporte visual ou bloqueio eterno. Evitar reocupação durante saída e duplicidade por abas/reload. Defina momento de baixa dos moradores no servidor e mantenha consistência com população, emprego e utilidades; preservar IDs e não depender de callback visual para permanência indevida. Corrija reservas por cidadão/viagem e rotas unitárias se necessário. Demolição residencial não deve deixar residentes órfãos.

## Critérios de aceite e validação
Estrada+comércio sem casa: nenhum carro de imigração. Casa sem uma ou ambas redes, rede desconectada, sem capacidade, casa fechada, sem via: nenhum spawn/ocupação. Com tudo válido: uma mudança por vaga/família. Cortar rede durante percurso; VACATE com rota e sem rota, F5, duas abas, retorno de trabalho e estrada interditada. Conferir saldo/população/empregos no servidor.

## Defeitos conhecidos atribuídos a esta sprint (consolidação da baseline 0.6.0.2)

Os defeitos abaixo estão reproduzidos em `tests/regression/pending/` com um par
evidência + `it.fails`. Ao corrigi-los, o `it.fails` passa a falhar ("Expect test to
fail"). Mova a regra desejada para `tests/unit` ou `tests/integration` como teste
normal, apague a evidência e atualize `docs/BASELINE_0.6.0.2.md` §9.4,
`docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e `docs/PROGRESSO.md`. Nunca use
`it.skip` nem apague sem promover. Detalhes de cada KD em `docs/BASELINE_0.6.0.2.md`.

| KD | Defeito | Teste atual |
|---|---|---|
| KD-03 | Spawn (`findVacantConnectedHouses`) ignora energia/água; o servidor recusa `OCCUPY` | `tests/regression/pending/pure-logic.test.ts` |
| KD-12 | `MOVE` ignora a regra de terreno no servidor: leva construções para água/rocha por POST direto. O bloqueio só existe no cliente (`canPlace`). Análise completa em `docs/sprints/SPRINT_00.1.md` §7.3 | `tests/regression/pending/server.test.ts` |
| KD-19 | Mensagem de "construção não encontrada" do `MOVE` com texto corrompido (U+FFFD) | `tests/regression/pending/server.test.ts` |

**Escopo obrigatório do KD-12** (definido pelo proprietário):

- A regra de posicionamento vale para **todas as construções** (residenciais,
  comerciais, serviços, vias, redes, pontes) e para as ações que as posicionam:
  BUILD e MOVE.
- A validação cobre três aspectos:
  - **terreno**: água/rocha e `terrainOverrides`;
  - **ocupação**: tile livre e construção encontrada pelo id, não pelo primeiro item
    em x,z;
  - **conectividade**: acesso viário e utilidades. Uma casa ocupada movida para fora
    da rede não pode continuar com moradores sem reconciliação.
- Implemente uma regra **única no servidor**, compartilhada pelas ações. O cliente pode
  manter a validação dele só para pré-visualização.
- Não antecipe o relevo da versão 0.8 (Sprints 17–20): nada de altura, declive ou
  contrato de elevação nos tiles.
- O KD-19 fica no mesmo ramo `MOVE`, então corrija-o junto.
- A regra de conectividade e utilidades deve ser a mesma usada pelo KD-03 (residência
  válida), sem duplicação.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
