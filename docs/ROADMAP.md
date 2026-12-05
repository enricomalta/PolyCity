# Roadmap PolyCity — 0.6.0.2 → 0.7.0 → 0.8.0

| Sprint | Entrega | Dependência |
|---|---|---|
| 00 | Documentação, testes automatizados, CI e baseline | Baseline 0.6.0.2 |
| 00.1 | Saneamento técnico: typecheck, lint, concorrência, validação, perfil, emulador, regras, E2E, CI | 00 (aprovação parcial) |
| 00.2 | Otimização de desempenho: luzes noturnas sem recompilar shaders (P1), memo da cena (P4), cache de rotas (P5), `deriveState`/redes (P6), painel F3 | Diagnóstico de desempenho |
| 01 | Economia, arrecadação, base temporal e orçamento | 00, 00.1 e 00.2 aprovadas |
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

A Sprint 00 é o gate obrigatório de preparação; não altera gameplay ou versão. A Sprint 00.1 (inserida após a aprovação parcial da 00) resolve os bloqueios técnicos do relatório da 00, também sem alterar gameplay ou versão; ver `docs/sprints/SPRINT_00.1.md`. A Sprint 00.2 (inserida após `docs/DIAGNOSTICO_DESEMPENHO.md`) aplica só as otimizações autorizadas P1, P4, P5 e P6 e corrige o painel F3, sem mudar gameplay, visual ou versão; P2 (instancing), P3 (sombras) e P7 (respostas parciais) ficam como propostas, ver `docs/sprints/SPRINT_00.2.md` §5. Os defeitos remanescentes foram distribuídos entre as sprints na consolidação da baseline (tabela abaixo e `docs/BASELINE_0.6.0.2.md` §9.4). Todas as demais sprints devem manter a suíte cumulativa e a documentação técnica estabelecidas nela.

## Defeitos conhecidos remanescentes (consolidação da baseline 0.6.0.2)

Distribuição definida pelo proprietário. Cada KD tem um par evidência + `it.fails` em
`tests/regression/pending/`. A sprint de destino corrige o defeito e **promove** o teste
para o gate (protocolo em `docs/TESTES.md`). Nenhum deles foi corrigido nas Sprints
00/00.1.

| KD | Defeito | Sprint |
|---|---|---|
| KD-01 | Relógio perde 1 min em fronteiras exatas de segundo | **02** |
| KD-02 | Gabinete prevê arrecadação contando casas vagas | **01** |
| KD-03 | Spawn de moradores ignora energia/água | **03** |
| KD-04 | `calculateCitizenOpinion` devolve 6 de 12 dimensões | **13** |
| KD-06 | Desgaste das vias depende do padrão de acesso | **07** |
| KD-12 | `MOVE` ignora a regra de terreno no servidor | **03** |
| KD-13 | `/game` trata qualquer erro de carga como "cidade não criada" | **01** |
| KD-14 | Save sem `prices` + cidadãos → 500 no carregamento | **01** |
| KD-19 | Mensagem do `MOVE` com texto corrompido (U+FFFD) | **03** |

Na **Sprint 03**, a correção do KD-12:

- deve valer para **todas as construções** e para as ações que posicionam
  construções (BUILD e MOVE);
- deve cobrir validação de terreno, ocupação e conectividade (vias e utilidades);
- deve vir de uma regra única no servidor;
- **não** pode antecipar o relevo da 0.8 (Sprints 17–20).

O KD-19 acompanha o KD-12, porque é a mensagem do mesmo ramo `MOVE`.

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
