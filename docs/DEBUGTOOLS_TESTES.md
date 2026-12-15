# DebugTools — testes (Sprint 02.1)

> Comandos: `pnpm test` (unit + integration + regression-pending), `pnpm test:matrix` (seção "DebugTools (Sprint 02.1)" da matriz). Roteiro manual: `docs/ROTEIRO_VALIDACAO_MANUAL.md` §10.

## 1. Unidade — `tests/unit/debugtools.test.ts`

| ID | Regra |
|---|---|
| DBG-01 | Ids únicos e referências cruzadas válidas (módulo ↔ comando ↔ parâmetro ↔ evento) |
| DBG-02 | Todo módulo tem nome, descrição, sprint, versão, dependências e critério |
| DBG-03 | Módulos bloqueados não têm comandos nem parâmetros (nenhum controle falso) |
| DBG-04 | Categorias do roadmap visíveis desde a v1 com a sprint correta |
| DBG-05 | Desbloqueio progressivo: mecânicas existentes ativas; controles 00.3/00.4 bloqueados por item |
| DBG-06 | God Mode declara regras suspensas, escopo e término |
| DBG-07 | Parâmetros de balanceamento apontam para os coeficientes reais, com o valor de fábrica |
| DBG-08 | Busca global sem acento encontra módulos bloqueados e comandos |
| DBG-09 | Presets e inspetores só usam comandos registrados |
| DBG-10 | Comando desconhecido, campos extras e argumentos fora do esquema são recusados |
| DBG-11 | Tipos, faixas e opções dos argumentos |
| DBG-12 | Comandos de cliente nunca são aceitos pelo servidor; comando de cenário exige `sandboxId` |
| DBG-13 | Pausado congela; velocidade multiplica; reancorar preserva o instante |
| DBG-14 | Próximo hh:mm nunca é zero nem negativo; dia passado → `null` |
| DBG-15 | Salto em passos cobre exatamente o total |
| DBG-16 | Gerador com semente é determinístico e em [0, 1) |
| DBG-17 | Integridade referencial, ids duplicados e casas ocupadas sem moradores |
| DBG-18 | Patch A contém só diferenças efetivas, com origem, unidade e autoridade |
| DBG-19 | Importação valida versão, commit, ids, faixas e valor anterior; nunca executa código |
| DBG-20 | Credenciais e identidade são detectadas em qualquer profundidade |
| DBG-21 | Cenário B e perfil C recusam formato errado e comandos fora da allowlist |
| DBG-22 | Tolerâncias absolutas e relativas |
| DBG-23 | Exige `DEBUGTOOLS_ENABLED=true` exato **e** uid na allowlist; `NODE_ENV` não conta |
| DBG-24 | Limite de taxa por janela e por usuário |
| DBG-25 | `docs/DEBUGTOOLS_MODULOS.md` documenta todo módulo, comando, parâmetro e evento, com o estado do registro |
| DBG-26 | (prompt 18) Tabela de compatibilidade coerente com o registro: 02.1.0/02.1.1/02.1.2 = 42/43/44 comandos; última linha = versão atual |
| DBG-27 | (prompt 18) Arquivos A, B e C **reais** exportados por cada versão (fixtures) são aceitos; aviso de versão só nos antigos |
| DBG-28 | (prompt 18) Comando, evento, parâmetro e argumento validados pela versão do arquivo; perfil C não embute cenário mais novo |
| DBG-29 | (prompt 18) Versão ausente, malformada, futura ou desconhecida → erro nos três formatos |
| CLK-29 | Relógio visual em "real" devolve exatamente o instante real (Sprint 02 intacta) |
| CLK-30 | Fixo mantém o horário; acelerado avança `speed×` a partir do horário escolhido |
| CLK-31 | Só o céu e as janelas consomem o relógio visual (HUD, sincronização e servidor não) |

## 2. Integração — `tests/integration/debugtools.test.ts`

Chamam o route handler real (`app/api/debug/route.ts`) com o Firestore em memória (`tests/support/fakeFirestore.ts`, agora com `Transaction.delete`).

| ID | Regra |
|---|---|
| DBG-I-01 | Sem `DEBUGTOOLS_ENABLED`, tudo fica desativado e nada é gravado |
| DBG-I-02 | `NODE_ENV=development` sozinho não habilita |
| DBG-I-03 | Habilitado, mas uid fora da allowlist → `403 FORBIDDEN` |
| DBG-I-04 | Papel somente leitura não cria cenário |
| DBG-I-05 | Sem token → `401`; token inválido → `401` |
| DBG-I-06 | Comando fora da allowlist, campo extra, JSON inválido e comando de cliente → `400` |
| DBG-I-07 | Limite de taxa por usuário → `429` |
| DBG-I-08 | Cenário em branco grava só em `debug*`; `cities/` e `users/` intactos |
| DBG-I-09 | Cópia da minha cidade não altera a cidade real |
| DBG-I-10 | Outro usuário autorizado não acessa o cenário alheio |
| DBG-I-11 | Rotas do jogador continuam iguais e nunca tocam `debug*` |
| DBG-I-12 | Ajustar saldo (adicionar/remover/definir/zerar) é exato e entra no histórico |
| DBG-I-13 | `commandId` repetido não duplica o efeito |
| DBG-I-14 | Revisão esperada divergente → `409` sem alterar nada |
| DBG-I-15 | Avançar 1 dia aplica 48 lançamentos; sem economia o caixa não muda |
| DBG-I-16 | Congelar despesas mantém o caixa; balanceamento substituído muda o custo real |
| DBG-I-17 | Patch A validado é aplicado; item com reinício é recusado |
| DBG-I-18 | Ciclos manuais não movem o relógio |
| DBG-I-19 | Alíquota e verba passam pela ação real `SET_POLICY` |
| DBG-I-20 | Ir para 18:00 nunca retrocede; ir para dia passado é recusado |
| DBG-I-21 | Pausar congela; retomar a 10× avança 10 min de jogo por minuto real |
| DBG-I-22 | 1 tick = 30 s; salto em passos diários equivale ao agregado no caixa sem moradores |
| DBG-I-23 | População sintética e remoção preservam a integridade referencial |
| DBG-I-24 | `OCCUPY` real funciona na cópia com redes; override de felicidade é explícito |
| DBG-I-25 | Construção com caixa negativo é recusada; com construção gratuita não cobra |
| DBG-I-26 | Dinheiro ilimitado fixa o caixa e restaura o anterior ao desligar |
| DBG-I-27 | Desgaste de via segue os limites do motor; evento de dano é registrado |
| DBG-I-28 | Restaurar snapshot volta o estado inteiro e pausa o relógio (sem subtrair timestamps) |
| DBG-I-29 | Desfazer e refazer; comando novo invalida o refazer |
| DBG-I-30 | Excluir cenário remove os documentos `debug*` e mantém o resto |
| DBG-I-31 | Limite de 5 cenários por usuário |
| DBG-I-32 | Cenário exportado (B) não contém credenciais nem uid |
| DBG-I-33 | Importar com replay reproduz o estado final esperado |
| DBG-I-34 | Importação inválida é recusada com prévia de erros, e nada é criado |
| DBG-I-35 | Perfil de regressão (C) passa; resultado adulterado falha |
| DBG-I-36 | Presets usam comandos reais |
| DBG-I-37 | Todo comando de servidor do registro tem execução real (nenhum controle falso) |
| DBG-I-38 | Coeficientes padrão continuam idênticos aos da Sprint 01 |
| DBG-I-39 | Desempenho: 2.000 cidadãos sintéticos + 1 ano em passos diários em < 20 s e documento < 900 KB (medido: ~6 s no sandbox) |

## 3. DOM — `tests/unit/components/debugtools.dom.test.tsx`

| ID | Regra |
|---|---|
| UI-45 | F4 abre o DebugTools, F3 abre o DevTools, e os dois convivem abertos |
| UI-46 | Servidor desativado → aviso, registro navegável e nenhum comando habilitado |
| UI-47 | Todas as categorias visíveis; módulo bloqueado mostra a sprint e nenhum controle |
| UI-48 | Relógio visual fixo muda só a aparência (indicador) e volta ao real |
| UI-49 | Comando de servidor envia `commandId`, `sandboxId` e revisão esperada; argumento inválido nem sai do navegador |

### 2.1 Integração — `game.action` (`tests/integration/debugtools.test.ts`)

| ID | Regra |
|---|---|
| DBG-I-40 | BUILD, ROTATE, MOVE, SET_TERRAIN, DEMARCATE/DELETE_REGION, CLOSE/OPEN, VACATE, DEMOLISH, SET_POLICY e RENAME_CITY mudam só o cenário (revisão +1, histórico); cidade oficial byte a byte igual e sem escrita |
| DBG-I-41 | OCCUPY, ARRIVE_*, SYNC_TIME_STAGE recusadas; ação inválida/desconhecida → 400; revisão inalterada |
| DBG-I-42 | Desfazer/refazer de `game.action`; exportação B contém `game.action` e o replay reproduz a construção |

## 3.1 Cenário ativo no jogo — `tests/integration/active-scenario.test.tsx` (ASC) e `tests/unit/activeScenario.test.ts` (ASU)

ASC usa a árvore real do jogo (GameProvider, GameHUD, F4, indicador, Gabinete) em DOM com o transporte ligado aos route handlers reais e ao motor real (Firestore em memória). A sonda da cena calcula o que o Canvas desenha com as mesmas funções.

| ID | Regra (comportamento exigido) |
|---|---|
| ASC-01 | (1, 2) Criar/selecionar carrega o cenário no jogo (nome, HUD, indicador); ajuste de caixa aparece no HUD |
| ASC-02 | (3, 4, 5) Pausado: relógio do HUD, do indicador e céu parados; retomar continua 1×; 10× acelera 10× |
| ASC-03 | (6) Preset Entardecer → céu, luz dos prédios e relógio do HUD às 18:00 do cenário |
| ASC-04 | (7, 8, 10) Desgaste 100 → via CLOSED na cena; 0 → REGULAR; restaurar snapshot devolve o estado renderizado |
| ASC-05 | (9) Construir pelo fluxo normal vai para o cenário (`game.action`); nenhuma requisição a `/api/cities/*` |
| ASC-06 | Gabinete: salvar impostos com cenário ativo altera só o cenário |
| ASC-07 | (11, 12) Sair volta à cidade oficial intacta (relida do servidor); nada experimental gravado; fechar o F4 não descarrega |
| ASC-08 | (13) Requisição pendente antiga é descartada; resposta após sair não reativa o cenário |
| ASC-09 | (13) Outra aba altera o cenário → esta sincroniza; revisão velha → 409 sem aplicar duas vezes; escopo por aba |
| ASC-10 | (13) OCCUPY/ARRIVE_* e SYNC_TIME_STAGE **avulsas** não saem com cenário ativo; voltam a funcionar na oficial (no cenário, as chegadas do tráfego saem em lote — ASC-16) |
| ASC-11 | F5 na mesma aba reabre o cenário; cenário excluído → volta à oficial |
| ASC-12 | Integridade: 4 órfãos criados pela ação oficial DEMOLISH aparecem no cenário com origem "cidade oficial"; indicador recolhido por padrão, expande e mostra tipo, entidade e descrição de cada item real |
| ASC-13 | (prompt 13) 5 cenários seguidos pela UI, inclusive com outro cenário ativo e rodando: exatamente as 4 inconsistências da oficial em cada um, mesmos ids sem duplicatas, indicador e lista = `debugSandboxes/*`.integrity, oficial intacta |
| ASC-14 | (prompt 13) 32 inconsistências: todas no DOM dentro de contêiner rolável próprio (`dbg-state-details`, `overscroll-contain`), barra superior limitada (`max-h-[55%]`), roda não vaza do painel; Copiar JSON leva o relatório completo |
| ASC-15 | (prompt 14) 70 inconsistências (> 50 guardadas): indicador com total real, aviso "Mostrando 50 de 70", Copiar JSON busca todas as páginas (`complete`), lista passa a 70 |
| ASC-16 | (prompt 17) Chegadas do tráfego com cenário ativo saem em **um** comando `traffic.completeTrips`; pausado → recusado sem gravar; retomado → casa ocupada e população maior no estado do jogo; lote de outra fonte não é enviado; oficial intacta |
| ASU-01..05 | `sourceNow` (sem cenário, pausado, velocidade), reconciliação por revisão, `sessionStorage` validado, relógio visual segue a fonte |
| ASU-06..07 | `diagnoseIntegrityOrigin`: OFFICIAL_CITY / SCENARIO / UNKNOWN, sem alterar dados |
| ASU-09 | (prompt 14) `checkIntegrity` com `total`/`truncated`/`storedLimit` reais; `integrityTotal` compatível com relatórios antigos; diagnóstico de origem com a oficial completa |
| ASU-08 | `buildIntegrityReportJson`: todas as inconsistências, totais por código e origem, contagem da oficial sem o teto de 50 |

Prompt 17 — tráfego e câmera (fora do prefixo DBG, agrupados nas áreas da matriz):
- **CID-T-01..17** (`tests/unit/trafficController.test.ts`): rotas internas sem borda, redes desconexas, imigração só com borda + redes, um veículo por chave, confirmação pelo estado, espera crescente, falha de entrega, cancelamentos, limite de 20, sem acúmulo em 1000 ciclos, pausa, velocidade, quem continua em trânsito após a virada.
- **CID-V-01..06** (`tests/integration/traffic-trips.test.ts`): controlador real × `/api/debug` e `/api/cities` reais — cenário em branco com infraestrutura construída pelas ações reais (ocupação, cidadãos, população), ciclo completo de ida e volta com pausa, avanço manual e retomada, histórico acumulado, validação do lote, cidade oficial com rede interna, exportar/replay.
- **UI-C-01..09** (`tests/unit/components/cameraFocus.dom.test.ts`): foco/enquadramento com câmera e OrbitControls reais (inércia real).

Prompt 18 — compatibilidade, cidadãos sem rota e replay:
- **DBG-I-47..49** (`tests/integration/debugtools-compat.test.ts`): para 02.1.0, 02.1.1 e 02.1.2, importação do cenário B real com replay **exato**, regressão C real aprovada e patch A real aplicado pela rota `/api/debug`.
- **DBG-I-50:** arquivo 02.1.0 com comando de 02.1.2, perfil de versão futura e patch de versão desconhecida → recusados, nada criado.
- **DBG-I-51:** limite de 500 operações: no limite o cenário continua exportável; acima, aviso no histórico, `commandLogDropped`, exportação 409; desfazer reabilita.
- **UI-50/50b** (`tests/unit/components/replayLog.dom.test.tsx`): painéis B/C mostram "Registro de replay: N/500" e alerta explícito no corte.
- **UI-51** (`tests/unit/components/inspectorHome.dom.test.tsx`, prompt 19): Inspetor mostra moradia inexistente como inconsistência, mesmo com estado HOME.
- **CID-R-01..07** (`tests/unit/commuteRoutes.test.ts`) e **CID-V-07..08** (`tests/integration/traffic-trips.test.ts`): cidadãos sem rota — ver `docs/TESTES.md`.

DBG-I-44..46 (prompt 14):
- **DBG-I-44:** a recusa usa a contagem real acima do limite de 50 guardados; com a regra antiga, demolir casa ocupada passava.
- **DBG-I-45:** `GET ?integrity=all` paginado, validado, isolado e sem escrita.
- **DBG-I-46:** documento no formato anterior continua legível, com `total` recalculado.
- Desde o prompt 21 (KD-22 corrigido), DBG-I-44 e DBG-I-46 estão em `tests/integration/debugtools-integrity-guard.test.ts`. O comando que piora a integridade passou a ser **simulado** ("Ajustar saldo" com valor-sentinela injeta 4 órfãos), porque o DEMOLISH não cria mais órfãos. DBG-I-44 também verifica que demolir a casa ocupada no cenário **não** piora a integridade.

DBG-I-43 (`tests/integration/debugtools.test.ts`, prompt 13): 5 cenários `cloneOwnCity` seguidos da mesma oficial com 4 inconsistências → 4 em cada um (resposta e documento persistido), 8 ids únicos iguais aos da oficial, cenário anterior avançado 1 dia entre as criações, `cities/{uid}` igual e sem escrita.

## 4. Não executado no sandbox

- E2E (Playwright), WebKit e Firestore Emulator: rodam na CI; o DebugTools não adicionou casos E2E nem de emulador (as regras do Firestore não mudaram). E2E em navegador do cenário ativo: não automatizado (o F4 exige uid na allowlist e o navegador cria contas anônimas com uid aleatório); roteiro manual §11.
- Desempenho em GPU real do relógio visual acelerado: roteiro manual §10.

## 5. Regra para as sprints futuras

Cada sprint que desbloqueia um módulo ou comando adiciona, no mínimo:
1. caso de registro (o DBG-03/DBG-I-37 já impedem controle sem handler);
2. caso de efeito real no cenário (`DBG-I-xx`), comparando com a regra do jogo;
3. caso de integridade e, se o comando for reexecutável, de replay (B) e de regressão (C);
4. atualização de `docs/DEBUGTOOLS_MODULOS.md` (o DBG-25 falha se faltar).
