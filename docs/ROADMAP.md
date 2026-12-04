# Roadmap PolyCity — 0.6.0.2 → 0.7.0 → 0.8.0

| Sprint | Entrega | Dependência |
|---|---|---|
| 00 | Documentação, testes automatizados, CI e baseline | Baseline 0.6.0.2 |
| 01 | Economia, arrecadação, base temporal e orçamento | 00 aprovada |
| 02 | Dia/noite, céu, iluminação e sincronização | 01 |
| 03 | Imigração válida e emigração animada | 01–02 |
| 04 | Primeiro clique de demarcação de bairros | 03 |
| 05 | Mobile: câmera, gestos e HUD responsiva | 04 |
| 06 | Pontes contínuas e altura dos veículos | 05 |
| 07 | Fundação operacional dos serviços, verbas e manutenção | 06 |
| 08 | Resíduos, aterro, incineração e reciclagem | 07 |
| 09 | Saúde, doenças, poluição e cemitérios | 08 |
| 10 | Educação, segurança, prevenção e comunidade | 09 |
| 11 | Indústria, comércio, importações e construção | 10 |
| 12 | Transporte urbano e pontos sobre a estrada | 11 |
| 13 | Identidade, opinião e rede social | 12 |
| 14 | Bancos e empréstimos | 13 |
| 15 | Eleições semanais reais | 14 |
| 16 | Integração, balanceamento e release 0.7.0 | 00–15 aprovadas |
| 17 | Dados e ferramentas de relevo | 0.7.0 aprovada |
| 18 | Estradas, pontes e redes em elevação | 17 |
| 19 | Edificações, fundações, overlays e tráfego em relevo | 18 |
| 20 | Integração e release 0.8.0 | 17–19 aprovadas |

A Sprint 00 é o gate obrigatório de preparação; não altera gameplay ou versão. Todas as demais sprints devem manter a suíte cumulativa e a documentação técnica estabelecidas nela.

Todos os status iniciais: PENDENTE. Nenhum código alterado por este planejamento. A ordem mantém as seis correções inicialmente discutidas e adia a antiga Sprint 7 de relevo para depois da 0.7. A divisão adicional de serviços é uma decisão de planejamento para facilitar validação e reduzir regressões.

## Evidências do snapshot analisado
- `lib/game/economy.ts`: `deriveBudget` calcula receita com população/vagas e alíquota agregada; despesas com base por serviço. `MayorPanel.tsx` usa capacidade de prédios inclusive vagos para previsão. A divergência do cenário observado precisa ser reproduzida, não presumida.
- `lib/game/traffic.ts`: `findVacantConnectedHouses` verifica vaga, abertura e via alcançável, mas não utilidades. `server.ts` já verifica `hasBuildingUtility` para energia e saneamento em `OCCUPY`, logo o spawn e o servidor divergem. Conectividade não garante capacidade de fornecimento.
- `server.ts`: `VACATE` remove residentes imediatamente, sem viagem de saída; `TrafficSystem` tem apenas OCCUPY/WORK/HOME, reservas locais e loop de spawn. Há risco de concorrência em múltiplas abas.
- `CityScene.tsx`: `previewZone` pode ser definido como null e posteriormente lido por `regionColor`; `GameHUD` publica preview de forma condicional e limpa seleção antes de aguardar confirmação. Causa provável do primeiro clique, a reproduzir.
- `CityScene.tsx` tem `LiveDayNightController` com iluminação contínua, mas `BuildingMesh` usa estágio de `state`; existem múltiplas fontes visuais. A causa exata do descompasso precisa de teste.
- `CameraController.tsx` só trata teclado; `ResourceBar.tsx` usa `flex-wrap` e cartões grandes; `GameHUD` oculta relógio em telas pequenas.
- `Bridge.tsx` usa `TILE_SIZE * 0.98` no tabuleiro e rampas rotacionadas; `TrafficSystem` usa alturas 0.72/0.12 independentes da superfície. Investigar frestas e desníveis.
- `types/city.ts` já tem `CitizenPost`, `CitizenOpinion`, `FundingLevel`, `maintenance` das vias. `calculateCitizenOpinion` no trecho inspecionado retorna menos dimensões do que a interface declara; conferir typecheck real. Não criar um segundo modelo paralelo.
- `server.ts` degrada estradas por tempo real desde último tick no carregamento e usa caminho distinto nas ações. `MayorPanel` mostra níveis 0/30/50/100 e bloqueios de importação. Corrigir a integração sem permitir gasto/recuperação duplicados.
- `types/game.ts` e `BuildMenu` já contêm `CAR_DEALERSHIP`, `BUILDING_SUPPLY_STORE`, `BUS_STOP`, `BUS_TERMINAL`, `BUS_BRIDGE` e as construções públicas listadas. Reutilizar, corrigir rótulos e migrar IDs legados com segurança.
- `Tile` possui apenas x/z, terreno e ocupação; `CityScene` posiciona construções em y=0. Relevo requer contrato compartilhado, não apenas mesh visual.

As evidências vêm da inspeção estática de arquivos do commit indicado; não foi executado o jogo nem a suíte de testes nesta sessão. Confirmar HEAD, stack traces e estado efetivo antes de aplicar correções.
