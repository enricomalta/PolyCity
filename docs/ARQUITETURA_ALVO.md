# Arquitetura-alvo — PolyCity rumo à 1.0.0

> 📋 Planejamento (2026-12-14). A arquitetura **real** está em `docs/ARQUITETURA.md`, que é a fonte da verdade sobre o código. Este documento descreve aonde a arquitetura deve chegar, de forma incremental, sem antecipar módulos.
> Decisões marcadas com ⏳ dependem do proprietário. Nenhuma migração, tabela ou dependência foi criada.

## 1. Ponto de partida (HEAD `f63c7eb`, newArena)

- **Stack:** Next.js 16 (App Router), React, Three.js/R3F, Firebase Auth e Firestore via Admin SDK no backend.
- **Rotas:**
  - `GET`/`POST /api/cities/[cityId]` (carregar e criar) e `POST /api/cities/[cityId]/actions` (`GameAction`);
  - `GET`/`POST /api/profile`.
- **Persistência:** um documento por cidade (`cities/{uid}`) com edificações, cidadãos, regiões, política e `terrainOverrides`. A escrita é transacional, com uma transação por requisição (Sprint 00.1). O tamanho L chega a cerca de 790 KB, perto do limite de 1 MiB (`docs/sprints/SPRINT_00.2.md` §4).
- **Lógica:**
  - `lib/game/server.ts` é monolítico: ações, ticks, migração e criação;
  - funções puras em `economy.ts`, `balance.ts`, `utilityNetwork.ts`, `traffic.ts`, `grid.ts`, `clock.ts` e `validation.ts`.
- **Mapa:** fixo em 32 × 32 (`GRID_SIZE`), com o inventário de dependências em `docs/EXPANSAO_TERRITORIAL.md` §1.

## 2. Monólito modular

Continua sendo **um único deploy Next.js**. O backend é organizado em módulos de domínio com fronteiras explícitas: cada módulo expõe tipos, comandos, consultas e eventos, e não acessa o armazenamento de outro módulo diretamente. Não haverá microsserviços sem evidência de necessidade (`docs/PLANO_ESCALABILIDADE.md`).

| Domínio | Responsabilidade | Sprint em que nasce (proposta) | Situação |
|---|---|---|---|
| City | cidade, seed, relógio, metadados, territórios | 00.3; territórios em 17.1 | 🟡 `server.ts` |
| Buildings | catálogo funcional, construção, ocupação, manutenção | 00.3 (extração) | 🟡 `buildings.ts`, `server.ts` |
| Infrastructure | vias, pontes, redes, conectividade, rotas | 00.4 (extração) | 🟡 `utilityNetwork.ts`, `traffic.ts` |
| Public Economy | orçamento, tributos, tesouro | ✅ Sprint 01 (`economy.ts`, `balance.ts`) | ✅ |
| Public Services | serviços operacionais, cobertura | 07 | 📋 |
| Business | empresas, empregos, comércio, indústria | 11 | 📋 |
| Citizens | identidade, ciclo de vida, opinião | 03, 13, 26 | 🟡 `citizens.ts` |
| Households | domicílios, família | 26 | 📋 |
| Life Simulation | necessidades, rotinas, controle individual | 21, 24 | 📋 |
| Interiors | interiores procedurais | 22 | 📋 |
| Furniture | catálogo e instâncias de mobília | 23 | 📋 |
| Personal Economy | contas, razão, patrimônio privado | 25 | 📋 |
| Crime / Police / Justice | eventos criminais, polícia, investigação, tribunais, prisões | 28–31 | 📋 |
| Politics / Governance | eleições, partidos, leis, regimes, ações de governo | 15, 34–36 | 📋 |
| Military | instituições militares | 37 | 📋 |
| Social Events | protestos, greves, revoltas, rede social | 13, 38 | 📋 |
| Simulation | motor determinístico, LOD, checkpoints, agendamento | 00.4 | 🟡 ticks de orçamento centralizados |
| Persistence | repositórios, transações, migrações, comandos | 00.3 | 🟡 Firestore |
| Security | autenticação, autorização, isolamento, validação | transversal | 🟡 `validation.ts`, regras deny-all |
| Observability | logs, métricas, traces, F3 | 00.5 | 🟡 painel F3 (cliente) |
| Rendering / Assets (cliente) | cena, chunks, LOD, Asset Registry | 17.2, 17.3, 19.1 | 🟡 cena única |

**Regra de evolução:** o módulo nasce na sprint que precisa dele. Antes disso existem, no máximo, contratos (tipos e interfaces) documentados.

## 3. Comandos, eventos e consultas

- **Comandos** (`game_commands`, que evoluem o `GameAction`): intenção do cliente, com `command_id` gerado pelo cliente para **idempotência** (⚠️ hoje não existe chave de idempotência, ver **AR-06**).
  - O servidor valida autenticação, autorização (dono da cidade, modo, papel no jogo), payload e regras.
  - Depois aplica de forma atômica.
- **Eventos de domínio:** fatos com timestamp, como `CitizenEmigrated`, `CrimeCommitted` ou `RegimeChanged`. Alimentam outros módulos (opinião, rede social) e o histórico. Apenas eventos relevantes são persistidos (§5).
- **Consultas:** leitura derivada. Um GET puro não fabrica eventos (regra já vigente na Sprint 07).

## 4. Motor de simulação (Sprint 00.4)

- **Função de avanço determinística:** `advance(estado, de, até, eventosAgendados, seed) → (estado', eventos)`.
  - Generaliza `applyPendingBudget`/`applyBudgetTicks`.
  - Particionar o intervalo não muda o resultado (propriedade já provada para o orçamento em ECO-13) para intervalos de até 24 h reais.
  - Acima disso, vale o limite financeiro offline (D-03).
- **Agendamento:** fila de próximos eventos (vencimento de parcela, eleição, fim de pena, mudança de rotina). O motor salta de evento em evento e não simula segundo a segundo.
- **Simulation LOD**, independente do Rendering LOD (`docs/RENDERIZACAO_E_LOD.md`):

  | Nível | Quem | Resolução |
  |---|---|---|
  | S0 — individual | cidadão controlado, cidadãos no interior aberto, participantes de eventos ativos | ações e necessidades por evento |
  | S1 — rotina | cidadãos com rotina relevante (trabalho, compras) | transições casa ↔ trabalho por horário, sem caminho detalhado |
  | S2 — agregado | demais cidadãos | coortes por bairro, classe e estado. Efeitos econômicos calculados em lote |

  **Invariante:** cidadãos fora da câmera continuam participando da economia. Mudar de LOD conserva totais (renda, consumo, população).
- **Web Workers no cliente:** somente para cálculo visual ou de prévia, e quando medições comprovarem ganho. O resultado autoritativo é sempre do servidor.
- **Offline:**
  - A reconciliação acontece no primeiro acesso (modelo atual).
  - **Limite aprovado (D-03):** os lançamentos financeiros (receitas e despesas) de uma ausência ficam limitados a 24 horas reais, sem piso negativo e sem perdão de dívida. O limite é contado por ausência do jogador, nunca por execução do agendador (`docs/sprints/SPRINT_01.md` §10).
  - **Desgaste e deterioração (D-10):** mesmo limite de 24 horas por período contínuo de ausência, preservando o desgaste acumulado, com âncora própria e idempotente. Relógio global e dia/noite ficam fora do limite.
  - **Atividade do jogador (D-15):** requisição automática, polling, reconexão e ações automáticas não encerram uma ausência. Os critérios confiáveis de atividade são definidos na 00.4.
  - Um *scheduler* de servidor é ⏳, avaliado na 00.4/00.5 conforme custo, por exemplo Supabase cron ou Edge Functions.
- **AR-01:** a ocupação e as transições de trabalho hoje dependem do cliente (`useGame.tsx` envia `OCCUPY`, `ARRIVE_WORK` e `ARRIVE_HOME` quando o carro animado chega). Na 00.4/03 o servidor passa a decidir, e o cliente apenas anima o que o servidor decidiu.

## 5. Persistência (Sprint 00.3 em diante)

**Não persistir:** cada movimento ou passo, animação, alteração visual, coordenada transitória ou segundo de fome e sono.

**Persistir:** alterações patrimoniais, eventos críticos, alterações permanentes, marcos temporais, dados de reconstrução, comandos autoritativos e históricos relevantes, com retenção definida.

**Técnicas:**
- persistência seletiva e operações em lote;
- *dirty tracking* (gravar só entidades alteradas) e *lazy persistence* (checkpoint do motor);
- idempotência e reconciliação temporal;
- transações atômicas e controle de concorrência: linha da cidade com `version` (otimista) ou `SELECT … FOR UPDATE` (pessimista). ⏳ A escolha é feita na 00.3 com teste de concorrência (CON-I).

**Dinheiro:**
- Hoje o caixa é um `number` arredondado em centavos (`toCents`).
- No PostgreSQL, a proposta é `bigint` em centavos (ou `numeric(14,2)`), para eliminar erro de ponto flutuante (**AR-04**).
- Exige paridade com a regra da Sprint 01: mesmos resultados em ECO/ECO-I/ECO-S.

## 6. Supabase e PostgreSQL (Sprint 00.3)

- **Banco relacional por domínio**, isolado por `city_id` em todas as tabelas de jogo. As chaves estrangeiras garantem integridade referencial: demolir não deixa relação inválida.
- **Acesso:**
  - O backend usa conexão de servidor (service role, só em variável de ambiente de servidor e nunca exposta ao cliente).
  - **RLS habilitado com deny-by-default** em todas as tabelas, equivalente às regras deny-all atuais do Firestore. Políticas de leitura direta do cliente só com justificativa.
- **Autenticação** ⏳, com duas opções:
  - (a) manter o Firebase Auth e validar o token no backend: migração menor;
  - (b) Supabase Auth: exige migrar as contas e o fluxo anônimo.
- **Arquivos:** GLB e texturas **nunca** ficam em registros relacionais, e sim em armazenamento estático ou object storage com CDN (`docs/PIPELINE_ASSETS.md`).
- **PostGIS:** só se consultas espaciais complexas o justificarem. Índices B-tree compostos `(city_id, chunk_x, chunk_z)` / `(city_id, x, z)` atendem ao início.
- **Migração de dados:**
  - Firestore → PostgreSQL por script idempotente, testado em emulador e banco local.
  - O cutover em produção só acontece com autorização expressa. As regras atuais do Firebase **não** mudam e o deny-all de produção é mantido até lá.
  - **Transição (D-14):** etapas E0–E4 com **uma única fonte autoritativa por etapa**, desenvolvimento e testes em banco local isolado, nenhum teste destrutivo no banco hospedado, sem escrita dupla indiscriminada e **sem fallback silencioso** após a migração definitiva. A seleção é feita por `PERSISTENCE_BACKEND` = `firebase` | `postgresql` (D-16) (`docs/sprints/SPRINT_00.3.md` §4.1).
- **Versão do esquema:** campo `schema_version` e migrações versionadas (⚠️ hoje não existe, ver **AR-05**).

## 7. Interiores e assets no cliente

- Cena principal (cidade) e cena interna (interior) independentes, ambas carregadas sob demanda.
- Componentes conceituais: `AssetRegistry`, `AssetManager`, `ResourceCache`, `ChunkManager`, `ChunkLoader`, `ChunkRenderer`, `LODManager` (nomes adaptáveis; `docs/CHUNK_STREAMING.md`, `docs/PIPELINE_ASSETS.md`).
- O catálogo funcional (`lib/game/buildings.ts`) é separado do catálogo de representação gráfica (Asset Registry). Trocar um modelo não altera capacidade, empregos, valor, identidade, coordenadas nem regras.

## 7.1 DebugTools (✅ Sprint 02.1)

Ferramenta de depuração e validação sobre o mesmo motor do jogo (`docs/DEBUGTOOLS.md`). Pontos que a arquitetura-alvo deve preservar:
- **Interfaces de domínio, sem duplicar o motor:** o motor de cenários (`lib/debug/server/engine.ts`) opera sobre o `CityDoc` com as funções exportadas de `lib/game/server.ts` (`reconcileCityDoc`, `applyActionToCityDoc`, `buildNewCityDoc`, `settleHousehold`, `cityDocToState`) e `EngineOptions` (coeficientes, fluxos, congelamentos, aleatoriedade com semente). A 00.4 deve manter essas costuras ao extrair o motor de simulação.
- **Persistência trocável:** só `lib/debug/server/service.ts` fala com o Firestore (três coleções de documentos JSON). Na 00.3 o serviço ganha um adaptador PostgreSQL (tabelas `debug_sandboxes`, `debug_snapshots`, `debug_users` com JSONB e RLS deny-by-default) sem mudar engine, contratos nem UI.
- **Contratos para a 00.4:** o relógio virtual do cenário (`SandboxSimState`: âncora real/virtual, velocidade, pausa) e o log de comandos com instante simulado são a base do "rebobinar por replay", hoje bloqueado. O KD-06 não muda fora da 00.4.

## 8. Segurança

- Autenticação e autorização em cada comando, com isolamento entre jogadores (RLS e checagem de dono) e validação de propriedade de objetos e imóveis.
- **Permissões por papel e modo de jogo**, validadas no servidor:
  - prefeito: comandos administrativos;
  - cidadão controlado: só os seus bens e ações;
  - inspeção: só leitura, limitada pelo regime.
- **Permissão fictícia ≠ permissão técnica:** um ditador no jogo continua sendo um usuário comum do sistema.
- Prevenção de duplicação de objetos e de comandos financeiros (idempotência + transação) e de manipulação de saves (o servidor é a única fonte e o cliente não envia estado).
- Detalhes e lista de verificação: `docs/API_E_SEGURANCA.md` §10.

## 9. Achados arquiteturais (registrados nesta análise; nada foi corrigido)

| ID | Achado | Evidência | Tratamento proposto |
|---|---|---|---|
| AR-01 | Imigração (`OCCUPY`) e estados de trabalho (`ARRIVE_WORK`/`ARRIVE_HOME`) disparados pelo cliente ao fim da animação | `hooks/useGame.tsx` L505/536/563; `TrafficSystem.tsx` `tripType` | 00.4 (motor) e 03 (imigração válida): o servidor decide e o cliente anima |
| AR-02 | Cidade inteira num documento (limite de 1 MiB; L ≈ 790 KB) | `docs/sprints/SPRINT_00.2.md` §4 | 00.3 (modelo relacional) |
| AR-03 | Mapa de tamanho fixo em 8 módulos | `docs/EXPANSAO_TERRITORIAL.md` §1 | Contrato de coordenadas globais (00.3/17); expansão em 17.1 |
| AR-04 | Caixa em ponto flutuante arredondado em centavos | `toCents` em `economy.ts` | Centavos inteiros no banco (00.3), com paridade |
| AR-05 | Sem versão de esquema | `docs/MODELO_DE_DADOS.md` §8 | `schema_version` + migrações versionadas (00.3) |
| AR-06 | Ações sem chave de idempotência (repetir a requisição repete o efeito, por exemplo o débito de construção) | sem `commandId` em `GameAction` | `command_id` + `game_commands` (00.3/00.4) |
| AR-07 | `server.ts` monolítico (ações, ticks, migrações, criação) | `lib/game/server.ts` | Extração gradual por domínio (00.3/00.4), sem mudar comportamento |
| AR-08 | Borda do mapa = conexão externa (importação e exportação, chegada de imigrantes) | `isMapEdge` em `traffic.ts` e `utilityNetwork.ts` | Redefinir "borda" como borda do território adquirido ou ponto de conexão regional (17.1) |
