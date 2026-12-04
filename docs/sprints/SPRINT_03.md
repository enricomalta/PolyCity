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

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Aguardar aprovação humana para commit e próxima sprint; sem push/deploy.
