# DebugTools — God Mode, Simulation Control Center e Runtime Editor (Sprint 02.1)

> Estado: **implementado na Sprint 02.1, AGUARDANDO VALIDAÇÃO**. Documentos relacionados:
> - `docs/DEBUGTOOLS_MODULOS.md`: matriz de módulos, comandos, parâmetros, eventos, inspetores, presets e God Mode;
> - `docs/DEBUGTOOLS_CONTRATOS.md`: formatos JSON A (patch), B (cenário) e C (regressão);
> - `docs/DEBUGTOOLS_SEGURANCA.md`: ativação, autorização, isolamento e limites;
> - `docs/DEBUGTOOLS_TESTES.md`: testes automatizados e roteiro manual;
> - `docs/PROMPT_MESTRE.md`, seção "Integração com DebugTools": regra permanente para as sprints futuras.

## 1. O que é

Ferramenta interna de manipulação, depuração e validação das mecânicas do PolyCity, aberta com **F4**. É independente do painel de desempenho **F3** (`components/ui/DevTools.tsx`): os dois podem ficar abertos juntos.

A ferramenta **não** é um editor de banco. Ela:
- opera só sobre **cenários experimentais** isolados do servidor (`debugSandboxes/`); cidades reais de jogadores nunca recebem escrita;
- executa só comandos de uma **allowlist** registrada, cada um com handler real no motor de cenários, que reutiliza as regras do jogo;
- mostra **bloqueadas** as categorias de sprints futuras, com sprint, versão, dependências e critério de desbloqueio. Nenhum controle falso.

## 2. Ativação

1. No servidor: `DEBUGTOOLS_ENABLED=true` e o uid da conta em `DEBUGTOOLS_ALLOWED_UIDS` (`docs/DEBUGTOOLS_SEGURANCA.md`). Vazio = desligado. `NODE_ENV` não habilita nada.
2. No jogo (`/game`): pressionar **F4**. O painel consulta `GET /api/debug` e mostra o selo de acesso (`desativado`, `sem permissão`, `somente leitura` ou `acesso completo`).
3. Sem autorização, o registro continua navegável (documentação viva) e nenhum comando de servidor é habilitado. Os controles **locais** de visualização (relógio visual, câmera) exigem a permissão `debug:visual`, que vem do servidor.

## 3. Interface (F4)

| Área | O que faz |
|---|---|
| Barra lateral | Categorias na ordem do roadmap (DebugTools, Simulação, Economia, População, Recursos, Cidade, Serviços, Visual, Sociedade, Cidadão, Território, Política, Ordem, Plataforma), com estado de cada módulo |
| Busca global | Sem acento; encontra módulos (inclusive bloqueados), comandos e parâmetros |
| Favoritos | Estrela por módulo, salva no navegador (`polycity.debugtools.favorites`) |
| Cenário ativo | Criar (em branco, cópia somente leitura da própria cidade, importação), carregar, renomear, recalcular, excluir; até 5 por usuário |
| Módulo | Descrição, dependências, parâmetros (valor do código e valor do cenário), formulários de comando gerados pelo registro, controles bloqueados por item |
| Inspetor | Cidadãos, construções, vias e bairros do cenário, com ações registradas (ex.: focar câmera, despejar, fechar) |
| Histórico e console | Histórico do servidor (comando, origem, resultado, instante real e simulado) e console local da sessão |
| Janela | Minimizar, expandir, redimensionar; não bloqueia a cena |

Quando o relógio visual não está em "real", um indicador fixo aparece no canto da tela com o botão **Voltar ao real**.

## 4. Cenários experimentais

- **Origem:** em branco (mesma criação de cidade do jogo, `buildNewCityDoc`, começa pausado), **cópia da minha cidade** (leitura única de `cities/{uid}`; a cidade real não muda) ou **importação** de arquivo B.
- **Relógio virtual:** cada cenário tem âncora real/virtual, velocidade (0,5× a 60×) e pausa. As consequências são processadas pelo mesmo `reconcileCityDoc` do jogo, com o instante virtual.
- **Histórico:** cada comando registra id, origem (`ui`, `import`, `replay` ou `scenario`), argumentos, resultado, revisão, instante real e instante simulado. Os comandos que alteram estado e são reexecutáveis entram no log de replay (`commandLog`).
- **Snapshots:** "initial" (base da exportação, não pode ser excluído), até 10 manuais e 10 níveis de desfazer/refazer. Restaurar **pausa** o relógio e devolve o estado inteiro. Nenhum timestamp é subtraído.
- **Integridade:** depois de cada comando, as invariantes (integridade referencial, ids únicos, casas ocupadas com moradores, caixa finito, limite de cidadãos, construções no mapa) são verificadas. Um comando que **aumenta** as falhas é recusado, e o estado volta ao anterior.

## 5. Controles reais por área

Detalhe completo em `docs/DEBUGTOOLS_MODULOS.md`. Resumo:

| Área | Controles |
|---|---|
| Tempo | pausar, retomar, velocidade, avançar minutos→anos, N ticks de 30 s, ir para hh:mm (sempre o próximo; nunca retrocede), ir para o dia. Cada salto escolhe **o que processar**: economia, desgaste, rotina dos cidadãos; e a granularidade (salto único, passos de 1 h ou 1 dia) |
| Economia | adicionar/remover/definir/zerar caixa; N ciclos de orçamento sem mover o relógio; congelar receitas ou despesas; alíquotas e verbas pela ação real `SET_POLICY` |
| Balanceamento | substituir os 7 coeficientes da Sprint 01 **só no cenário** (efeito real no próximo lançamento); restaurar um ou todos; aplicar patch A |
| População | preencher até N cidadãos pelo motor real (`settleHousehold`), despejar famílias ou um prédio; override de felicidade explícito e reversível |
| Construções e vias | construir, demolir, fechar/abrir pelas ações do jogo; desgaste de via com os limites do motor |
| God Mode | construção gratuita, dinheiro ilimitado, desgaste congelado, cidadãos congelados — cada opção declara regras suspensas, escopo e término |
| Eventos | choque orçamentário, dano às vias, onda de imigração, êxodo (reais); crime, corrupção, protesto, epidemia, incêndio, crise bancária, eleição, golpe (bloqueados) |
| Cenários e regressão | presets, importação/exportação B com prévia, execução de perfis C com invariantes e tolerâncias |
| Visual (local) | relógio visual real/fixo/acelerado (só céu, luz e janelas; não toca HUD, servidor nem caixa) e foco de câmera |

## 6. Validação da Sprint 02 com o DebugTools

O relógio **visual** (`lib/debug/visualClock.ts`) permite validar o dia/noite da Sprint 02 sem esperar 11 minutos reais:
- **Fixo** em 18:30, 19:00, 20:00, 05:30… mostra a aparência exata do horário;
- **Acelerado** (ex.: 30× a partir de 17:50) mostra o entardecer contínuo e as janelas acendendo em degraus;
- **Aplicar ao céu o horário do cenário** usa o relógio virtual do cenário ativo.

A cena usa `getDayNightState(start, visualClockNow(start, Date.now()))`. No modo "real", o resultado é exatamente o da Sprint 02 (CLK-29). HUD, `SYNC_TIME_STAGE` e servidor continuam no relógio real (CLK-31).

## 7. Arquitetura

```
components/debug/   DebugTools.tsx (painel F4), CommandForm.tsx, panels.tsx, useDebugTools.ts
app/api/debug/      route.ts — GET (status, cenário, exportação) e POST (envelope de comando)
lib/debug/
  registry/         modules.ts (módulos, eventos, inspetores, presets), commands.ts, parameters.ts, index.ts
  validation.ts     allowlist do envelope e dos argumentos (antes de qualquer leitura no banco)
  contracts.ts      JSON A/B/C, validadores, chaves proibidas, tolerâncias
  time.ts           relógio virtual do cenário; visualClock.ts — relógio visual local
  invariants.ts     invariantes de integridade; exporters.ts — geração de A/B/C
  server/           access.ts (autorização), rateLimit.ts, engine.ts (motor de cenários), service.ts (persistência)
```

- **Sem duplicar o motor:** `engine.ts` chama `reconcileCityDoc`, `applyActionToCityDoc`, `buildNewCityDoc`, `settleHousehold` e `cityDocToState` de `lib/game/server.ts`, com `EngineOptions` (coeficientes, congelamentos, aleatoriedade com semente). Sem opções, o jogo se comporta exatamente como antes.
- **Determinismo:** cada comando usa um gerador com semente derivada de `city.seed`, da posição no log e do próprio comando. O replay de um cenário B reproduz o estado final. O jogo real continua usando `Math.random`.
- **Persistência:** só `service.ts` fala com o banco. Na Sprint 00.3, ele ganha o adaptador PostgreSQL sem mudar engine, contratos nem UI (`docs/ARQUITETURA_ALVO.md` §7.1).

## 8. Bloqueado de propósito

| Item | Motivo | Sprint |
|---|---|---|
| Rebobinar para instante simulado arbitrário (replay) | Exige log de eventos e contratos temporais autoritativos | 00.4 |
| Testes do KD-06 sob salto de tempo; limite offline de 24 h | Contrato do KD-06 só muda na 00.4 (D-13) | 00.4 |
| População de 10 mil a 100 mil | Documento único do Firestore (1 MiB); exige PostgreSQL e chunks | 00.3 / 17.x |
| Persistência PostgreSQL | Migração | 00.3 |
| Todas as categorias futuras | Mecânica inexistente | conforme `docs/DEBUGTOOLS_MODULOS.md` |
