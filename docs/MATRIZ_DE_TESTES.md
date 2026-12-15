# Matriz de testes — resultado real

> Arquivo GERADO por `scripts/test-matrix.mjs` (`pnpm test:matrix`). Não editar à mão.
> Gerado em 2026-12-15T18:02:31.594Z · Vitest: 663 aprovados, 0 falhos, 0 pulados, 663 no total.
> Os casos de `tests/regression/pending` marcados como "falha esperada" usam `it.fails`: a regra desejada ainda não é atendida (ver docs/BASELINE_0.6.0.2.md).
> E2E (Playwright) e emuladores (projetos `emulator` e `auth-emulator`) NÃO são executados por este comando: estão listados na última seção, com o último resultado real registrado (pendentes marcados como NÃO EXECUTADO).

## Relógio e tempo (40)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| CLK-I-01 | CLK-I-01: relógio da resposta deriva de clockStartedAt (07:00 → 18:00 em 11 min reais) | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| CLK-I-02 | CLK-I-02: save sem clockStartedAt recebe o instante atual (relógio reinicia às 07:00) | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| TIM-01 | TIM-01: advanceGameTime converte ms reais em minutos inteiros (1 min real = 1 min) | `tests/unit/catalog.test.ts` | ✅ aprovado |
| CLK-01 | CLK-01: configuração padrão é 24 min reais por dia, iniciando às 07:00 | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-02 | CLK-02: 1 segundo real avança exatamente 1 minuto de jogo (meio de cada segundo, 3 dias) | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-03 | CLK-03: frações de segundo não avançam o minuto (floor) | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-04 | CLK-04: 24 minutos reais equivalem a 1 dia de jogo | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-05 | CLK-05: virada de hora e de dia (23:59 → 00:00 do dia 2) | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-06 | CLK-06: tempo offline é reconstruído só a partir do timestamp (sem estado acumulado) | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-07 | CLK-07: instante anterior ao início não produz tempo negativo | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-08 | CLK-08: aceita configuração injetável (relógio parametrizável) | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-09 | CLK-09: minuto 0 → NIGHT | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-09 | CLK-09: minuto 359 → NIGHT | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-09 | CLK-09: minuto 360 → DAY | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-09 | CLK-09: minuto 720 → DAY | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-09 | CLK-09: minuto 1079 → DAY | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-09 | CLK-09: minuto 1080 → NIGHT | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-09 | CLK-09: minuto 1439 → NIGHT | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-10 | CLK-10: normaliza minutos fora de 0..1439 (negativos e > 1 dia) | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-11 | CLK-11: transição dia→noite ocorre 11 min reais após o início (07:00 → 18:00) | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-14 | CLK-14: 1 s real = 1 min exato em toda fronteira de segundo (3 dias; ex-KD-01) | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-15 | CLK-15: fronteiras exatas também valem longe da época e em décadas de jogo contínuo | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-16 | CLK-16: configuração injetável não reintroduz o erro (12 min reais por dia → 0,5 s por minuto) | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-12 | CLK-12: formatGameTime usa HH:MM com zero à esquerda | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-13 | CLK-13: minutos e dias decorridos entre relógios nunca são negativos | `tests/unit/clock.test.ts` | ✅ aprovado |
| CLK-17 | CLK-17: curva idêntica à baseline em todos os minutos do dia; pontos de referência | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-18 | CLK-18: visual noturno preservado — paleta e intensidades iguais às da baseline | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-19 | CLK-19: equivalência após F5 — o estado num instante não depende do histórico (18h, 19h, noite, amanhecer, virada) | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-20 | CLK-20: reabrir após período offline mostra o mesmo estado do horário equivalente (3 dias depois) | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-21 | CLK-21: transições contínuas — sem saltos entre amostras de 100 ms e monótonas no entardecer/amanhecer | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-22 | CLK-22: mesma fonte de tempo — minuto e estágio visuais coincidem com createGameClock a cada segundo (3 dias) | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-23 | CLK-23: janelas e luzes das casas — 0 de dia, acompanham a escuridão à noite, em degraus de 1/4 | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-24 | CLK-24: clockStartedAt normalizado (número, data serializada, inválido) | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-25 | CLK-25: sem transição não há pedido; na transição, exatamente um pedido por vez | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-26 | CLK-26: falha de rede é repetida após o intervalo mínimo (antes: nunca repetida até o F5) | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-27 | CLK-27: espera exponencial limitada (5 s → 60 s); tentativas cobrem mais que um período; a transição seguinte reabre | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-28 | CLK-28: nova transição durante um pedido em andamento continua pendente após a resposta | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| CLK-29 | CLK-29: modo real devolve exatamente o instante real (comportamento da Sprint 02 intacto) | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| CLK-30 | CLK-30: fixo mantém o horário; acelerado avança speed× a partir do horário escolhido | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| CLK-31 | CLK-31: só o céu e as janelas consomem o relógio visual (HUD, sincronização e servidor não) | `tests/unit/debugtools.test.ts` | ✅ aprovado |

## Economia (58)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| ECO-S-01 | ECO-S-01: cidade vazia não arrecada nada; paga só administração e manutenção reais | `tests/integration/economy-scenarios.test.ts` | ✅ aprovado |
| ECO-S-02 | ECO-S-02: início sustentável com política padrão — perto do equilíbrio, sem lucro garantido | `tests/integration/economy-scenarios.test.ts` | ✅ aprovado |
| ECO-S-03 | ECO-S-03: impostos importam — 0% dá déficit, 50% dá superávit (nos dois sentidos monotônico) | `tests/integration/economy-scenarios.test.ts` | ✅ aprovado |
| ECO-S-04 | ECO-S-04: crescer (mais famílias trabalhando) melhora o saldo; serviços no nível 3 e hospital custam | `tests/integration/economy-scenarios.test.ts` | ✅ aprovado |
| ECO-S-05 | ECO-S-05: geração própria elimina importações e exporta o excedente | `tests/integration/economy-scenarios.test.ts` | ✅ aprovado |
| ECO-S-07 | ECO-S-07: 100% é aceito e a arrecadação segue a base real — exatamente o dobro de 50%, nunca acima da base | `tests/integration/economy-scenarios.test.ts` | ✅ aprovado |
| ECO-S-06 | ECO-S-06: tabela antes/depois (impressa com ECONOMY_REPORT=1) | `tests/integration/economy-scenarios.test.ts` | ✅ aprovado |
| ECO-I-01 | ECO-I-01: GET repetido no mesmo instante não altera o tesouro nem escreve | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| ECO-I-02 | ECO-I-02: aplica apenas ticks inteiros e preserva o resto em lastTickAt | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| ECO-I-03 | ECO-I-03: ação aplica ticks pendentes antes de validar custo | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| ECO-I-04 | ECO-I-04: tempo offline longo é reconciliado no acesso, sem piso: o caixa fica negativo e bloqueia construções | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| ECO-I-05 | ECO-I-05: orçamento da resposta = computeBudget com os dados do servidor (prévia = servidor) | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| ECO-I-07 | ECO-I-07: duas abas / GETs e ações concorrentes no mesmo período não duplicam ticks | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| ECO-I-08 | ECO-I-08: período offline com moradores trabalhando — receita real entra no caixa | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| ECO-I-09 | ECO-I-09: cidade recém-criada pela API — só administração + manutenção das 2 estradas iniciais (−$4,04/dia) | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| ECO-I-06 | ECO-I-06: salário e custo de vida diário seguem a tabela de preços; imposto só sobre o que é efetivamente pago | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| ECO-01 | ECO-01: 0% em cada imposto zera exatamente aquela rubrica (e só ela) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-02 | ECO-02: receita é monotônica não-decrescente na alíquota, mesma base | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-03 | ECO-03: saldo = receitas − despesas; totais = soma das rubricas; lançamento = saldo/48 em centavos | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-04 | ECO-04: renda de $1000 tributada a 10% rende $100 (antes de arredondamento) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-05 | ECO-05: só empregados com trabalho existente pagam renda — crianças, idosos, desempregados e vagas vazias não | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-06 | ECO-06: variar a base muda a arrecadação (mais trabalhadores, salário maior) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-23 | ECO-23: cenário relatado (2 casas ocupadas + loja, todas as alíquotas a 50%): receita só das bases efetivas | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-24 | ECO-24: imposto regional SUBSTITUI o da classe (nunca soma); fora da região vale a classe | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-25 | ECO-25: impostos seletivos só sobre consumo efetivo (comércio/posto com funcionário, casa ligada à rede) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-26 | ECO-26: cidadão sem casa na cidade não conta como morador nem paga imposto | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-27 | ECO-27: serviço sem prédio cobra só a administração; com prédio, + operação por morador; nível 0 não custa | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-28 | ECO-28: manutenção só de equipamentos municipais em operação (via fechada não conta; casas e lojas não pagam) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-29 | ECO-29: déficit de energia/água em rede ligada à borda é importado e cobrado; rede isolada não importa | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-30 | ECO-30: excedente com rede ligada à borda é exportado e vira receita (sem importar ao mesmo tempo) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-06b | ECO-06b: cidade vazia (casas vagas + loja, sem moradores) não arrecada: só despesas reais | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-31 | ECO-31: custo de vida = aluguel + consumo + impostos efetivamente pagos; soma dos impostos = arrecadação | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-07 | ECO-07: sem população o índice é a cobertura nominal do nível (0/30/50/100) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-08 | ECO-08: com população o índice é limitado pela capacidade e fica em 0..100 | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-09 | ECO-09: tick de 30 s reais; 48 lançamentos por dia de jogo (24 min reais) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-10 | ECO-10: limite temporal — 29.999 ms não aplica tick; 30.000 ms aplica 1 lançamento de saldo/48 | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-11 | ECO-11: o resto parcial é preservado em lastTickAt (sem cobrança fracionada) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-12 | ECO-12: reconciliação é idempotente — repetir no mesmo instante não muda nada | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-13 | ECO-13: dividir o período em leituras intermediárias dá exatamente o mesmo saldo | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-14 | ECO-14: sem piso — com déficit o caixa fica negativo (decisão do proprietário, Sprint 01) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-15 | ECO-15: um dia de jogo (48 ticks) lança o saldo diário (diferença só de arredondamento por tick) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-16 | ECO-16: população só soma residências ocupadas | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-17 | ECO-17: energia/água: produção conectada menos consumo conectado | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-18 | ECO-18: excedente exportável exige rede ligada à borda | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-19 | ECO-19: dinheiro em centavos (sem arredondar para inteiro), relógio e estágio derivados do timestamp | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-20 | ECO-20: felicidade fica em 0..100 e cai com a alíquota (mesma cidade) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-21 | ECO-21: dimensões retornadas ficam em 0..100 | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-22 | ECO-22: impostos maiores não melhoram a dimensão `taxes` | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-32 | ECO-32: política completa e válida passa intacta, sem marcar mudança | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-33 | ECO-33: save sem prices recebe a tabela padrão e preserva alíquotas, serviços, modelo e ideologia | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-34 | ECO-34: migração é idempotente — aplicar de novo não muda nada | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-35 | ECO-35: campos parciais são completados campo a campo (sem descartar os válidos) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-36 | ECO-36: caixa negativo bloqueia qualquer compra (custo zero inclusive); centavos contam | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-37 | ECO-37: fonte única — renda, regional e seletivos vão de 0% a 100% da própria base | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-38 | ECO-38: clampTaxRate arredonda e normaliza ao intervalo do tipo; não-finito vira o mínimo | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-39 | ECO-39: 100% tributa exatamente a base (renda = salário; seletivo = preço do consumo), nunca além | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-40 | ECO-40: imposto regional a 100% substitui o da classe (não soma: 100% + 8% nunca ocorre) | `tests/unit/economy.test.ts` | ✅ aprovado |
| ECO-41 | ECO-41: migratePolicy normaliza alíquotas armazenadas fora de 0–100 (idempotente) e preserva as válidas, inclusive acima de 50% | `tests/unit/economy.test.ts` | ✅ aprovado |

## Grid e construção (39)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| GRD-I-01 | GRD-I-01: construção válida debita o custo uma única vez e persiste | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-02 | GRD-I-02: estrada nova nasce com manutenção REGULAR e desgaste 0 | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-03 | GRD-I-03: dinheiro insuficiente rejeita sem débito e sem alterar construções | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-04 | GRD-I-04: rejeita tile inválido — água — sem débito | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-04 | GRD-I-04: rejeita tile inválido — rocha — sem débito | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-04 | GRD-I-04: rejeita tile inválido — fora do grid (x=-1) — sem débito | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-04 | GRD-I-04: rejeita tile inválido — fora do grid (z=32) — sem débito | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-05 | GRD-I-05: tile ocupado é rejeitado; repetir o mesmo BUILD não debita de novo | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-06 | GRD-I-06: redes compartilham o tile da estrada; fora da estrada ou duplicadas são rejeitadas | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-07 | GRD-I-07: demolir devolve 25% do custo (arredondado para baixo) | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-08 | GRD-I-08: demolir estrada remove as redes do tile e reembolsa cada uma | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-09 | GRD-I-09: demolir apenas a rede (buildingType) preserva a estrada | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-10 | GRD-I-10: tile vazio é rejeitado sem alterar o tesouro | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-11 | GRD-I-11: demolir o local de trabalho desfaz o vínculo de emprego (vínculos preservados/coerentes) | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-12 | GRD-I-12: mover para tile livre preserva id e normaliza rotação | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-13 | GRD-I-13: mover para tile ocupado, fora do grid ou mover estrada é rejeitado | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-14 | GRD-I-14: ROTATE normaliza rotação para 0..3 (inclusive negativos) | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-15 | GRD-I-15: altera terreno em lote quando não há construções | `tests/integration/construction.test.ts` | ✅ aprovado |
| GRD-I-16 | GRD-I-16: rejeita terreno inválido, tile com construção, lote vazio e lote > 900 | `tests/integration/construction.test.ts` | ✅ aprovado |
| CAT-01 | CAT-01: cada entrada tem `type` igual à chave e categoria conhecida | `tests/unit/catalog.test.ts` | ✅ aprovado |
| CAT-02 | CAT-02: custos positivos e valores numéricos finitos e não negativos (exceto felicidade) | `tests/unit/catalog.test.ts` | ✅ aprovado |
| CAT-03 | CAT-03: residências têm população > 0 e nenhuma vaga de emprego | `tests/unit/catalog.test.ts` | ✅ aprovado |
| CAT-04 | CAT-04: tipos já presentes no catálogo que futuras sprints devem reutilizar | `tests/unit/catalog.test.ts` | ✅ aprovado |
| CAT-05 | CAT-05: [atual] getBuilding com tipo desconhecido devolve undefined (sem validação) | `tests/unit/catalog.test.ts` | ✅ aprovado |
| GRD-01 | GRD-01: mesma seed reproduz exatamente o mesmo mapa (determinismo) | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-02 | GRD-02: seeds diferentes produzem mapas diferentes | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-03 | GRD-03: grid 32×32, coordenadas coerentes e tipos válidos | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-04 | GRD-04: (0,0) dentro do grid = true | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-04 | GRD-04: (31,31) dentro do grid = true | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-04 | GRD-04: (-1,0) dentro do grid = false | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-04 | GRD-04: (0,-1) dentro do grid = false | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-04 | GRD-04: (32,0) dentro do grid = false | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-04 | GRD-04: (0,32) dentro do grid = false | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-05 | GRD-05: tileToWorld centraliza o grid na origem | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-06 | GRD-06: ocupação vem da lista autoritativa de construções | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-07 | GRD-07: redes (ELECTRIC_GRID/SEWER_NETWORK) não sobrescrevem a estrada do mesmo tile | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-08 | GRD-08: construções fora do grid são ignoradas sem lançar erro | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-09 | GRD-09: applyOccupancy não muta o grid de entrada | `tests/unit/grid.test.ts` | ✅ aprovado |
| GRD-10 | GRD-10: canPlace rejeita água, rocha, tile ocupado e tile inexistente | `tests/unit/grid.test.ts` | ✅ aprovado |

## Vias e pontes (17)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| VIA-I-01 | VIA-I-01: ponte exige água (no tile ou vizinha) e estrada vizinha | `tests/integration/construction.test.ts` | ✅ aprovado |
| VIA-I-02 | VIA-I-02: após 1 dia(s) real(is) → desgaste 2 → REGULAR | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| VIA-I-02 | VIA-I-02: após 30 dia(s) real(is) → desgaste 60 → IRREGULAR | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| VIA-I-02 | VIA-I-02: após 45 dia(s) real(is) → desgaste 90 → CLOSED | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| VIA-I-03 | VIA-I-03: estrada interditada (CLOSED) corta a alcançabilidade da casa | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| VIA-01 | VIA-01: formas por máscara (isolada, ponta, reta, curva, T, cruz) | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-02 | VIA-02: createRoadSet inclui estradas e pontes abertas, exclui fechadas | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-03 | VIA-03: getRoadAutoTile calcula máscara a partir dos vizinhos | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-04 | VIA-04: areRoadsConnected só conecta vizinhos ortogonais existentes | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-05 | VIA-05: ponta de estrada na borda vira ponto de entrada | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-06 | VIA-06: estrada que não toca a borda não gera entrada nem tiles alcançáveis | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-07 | VIA-07: [atual] ponte não é ponto de entrada, mesmo na borda | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-08 | VIA-08: BFS alcança toda a malha conectada e ignora segmentos isolados | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-09 | VIA-09: trecho fechado interrompe a alcançabilidade | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-10 | VIA-10: findRoadPath devolve o menor caminho válido entre tiles de estrada | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-11 | VIA-11: findRoadPath devolve null para caminho inexistente ou tile sem estrada | `tests/unit/roads.test.ts` | ✅ aprovado |
| VIA-12 | VIA-12: origem igual ao destino devolve caminho unitário | `tests/unit/roads.test.ts` | ✅ aprovado |

## Água/energia (9)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| UTL-01 | UTL-01: rede isolada (sem fonte e sem borda) não alimenta ninguém | `tests/unit/utilityNetwork.test.ts` | ✅ aprovado |
| UTL-02 | UTL-02: fonte local adjacente ativa a componente da rede | `tests/unit/utilityNetwork.test.ts` | ✅ aprovado |
| UTL-03 | UTL-03: rede que toca a borda é considerada ativa (importação) sem fonte local | `tests/unit/utilityNetwork.test.ts` | ✅ aprovado |
| UTL-04 | UTL-04: redes separadas não se misturam (componente com fonte vs. sem fonte) | `tests/unit/utilityNetwork.test.ts` | ✅ aprovado |
| UTL-05 | UTL-05: remover um trecho desconecta o restante da rede | `tests/unit/utilityNetwork.test.ts` | ✅ aprovado |
| UTL-06 | UTL-06: saneamento tem duas fontes válidas (caixa d'água e estação de tratamento) | `tests/unit/utilityNetwork.test.ts` | ✅ aprovado |
| UTL-07 | UTL-07: excedente exportável só existe quando a rede da fonte chega à borda | `tests/unit/utilityNetwork.test.ts` | ✅ aprovado |
| UTL-08 | UTL-08: [atual] conectividade ≠ capacidade — consumidor conectado conta mesmo com déficit | `tests/unit/utilityNetwork.test.ts` | ✅ aprovado |
| UTL-09 | UTL-09: fixture família conectada tem energia e saneamento na casa | `tests/unit/utilityNetwork.test.ts` | ✅ aprovado |

## Cidadãos e tráfego (70)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| CID-I-01 | CID-I-01: casa vaga, alcançável e com energia+água recebe uma família | `tests/integration/citizens.test.ts` | ✅ aprovado |
| CID-I-02 | CID-I-02: servidor rejeita casa sem energia/água mesmo alcançável pela via | `tests/integration/citizens.test.ts` | ✅ aprovado |
| CID-I-03 | CID-I-03: repetir OCCUPY não duplica moradores (idempotência por estado) | `tests/integration/citizens.test.ts` | ✅ aprovado |
| CID-I-04 | CID-I-04: rejeita residência fechada, não alcançável, não residencial e tile vazio | `tests/integration/citizens.test.ts` | ✅ aprovado |
| CID-I-05 | CID-I-05: adultos são empregados até a capacidade de vagas | `tests/integration/citizens.test.ts` | ✅ aprovado |
| CID-I-06 | CID-I-06: ARRIVE_WORK só aceita quem está TO_WORK; ARRIVE_HOME só quem está TO_HOME | `tests/integration/citizens.test.ts` | ✅ aprovado |
| CID-I-07 | CID-I-07: virada para a noite (18:00) faz quem está no trabalho voltar para casa | `tests/integration/citizens.test.ts` | ✅ aprovado |
| CID-I-08 | CID-I-08: [atual] VACATE remove os moradores imediatamente (sem viagem de saída) | `tests/integration/citizens.test.ts` | ✅ aprovado |
| CID-I-09 | CID-I-09: fechar o local de trabalho desemprega; reabrir reemprega | `tests/integration/citizens.test.ts` | ✅ aprovado |
| CID-I-30 | CID-I-30: após DEMOLISH nenhum cidadão referencia construção inexistente (integridade referencial íntegra) — regra desejada do KD-22 promovida | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-31 | CID-I-31: casa VAZIA — demolição igual a antes: reembolso de 25%, nenhum cidadão afetado | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-32 | CID-I-32: casa OCUPADA — os 4 moradores saem, reembolso de 25% preservado, população derivada 0, escrita única e atômica | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-33 | CID-I-33: apartamento com 24 moradores — todos saem; resultado idêntico ao caminho VACATE → DEMOLISH (mesma regra, sem duplicação) | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-34 | CID-I-34: vagas liberadas — moradores das outras residências passam a trabalhar, pagam imposto e geram viagens de trabalho | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-35 | CID-I-35: viagens canceladas — morador em trânsito some do estado; o veículo dele é cancelado pela reconciliação do tráfego e não renasce | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-36 | CID-I-36: outras residências e seus moradores são preservados (ids, casa, estado de ocupação); só os da residência demolida saem | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-37 | CID-I-37: removeResidentsOf é puro e restrito ao conjunto informado | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-38 | CID-I-38: falha de persistência — nenhuma remoção parcial (nem a construção, nem os moradores, nem o reembolso) | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-39 | CID-I-39: integridade referencial após ciclos sucessivos de BUILD → OCCUPY → DEMOLISH (e ao longo do tempo) | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-I-40 | CID-I-40: demolir residência ocupada num cenário remove os moradores no cenário, sem inconsistência nova; o save oficial fica byte a byte igual | `tests/integration/kd22-demolish.test.ts` | ✅ aprovado |
| CID-V-01 | CID-V-01: imigração → ocupação real → cidadãos e população no estado do cenário; sem nova mudança depois | `tests/integration/traffic-trips.test.ts` | ✅ aprovado |
| CID-V-02 | CID-V-02: ciclo completo HOME → TO_WORK → WORK → TO_HOME → HOME → TO_WORK com pausa, avanço manual e retomada | `tests/integration/traffic-trips.test.ts` | ✅ aprovado |
| CID-V-03 | CID-V-03: lotes consecutivos aceitos viram UMA entrada de histórico com contagens somadas | `tests/integration/traffic-trips.test.ts` | ✅ aprovado |
| CID-V-06 | CID-V-06: exportar e reimportar com replay reproduz ocupação e chegadas (lotes entram no formato B) | `tests/integration/traffic-trips.test.ts` | ✅ aprovado |
| CID-V-04 | CID-V-04: contrato — lote vazio, acima do limite, ações não permitidas e permissão de leitura são recusados | `tests/integration/traffic-trips.test.ts` | ✅ aprovado |
| CID-V-05 | CID-V-05: ida e volta numa rede interna (sem ligação com a borda) via ações oficiais, sem tocar no cenário | `tests/integration/traffic-trips.test.ts` | ✅ aprovado |
| CID-V-07 | CID-V-07 (cidade oficial): sem rota ninguém fica em TO_WORK/TO_HOME por dias; nenhum veículo; rua reaberta → nova tentativa, viagem real e chegada; emprego preservado | `tests/integration/traffic-trips.test.ts` | ✅ aprovado |
| CID-V-08 | CID-V-08 (cenário): rua fechada pelo DebugTools tira do trânsito quem ficou sem rota; reaberta, a viagem é retomada e concluída pelo lote; cidade oficial intocada | `tests/integration/traffic-trips.test.ts` | ✅ aprovado |
| CID-01 | CID-01: idade 0 → BABY | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-01 | CID-01: idade 3 → BABY | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-01 | CID-01: idade 4 → CHILD | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-01 | CID-01: idade 11 → CHILD | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-01 | CID-01: idade 12 → TEEN | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-01 | CID-01: idade 17 → TEEN | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-01 | CID-01: idade 18 → ADULT | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-01 | CID-01: idade 64 → ADULT | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-01 | CID-01: idade 65 → ELDERLY | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-02 | CID-02: só adultos podem trabalhar | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-03 | CID-03: createCitizen preenche todos os campos obrigatórios com defaults | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-04 | CID-04: dia — quem está em casa sai para o trabalho; quem volta continua voltando | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-05 | CID-05: noite — quem está no trabalho volta; quem ainda vai termina a ida | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-06 | CID-06: casa vaga junto a estrada ligada à borda é destino válido | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-07 | CID-07: casa ocupada, fechada ou não residencial não é destino | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-08 | CID-08: casa junto a estrada desconectada da borda não é destino | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-09 | CID-09: rota casa→trabalho e trabalho→casa para cidadão empregado | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-10 | CID-10: sem rota quando o trabalho está fechado ou o cidadão não está em trânsito | `tests/unit/citizens-traffic.test.ts` | ✅ aprovado |
| CID-R-01 | CID-R-01: sem rota a viagem não começa e o cidadão fica na ORIGEM (sem chegada fictícia); emprego e lista preservados | `tests/unit/commuteRoutes.test.ts` | ✅ aprovado |
| CID-R-02 | CID-R-02: com rota nada muda sem nova tentativa; com nova tentativa o estágio decide (dia: casa → trabalho; noite: trabalho → casa) | `tests/unit/commuteRoutes.test.ts` | ✅ aprovado |
| CID-R-03 | CID-R-03: transição de estágio com rotas — de dia só sai quem tem rota; à noite TO_WORK sem rota volta a HOME e nunca fica em trânsito | `tests/unit/commuteRoutes.test.ts` | ✅ aprovado |
| CID-R-04 | CID-R-04: o servidor e o cliente concordam — canCommute ⇔ existe veículo possível (findWorkTripRoutes / findReturnTripRoutes) | `tests/unit/commuteRoutes.test.ts` | ✅ aprovado |
| CID-R-05 | CID-R-05: assinatura de infraestrutura muda com rua construída, demolida, fechada ou degradada — não com ocupação | `tests/unit/commuteRoutes.test.ts` | ✅ aprovado |
| CID-R-06 | CID-R-06: sem rota nenhum veículo nasce (nem repetidamente); com a rota de volta, exatamente UM veículo por cidadão | `tests/unit/commuteRoutes.test.ts` | ✅ aprovado |
| CID-R-07 | CID-R-07: HOME não é prova de residência válida — órfão sem casa vai a HOME, mas a integridade continua acusando a moradia inexistente | `tests/unit/commuteRoutes.test.ts` | ✅ aprovado |
| CID-T-01 | CID-T-01: casa↔trabalho numa rede interna SEM ligação com a borda gera rota de ida e de volta | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-02 | CID-T-02: nenhuma viagem entre redes desconectadas | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-03 | CID-T-03: imigração exige borda E redes de energia/esgoto (não manda caminhão a casa sem infraestrutura) | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-04 | CID-T-04: um único veículo por cidadão+finalidade, mesmo com muitas tentativas | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-05 | CID-T-05: ida concluída → chave liberada; o cidadão em WORK não gera novo carro | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-06 | CID-T-06: chegada RECUSADA não vira respawn a cada 1–2 s — espera crescente até o teto | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-07 | CID-T-07: falha de ENTREGA (rede/limite) recoloca na fila até 3 vezes, depois vira espera | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-08 | CID-T-08: mudança de estado que elimina a necessidade cancela o carro (sem vazamento) | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-09 | CID-T-09: rua interrompida no meio do trajeto cancela o carro; destino demolido idem | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-10 | CID-T-10: mudança — casa ocupada após a chegada encerra o ciclo; casa ainda vaga entra em espera | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-17 | CID-T-17: quem ainda está TO_WORK após as 18:00 (ou TO_HOME após as 06:00) também recebe veículo | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-11 | CID-T-11: limite global de veículos e nenhuma entidade acumulada após 1000 ciclos | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-12 | CID-T-12: pausado — nada nasce, carros em movimento congelam, nada é enviado; retomar continua do mesmo ponto | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-13 | CID-T-13: chegadas na fila durante a pausa só saem após retomar | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-14 | CID-T-14: velocidade dos veículos acompanha a simulação (limitada a 0,5×–10×) | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-15 | CID-T-15: advanceAlongPath atravessa vários trechos num quadro e para no fim | `tests/unit/trafficController.test.ts` | ✅ aprovado |
| CID-T-16 | CID-T-16: reset descarta carros, filas e esperas (troca oficial ↔ cenário) | `tests/unit/trafficController.test.ts` | ✅ aprovado |

## Política e serviços (8)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| POL-I-01 | POL-I-01: ticks já vencidos são cobrados com a política anterior | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| POL-I-05 | POL-I-05: mudança de política no limite do tick — o tick que vence no instante usa a política anterior; o seguinte, a nova | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| POL-I-02 | POL-I-02: normaliza faixas — alíquotas 0..100 (TAX_RATE_LIMITS), serviços 0..3 (arredondados), taxRate = média das 7 alíquotas | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| POL-I-06 | POL-I-06: liberdade administrativa — alíquotas acima de 30% e 50%, até 100%, são aceitas como enviadas e cobradas sobre a base real | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| POL-I-03 | POL-I-03: sem energia/água positiva a verba de utilidades e o saneamento ficam travados em 2 | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| POL-I-04 | POL-I-04: [atual] campos ausentes/inválidos voltam ao padrão (modelo e ideologia inclusive) | `tests/integration/economy-time.test.ts` | ✅ aprovado |
| POL-01 | POL-01: constantes globais da baseline | `tests/unit/catalog.test.ts` | ✅ aprovado |
| POL-02 | POL-02: política padrão dentro das faixas (alíquotas 0–50, serviços 0–3) | `tests/unit/catalog.test.ts` | ✅ aprovado |

## Desempenho (equivalência e regressão, Sprint 00.2) (64)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| PERF-15 | PERF-15: âncoras só de residências ocupadas, no mesmo ponto da antiga luz por casa | `tests/unit/nightLights.test.ts` | ✅ aprovado |
| PERF-16 | PERF-16: pool escolhe as N casas mais próximas do foco, de forma estável | `tests/unit/nightLights.test.ts` | ✅ aprovado |
| PERF-17 | PERF-17: janelas acesas só em residência ocupada à noite | `tests/unit/nightLights.test.ts` | ✅ aprovado |
| PERF-18 | PERF-18: ocupar casas à noite NÃO muda o estado de luzes (sem recompilação) | `tests/unit/nightLights.test.ts` | ✅ aprovado |
| PERF-19 | PERF-19: referência — a regra antiga (uma luz por casa) mudava o estado a cada ocupação | `tests/unit/nightLights.test.ts` | ✅ aprovado |
| PERF-33 | PERF-33: 75 FPS estáveis: mínimo, médio, máximo e atual ficam em 75 em todas as leituras de 250 ms | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-34 | PERF-34: FPS e frame time consistentes (FPS médio ≈ 1000 / frame time) | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-35 | PERF-35: monitor recém-iniciado: sem segundo completo é '—'; FPS atual normalizado pela duração real | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-36 | PERF-36: queda real de FPS aparece inteira no mínimo e no médio (sem suavização) | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-37 | PERF-37: pausa curta (< congelamento) derruba o FPS do segundo em que ocorre | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-38 | PERF-38: limite da janela deslizante: a queda sai do mínimo depois de 60 s, nem antes nem depois | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-39 | PERF-39: acima da capacidade do histórico (300 FPS) o segundo mais antigo, truncado, não conta | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-40 | PERF-40: congelamento em andamento conta como segundos com 0 quadros (queda real) | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-41 | PERF-41: aba oculta não é queda de FPS do jogo; a pausa fica registrada como suspensão | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-42 | PERF-42: 75 FPS com jitter de vsync determinístico (±1,5 ms) não gera mínimo falso | `tests/unit/performance-fps-window.test.ts` | ✅ aprovado |
| PERF-43 | PERF-43: 75 FPS estáveis por 30 s com variação natural: mín/méd/máx estáveis em todas as leituras | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-43 | PERF-43: 75 FPS estáveis por 60 s com variação natural: mín/méd/máx estáveis em todas as leituras | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-43 | PERF-43: 75 FPS estáveis por 120 s com variação natural: mín/méd/máx estáveis em todas as leituras | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-43 | PERF-43: 75 FPS estáveis por 300 s com variação natural: mín/méd/máx estáveis em todas as leituras | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-44 | PERF-44: monitor de 60 Hz por 150 s (histórico enche e descarta várias vezes a 240 Hz) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-44 | PERF-44: monitor de 75 Hz por 150 s (histórico enche e descarta várias vezes a 240 Hz) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-44 | PERF-44: monitor de 120 Hz por 150 s (histórico enche e descarta várias vezes a 240 Hz) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-44 | PERF-44: monitor de 144 Hz por 150 s (histórico enche e descarta várias vezes a 240 Hz) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-44 | PERF-44: monitor de 240 Hz por 150 s (histórico enche e descarta várias vezes a 240 Hz) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-45 | PERF-45: reprodução do relato 1 — depois de completar 60 s o mínimo continua estável (reset, 75 Hz, 90 s) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-46 | PERF-46: reprodução do relato 2 — aba oculta 11 s antes e depois dos 60 s (events) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-46 | PERF-46: reprodução do relato 2 — aba oculta 11 s antes e depois dos 60 s (last-raf-hidden) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-46 | PERF-46: reprodução do relato 2 — aba oculta 11 s antes e depois dos 60 s (frame-before-visible) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-46 | PERF-46: reprodução do relato 2 — aba oculta 11 s antes e depois dos 60 s (no-events) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-47 | PERF-47: o intervalo entre o último quadro antes de ocultar e o primeiro após voltar não é um quadro real | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-48 | PERF-48: reset do monitor apaga tudo e recomeça sem segundos truncados (inclusive com a aba oculta) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-49 | PERF-49: queda real de FPS (vsync perdido) aparece inteira por exatamente 60 s, sem suavização | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-50 | PERF-50: congelamentos reais com a aba visível entram em tudo (0 FPS, frame máximo, quantidade e duração) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-51 | PERF-51: congelamento real seguido de aba oculta: o congelamento conta, a ocultação não | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-52 | PERF-52: limites da janela: depois de 60 s + 1 s nenhum quadro antigo influencia mín/méd/máx | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-53 | PERF-53: as leituras de 250 ms não alteram os valores (ler mais ou menos vezes dá o mesmo resultado) | `tests/unit/performance-long-run.test.ts` | ✅ aprovado |
| PERF-22 | PERF-22: antes do primeiro quadro é 'aguardando' (null), nunca 0 | `tests/unit/performance-tracker.test.ts` | ✅ aprovado |
| PERF-23 | PERF-23: FPS, frame time, p95/p99 e máximo corretos em ritmo estável | `tests/unit/performance-tracker.test.ts` | ✅ aprovado |
| PERF-24 | PERF-24: leitura sem quadros novos é 'sem amostras', e o histórico continua | `tests/unit/performance-tracker.test.ts` | ✅ aprovado |
| PERF-25 | PERF-25: congelamento real vira evento que sobrevive às leituras de 250 ms | `tests/unit/performance-tracker.test.ts` | ✅ aprovado |
| PERF-26 | PERF-26: congelamento com Long Task sobreposta é marcado como da thread principal | `tests/unit/performance-tracker.test.ts` | ✅ aprovado |
| PERF-27 | PERF-27: correlação com atualização do estado da cidade | `tests/unit/performance-tracker.test.ts` | ✅ aprovado |
| PERF-28 | PERF-28: aba oculta é identificada como suspensão (pausa não é do jogo) | `tests/unit/performance-tracker.test.ts` | ✅ aprovado |
| PERF-29 | PERF-29: descrição das mudanças de estado | `tests/unit/performance-tracker.test.ts` | ✅ aprovado |
| PERF-30 | PERF-30: histórico limitado a 60 s (memória constante) | `tests/unit/performance-tracker.test.ts` | ✅ aprovado |
| PERF-05 | PERF-05: resultados idênticos ao algoritmo sem cache em cidades fixas e aleatórias | `tests/unit/traffic-cache.test.ts` | ✅ aprovado |
| PERF-06 | PERF-06: construir, demolir, fechar e reabrir vias invalida o cache (sem rota obsoleta) | `tests/unit/traffic-cache.test.ts` | ✅ aprovado |
| PERF-07 | PERF-07: ocupação e cidadãos mudam sem invalidar a malha, e o resultado acompanha | `tests/unit/traffic-cache.test.ts` | ✅ aprovado |
| PERF-08 | PERF-08: alterar um caminho devolvido não contamina o cache | `tests/unit/traffic-cache.test.ts` | ✅ aprovado |
| PERF-09 | PERF-09: cenário L — rotas de trabalho idênticas e mais rápidas que sem cache | `tests/unit/traffic-cache.test.ts` | ✅ aprovado |
| PERF-01 | PERF-01: fluxo (tiles, borda, fontes) idêntico ao algoritmo anterior | `tests/unit/utility-equivalence.test.ts` | ✅ aprovado |
| PERF-02 | PERF-02: hasBuildingUtility, ToEdge e componente idênticos para toda construção | `tests/unit/utility-equivalence.test.ts` | ✅ aprovado |
| PERF-03 | PERF-03: deriveState idêntico (valores econômicos, energia, água, exportação) | `tests/unit/utility-equivalence.test.ts` | ✅ aprovado |
| PERF-04 | PERF-04: cenário L (1.647 construções) idêntico e mais rápido que o anterior | `tests/unit/utility-equivalence.test.ts` | ✅ aprovado |
| PERF-31 | PERF-31: sem quadros mostra '—' e o estado, não FPS 0 | `tests/unit/components/devtools.dom.test.tsx` | ✅ aprovado |
| PERF-32 | PERF-32: congelamento continua listado após várias atualizações de 250 ms | `tests/unit/components/devtools.dom.test.tsx` | ✅ aprovado |
| PERF-54 | PERF-54: visibilitychange real: 11 s oculto viram suspensão, não congelamento nem frame de 11 s; revisão visível | `tests/unit/components/devtools.dom.test.tsx` | ✅ aprovado |
| PERF-20 | PERF-20: casa ocupada à noite não cria PointLight e acende as janelas | `tests/unit/components/night-lights.dom.test.tsx` | ✅ aprovado |
| PERF-21 | PERF-21: de dia, ou vaga, ou não residencial: janelas como na baseline | `tests/unit/components/night-lights.dom.test.tsx` | ✅ aprovado |
| PERF-10 | PERF-10: nova resposta da API só com economia diferente não re-renderiza nada | `tests/unit/components/scene-memo.dom.test.tsx` | ✅ aprovado |
| PERF-11 | PERF-11: ocupar uma casa re-renderiza só aquela casa | `tests/unit/components/scene-memo.dom.test.tsx` | ✅ aprovado |
| PERF-12 | PERF-12: construir/demolir via re-renderiza só as vias cuja máscara mudou | `tests/unit/components/scene-memo.dom.test.tsx` | ✅ aprovado |
| PERF-13 | PERF-13: anoitecer re-renderiza os prédios (mudança legítima), não as vias | `tests/unit/components/scene-memo.dom.test.tsx` | ✅ aprovado |
| PERF-14 | PERF-14: máscaras da ponte idênticas à lógica anterior (Set + buscas lineares) | `tests/unit/components/scene-memo.dom.test.tsx` | ✅ aprovado |

## API/persistência (66)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| API-01 | API-01: sem Authorization todas as rotas respondem 401 e nada é escrito | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-02 | API-02: token inválido/expirado e esquema diferente de Bearer respondem 401 | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-03 | API-03: GET de usuário sem cidade responde 404 CITY_NOT_CREATED, sem criar nada | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-04 | API-04: POST cria cidade com dinheiro inicial, política escolhida e cidade inicial | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-05 | API-05: payload de criação inválido responde 400 sem escrever ({"name":"A","economicModel":"SOCIAL_MARKET","ideology":"SOCIAL_DEMOCRACY"}) | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-05 | API-05: payload de criação inválido responde 400 sem escrever ({"name":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx","economicModel":"SOCIAL_MARKET","ideology":"SOCIAL_DEMOCRACY"}) | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-05 | API-05: payload de criação inválido responde 400 sem escrever ({"name":"Vila","economicModel":"ANARCHY","ideology":"SOCIAL_DEMOCRACY"}) | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-05 | API-05: payload de criação inválido responde 400 sem escrever ({"name":"Vila","economicModel":"SOCIAL_MARKET","ideology":"MONARCHY"}) | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-05 | API-05: payload de criação inválido responde 400 sem escrever ({}) | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-06 | API-06: POST de criação com cidade existente não sobrescreve os dados | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-07 | API-07: o segmento :cityId é ignorado — B nunca lê nem altera a cidade de A | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-08 | API-08: perfil anônimo recebe expiração de 30 dias; renomear só uma vez (409 na segunda) | `tests/integration/auth-isolation.test.ts` | ✅ aprovado |
| API-I-01 | API-I-01: RENAME_CITY corta em 40 caracteres e rejeita nome vazio | `tests/integration/construction.test.ts` | ✅ aprovado |
| API-I-02 | API-I-02: ação desconhecida é rejeitada (success:false) sem escrita | `tests/integration/construction.test.ts` | ✅ aprovado |
| API-I-23 | API-I-23: sem variáveis de emulador o caminho de produção continua exigindo a service account | `tests/integration/emulator-guard.test.ts` | ✅ aprovado |
| API-I-20 | API-I-20: FIREBASE_AUTH_EMULATOR_HOST com projeto NÃO demo → a inicialização falha (sem aceitar tokens não assinados) | `tests/integration/emulator-guard.test.ts` | ✅ aprovado |
| API-I-21 | API-I-21: FIRESTORE_EMULATOR_HOST remoto → a inicialização falha | `tests/integration/emulator-guard.test.ts` | ✅ aprovado |
| API-I-22 | API-I-22: emulador local + demo-* inicializa SEM service account (nenhuma credencial necessária) | `tests/integration/emulator-guard.test.ts` | ✅ aprovado |
| API-M-01 | API-M-01: objeto vazio → 200 success:false 'Ação desconhecida.' e documento intacto | `tests/integration/malformed.test.ts` | ✅ aprovado |
| API-M-01 | API-M-01: type numérico → 200 success:false 'Ação desconhecida.' e documento intacto | `tests/integration/malformed.test.ts` | ✅ aprovado |
| API-M-01 | API-M-01: type inexistente → 200 success:false 'Ação desconhecida.' e documento intacto | `tests/integration/malformed.test.ts` | ✅ aprovado |
| API-M-01 | API-M-01: array → 200 success:false 'Ação desconhecida.' e documento intacto | `tests/integration/malformed.test.ts` | ✅ aprovado |
| API-M-02 | API-M-02: BUILD sem coordenadas é recusado sem debitar | `tests/integration/malformed.test.ts` | ✅ aprovado |
| API-M-03 | API-M-03: DEMOLISH/MOVE em tile vazio são recusados sem alterar o documento | `tests/integration/malformed.test.ts` | ✅ aprovado |
| API-M-04 | API-M-04: BUILD sem dinheiro suficiente é recusado | `tests/integration/malformed.test.ts` | ✅ aprovado |
| PER-R-01 | PER-R-01: a autorização versionada tem EXATAMENTE os 36 cidadãos do prompt (24 + 4 + 4 + 4), sem repetição; validação recusa listas malformadas | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-R-02 | PER-R-02: dry-run identifica o save, conta 36 órfãos e 28 válidos — e NÃO grava nada | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-R-03 | PER-R-03: execução remove os 36 numa única transação com backup integral e auditoria; demais dados da cidade preservados; integridade íntegra | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-R-04 | PER-R-04: idempotência — rodar de novo não encontra órfãos autorizados e não grava nada | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-R-05 | PER-R-05: só remove quem CONTINUA órfão da residência autorizada; com casa válida é preservado e relatado; órfão fora da lista só é relatado | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-R-06 | PER-R-06: concorrência — se o save mudou desde o dry-run (jogo aberto), nada é gravado; execução sem confirmação é recusada | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-R-07 | PER-R-07: falha de persistência — nenhuma remoção parcial, nenhum backup/auditoria órfão | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-R-08 | PER-R-08: recuperação — restaura o save exatamente como no backup (guardando antes o estado atual); protegido por sha256 | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-R-09 | PER-R-09: escopo — um único save por uid; save inexistente e dono divergente são recusados; outros saves não são lidos nem alterados | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-R-10 | PER-R-10: script do proprietário — exige --uid, nunca roda sem projeto, e carrega o módulo TypeScript em Node puro | `tests/integration/orphan-reconciliation.test.ts` | ✅ aprovado |
| PER-01 | PER-01: buildings em formato de mapa são normalizados para lista e persistidos, preservando IDs e coordenadas | `tests/integration/persistence.test.ts` | ✅ aprovado |
| PER-02 | PER-02: estradas legadas sem manutenção recebem o bloco padrão ao carregar | `tests/integration/persistence.test.ts` | ✅ aprovado |
| PER-03 | PER-03: save legado aceita ações após a normalização | `tests/integration/persistence.test.ts` | ✅ aprovado |
| PER-04 | PER-04: dados de construção sobrevivem a uma nova leitura (reload) | `tests/integration/persistence.test.ts` | ✅ aprovado |
| PER-05 | PER-05: o documento persistido nunca contém `undefined` (Firestore real rejeitaria) | `tests/integration/persistence.test.ts` | ✅ aprovado |
| PER-06 | PER-06: carregamento aplica defaults explícitos e responde 200 sem perder dados (KD-14) | `tests/integration/persistence.test.ts` | ✅ aprovado |
| PER-07 | PER-07: migração é idempotente — segunda leitura não reescreve a política | `tests/integration/persistence.test.ts` | ✅ aprovado |
| PER-08 | PER-08: ação sobre save antigo também migra antes de agir (sem 500) | `tests/integration/persistence.test.ts` | ✅ aprovado |
| API-C-01 | API-C-01: envia Bearer token quando há sessão | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-C-02 | API-C-02: sem sessão não envia Authorization | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-C-03 | API-C-03: HTTP 401 → ApiError UNAUTHENTICATED com mensagem do servidor | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-C-03 | API-C-03: HTTP 403 → ApiError FORBIDDEN com mensagem do servidor | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-C-03 | API-C-03: HTTP 404 → ApiError NOT_FOUND com mensagem do servidor | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-C-03 | API-C-03: HTTP 409 → ApiError CONFLICT com mensagem do servidor | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-C-03 | API-C-03: HTTP 500 → ApiError SERVER com mensagem do servidor | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-C-04 | API-C-04: falha de rede vira ApiError NETWORK | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-C-05 | API-C-05: corpo de erro não-JSON usa mensagem amigável padrão | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-C-06 | API-C-06: apiGameService envia somente intenções para as rotas /api/cities/:id | `tests/unit/apiClient.test.ts` | ✅ aprovado |
| API-20 | API-20: sem variável → null (caminho de produção inalterado) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-21 | API-21: host local + projeto demo-* → host liberado | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-22 | API-22: projeto real → erro (falha fechada) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-22 | API-22: projeto ausente → erro (falha fechada) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-22 | API-22: prefixo parecido → erro (falha fechada) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-22 | API-22: host remoto → erro (falha fechada) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-22 | API-22: host 0.0.0.0 → erro (falha fechada) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-22 | API-22: host sem porta → erro (falha fechada) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-22 | API-22: host com caminho → erro (falha fechada) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-22 | API-22: URL com esquema → erro (falha fechada) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-23 | API-23: sem NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST nunca conecta ao emulador (produção) | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-24 | API-24: com host local e projeto demo-* conecta UMA vez, em http://host | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |
| API-25 | API-25: emulador apontado para projeto real é recusado antes de qualquer operação de auth | `tests/unit/firebase-emulator.test.ts` | ✅ aprovado |

## Regras do Firestore (P-04, Sprint 00.1) (7)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| RUL-01 | RUL-01: rules_version 2 e um único bloco service cloud.firestore | `tests/unit/firestore-rules.test.ts` | ✅ aprovado |
| RUL-02 | RUL-02: a única permissão é `allow read, write: if false` no curinga recursivo | `tests/unit/firestore-rules.test.ts` | ✅ aprovado |
| RUL-03 | RUL-03: nenhuma condição permissiva (if true, request.auth != null sozinho, funções auxiliares) | `tests/unit/firestore-rules.test.ts` | ✅ aprovado |
| RUL-04 | RUL-04: firebase.json aponta o emulador para este arquivo de regras | `tests/unit/firestore-rules.test.ts` | ✅ aprovado |
| RUL-07 | RUL-07: código das regras é idêntico às regras de produção informadas pelo proprietário (só comentários diferem) | `tests/unit/firestore-rules.test.ts` | ✅ aprovado |
| RUL-05 | RUL-05: premissa de arquitetura — nenhum código de app importa SDK cliente de dados (firebase/firestore, database, storage) | `tests/unit/firestore-rules.test.ts` | ✅ aprovado |
| RUL-06 | RUL-06: Admin SDK (que ignora as regras) só em módulos server-only, nunca 'use client' | `tests/unit/firestore-rules.test.ts` | ✅ aprovado |

## Concorrência e transações (KD-05, Sprint 00.1) (16)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| CON-I-01 | CON-I-01 (KD-05): duas construções paralelas em tiles distintos persistem ambas, com dois débitos | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-02 | CON-I-02: duas construções paralelas no MESMO tile → exatamente uma aceita e um único débito | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-03 | CON-I-03: saldo para uma só construção → a outra recebe 'Dinheiro insuficiente' e o saldo nunca fica negativo | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-04 | CON-I-04: demolições paralelas da mesma construção → um único reembolso | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-05 | CON-I-05: MOVE paralelo da mesma construção para destinos diferentes → uma só construção, num só destino | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-06 | CON-I-06: OCCUPY paralelo na mesma casa → uma família só (sem ocupação dupla) | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-07 | CON-I-07: BUILD e SET_POLICY paralelos → nenhuma escrita perdida (construção, débito e política gravados) | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-08 | CON-I-08: DEMARCATE_REGION paralelos com ids distintos → as duas regiões são salvas | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-09 | CON-I-09: GET e BUILD paralelos com ticks vencidos (GET primeiro) → ticks aplicados uma vez e o BUILD não é sobrescrito | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-09 | CON-I-09: GET e BUILD paralelos com ticks vencidos (BUILD primeiro) → ticks aplicados uma vez e o BUILD não é sobrescrito | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-10 | CON-I-10: ações paralelas de usuários diferentes não conflitam nem se misturam (isolamento por cidade) | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-11 | CON-I-11: reexecução automática da transação não duplica efeitos (1 construção, 1 débito) | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-12 | CON-I-12: contenção esgotada (5 tentativas) → erro sem escrita parcial | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-13 | CON-I-13: criação de cidade concorrente → um único documento, sem recriar o mundo | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-15 | CON-I-15: criação de cidade com contenção esgotada → 500 controlado, nenhum documento (cities/users) criado | `tests/integration/concurrency.test.ts` | ✅ aprovado |
| CON-I-14 | CON-I-14 (KD-17): duas renomeações paralelas → exatamente uma 200 e uma 409 | `tests/integration/concurrency.test.ts` | ✅ aprovado |

## Validação de entrada (KD-07..11/18, Sprint 00.1) (81)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| VAL-I-01 | VAL-I-01 (KD-07): BUILD com buildingType inexistente → 400 controlado, sem débito | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-02 | VAL-I-02 (KD-08): coordenadas string são rejeitadas e nada é persistido (sem sobreposição) | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-03 | VAL-I-03 (KD-09): corpo não-JSON → 400 'Requisição inválida.' | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-04 | VAL-I-04 (KD-10): ação sem cidade criada → 404 CITY_NOT_CREATED, sem criar documento | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: x decimal → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: z nulo → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: x booleano → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: x objeto (injeção) → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: x gigante → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: rotação 4 → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: rotação ausente → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: rotação decimal → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: buildingType '__proto__' → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: buildingType 'toString' → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: buildingType numérico → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: DEMOLISH com buildingType inválido → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: MOVE com destino string → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: ROTATE com rotação string → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: OCCUPY sem coordenadas → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: VACATE com x NaN-like → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: CLOSE com x array → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-05 | VAL-I-05: OPEN com z negativo decimal → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-06 | VAL-I-06: Infinity via JSON (1e999) é rejeitado como coordenada inválida | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-07 | VAL-I-07: fronteira do grid — (0,0) e (31,31) passam pela validação; (-1,0) e (32,0) seguem a regra de jogo sem débito | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-08 | VAL-I-08: campos extras no payload são ignorados (não chegam ao documento) | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: terreno desconhecido → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: lote sem lista → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: lote vazio → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: lote acima do grid inteiro → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: tile do lote com coordenada string → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: citizenId objeto → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: citizenId com barra → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: regionId ausente → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: nome da cidade numérico → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-09 | VAL-I-09: nome da cidade enorme → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-10 | VAL-I-10: SET_TERRAIN_BATCH com tiles duplicados conta cada tile uma vez | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-11 | VAL-I-11 (KD-11): tiles fora do grid ou alíquota fora de 0–100 (TAX_RATE_LIMITS.regional) são rejeitados | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com alíquota -1 → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com alíquota string → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com zona desconhecida → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com classe desconhecida → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com id com caracteres de caminho → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com id vazio → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com nome em branco → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com nome não-string → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com tiles vazio → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com tile decimal → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-12 | VAL-I-12: região com createdAt objeto → 400 sem efeitos colaterais | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-13 | VAL-I-13: fronteira — alíquota 0, 50 e 100 e tiles nos cantos (0,0)/(31,31) são aceitos; campos extras não são persistidos | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-14 | VAL-I-14: tiles duplicados na região são gravados uma vez | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: política ausente → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: política string → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: alíquota de classe string → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: imposto seletivo nulo → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: verba de serviço objeto → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: utilityFunding não-objeto → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: salário acima do teto → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: aluguel string → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: modelo econômico desconhecido → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-15 | VAL-I-15: ideologia desconhecida → 400 sem alterar a política nem o caixa | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-16 | VAL-I-16: Infinity/NaN não chegam ao documento (1e999 no JSON vira Infinity → 400) | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-17 | VAL-I-17: valores válidos fora da faixa continuam normalizados pelo servidor (regra atual POL-I-02) | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-18 | VAL-I-18 (KD-18): displayName não-string → 400 'Nome inválido.' e nada é gravado | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-19 | VAL-I-19: perfil com corpo nulo → 400 sem escrita | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-19 | VAL-I-19: perfil com corpo array → 400 sem escrita | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-19 | VAL-I-19: perfil com nome curto → 400 sem escrita | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-19 | VAL-I-19: perfil com nome longo → 400 sem escrita | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-19 | VAL-I-19: perfil com nome numérico → 400 sem escrita | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-20 | VAL-I-20: criação de cidade com nome numérico → 400 (antes: 500) e nenhum documento criado | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-20 | VAL-I-20: criação de cidade com ideologia objeto → 400 (antes: 500) e nenhum documento criado | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-20 | VAL-I-20: criação de cidade com corpo nulo → 400 (antes: 500) e nenhum documento criado | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-21 | VAL-I-21: criação de cidade com corpo não-JSON (JSON truncado) → 400 e nenhum documento criado | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-21 | VAL-I-21: criação de cidade com corpo não-JSON (texto puro) → 400 e nenhum documento criado | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-I-21 | VAL-I-21: criação de cidade com corpo não-JSON (vazio) → 400 e nenhum documento criado | `tests/integration/validation.test.ts` | ✅ aprovado |
| VAL-01 | VAL-01: corpo não-objeto ou type desconhecido → 'unknown' (contrato API-M-01 preservado) | `tests/unit/validation.test.ts` | ✅ aprovado |
| VAL-02 | VAL-02: todos os tipos de construção do catálogo são aceitos em BUILD; nenhum outro | `tests/unit/validation.test.ts` | ✅ aprovado |
| VAL-03 | VAL-03: ação válida é reconstruída só com os campos do contrato (extras descartados) | `tests/unit/validation.test.ts` | ✅ aprovado |
| VAL-04 | VAL-04: rotação de BUILD 0..3; ROTATE/MOVE aceitam inteiros normalizáveis (\|r\| ≤ 1000) | `tests/unit/validation.test.ts` | ✅ aprovado |
| VAL-05 | VAL-05: lotes de tiles — limite = grid inteiro; duplicatas removidas; região exige tiles dentro do grid | `tests/unit/validation.test.ts` | ✅ aprovado |
| VAL-06 | VAL-06: política — números finitos; teto monetário; enums conhecidos; DEFAULT_POLICY é válida | `tests/unit/validation.test.ts` | ✅ aprovado |
| VAL-07 | VAL-07: a lista de tipos conhecidos cobre exatamente as 17 ações do contrato | `tests/unit/validation.test.ts` | ✅ aprovado |

## Perfil e renomeação (KD-17/20, Sprint 00.1) (5)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| PRF-I-01 | PRF-I-01 (KD-20): a renomeação única continua valendo depois de criar a cidade (2ª renomeação → 409) | `tests/integration/profile.test.ts` | ✅ aprovado |
| PRF-I-02 | PRF-I-02: isRenamed, nome escolhido e anonymousExpiresAt sobrevivem à criação; campos da cidade são acrescentados | `tests/integration/profile.test.ts` | ✅ aprovado |
| PRF-I-03 | PRF-I-03: sem perfil prévio, a criação grava o nome derivado do token e isRenamed continua ausente (renomeação ainda permitida) | `tests/integration/profile.test.ts` | ✅ aprovado |
| PRF-I-04 | PRF-I-04: createdAt do perfil existente não é sobrescrito pela criação da cidade | `tests/integration/profile.test.ts` | ✅ aprovado |
| PRF-I-05 | PRF-I-05: usuário e cidade são gravados no MESMO commit (transação única) | `tests/integration/profile.test.ts` | ✅ aprovado |

## DebugTools (Sprint 02.1) (128)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| ASC-01 | ASC-01 (1, 2): criar/selecionar carrega o cenário no jogo; ajuste de caixa aparece no HUD | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-02 | ASC-02 (3, 4, 5): pausado para o relógio do HUD e o céu; retomar continua; velocidade acelera | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-03 | ASC-03 (6): preset Entardecer leva céu, luz dos prédios e relógio do HUD às 18:00 do cenário | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-04 | ASC-04 (7, 8, 10): desgaste 100 interdita a via na cena; 0 restaura; snapshot devolve o estado renderizado | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-05 | ASC-05 (9): construir pelo menu normal vai para o cenário (game.action), nunca para a cidade oficial | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-06 | ASC-06 (Gabinete): salvar impostos com cenário ativo altera só o cenário | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-07 | ASC-07 (11, 12): sair do cenário volta à cidade oficial intacta; nada experimental foi gravado nela | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-08 | ASC-08 (13): requisição pendente antiga é descartada; resposta após sair não reativa o cenário | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-09 | ASC-09 (13): outra aba altera o cenário → esta aba sincroniza; comando com revisão velha é recusado (409) sem aplicar duas vezes | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-10 | ASC-10 (13): ações automáticas e SYNC_TIME_STAGE não saem com cenário ativo; voltam a funcionar na oficial | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-11 | ASC-11: F5 na mesma aba reabre o cenário ativo; cenário excluído volta à oficial | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-12 | ASC-12 (integridade): 4 cidadãos órfãos da cidade oficial aparecem no cenário com origem 'já na cidade oficial' | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-13 | ASC-13 (prompt 13): 5 cenários seguidos pela UI — inclusive com outro cenário ativo — mostram exatamente as 4 inconsistências da oficial; UI = backend; save oficial intacto | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-14 | ASC-14 (prompt 13): lista longa (32) fica inteira num contêiner rolável próprio; barra limitada; copiar JSON leva o relatório completo | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-15 | ASC-15 (prompt 14): 70 inconsistências (> 50 guardadas) — indicador mostra o total REAL; lista avisa que é parcial; Carregar todas e Copiar JSON trazem as 70 | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| ASC-16 | ASC-16 (prompt 17): chegadas do tráfego no cenário saem em UM lote traffic.completeTrips; pausado recusa; fonte trocada não envia; oficial intacta | `tests/integration/active-scenario.test.tsx` | ✅ aprovado |
| DBG-I-47 | DBG-I-47 (02.1.0): cenário B real é importado e o replay reproduz exatamente o estado final exportado | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-47 | DBG-I-47 (02.1.1): cenário B real é importado e o replay reproduz exatamente o estado final exportado | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-47 | DBG-I-47 (02.1.2): cenário B real é importado e o replay reproduz exatamente o estado final exportado | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-48 | DBG-I-48 (02.1.0): perfil de regressão C real passa (replay + resultados + invariantes) | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-48 | DBG-I-48 (02.1.1): perfil de regressão C real passa (replay + resultados + invariantes) | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-48 | DBG-I-48 (02.1.2): perfil de regressão C real passa (replay + resultados + invariantes) | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-49 | DBG-I-49 (02.1.0): patch A real é aplicado num cenário pelo comando balance.applyPatch | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-49 | DBG-I-49 (02.1.1): patch A real é aplicado num cenário pelo comando balance.applyPatch | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-49 | DBG-I-49 (02.1.2): patch A real é aplicado num cenário pelo comando balance.applyPatch | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-50 | DBG-I-50: arquivo incompatível com a própria versão ou de versão desconhecida é recusado e nada é criado | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-51 | DBG-I-51 (pendência do limite de 500): operação que sai do registro de replay é sinalizada; exportação infiel B/C é recusada; restaurar volta a permitir | `tests/integration/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-I-44 | DBG-I-44: com 60 inconsistências (> 50 guardadas) o relatório traz total real e a recusa usa a contagem REAL — demolir casa ocupada (+4) é recusado | `tests/integration/debugtools-integrity-guard.test.ts` | ✅ aprovado |
| DBG-I-46 | DBG-I-46: compatibilidade — documento anterior (integrity só {ok, issues}) continua legível; a visão recalcula total; a recusa usa o estado, não o armazenado | `tests/integration/debugtools-integrity-guard.test.ts` | ✅ aprovado |
| DBG-I-01 | DBG-I-01: sem DEBUGTOOLS_ENABLED tudo fica desativado e nada é gravado | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-02 | DBG-I-02: NODE_ENV=development sozinho não habilita | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-03 | DBG-I-03: habilitado, mas uid fora da allowlist → 403 FORBIDDEN | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-04 | DBG-I-04: papel somente leitura não cria cenário | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-05 | DBG-I-05: sem token → 401; token inválido → 401 | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-06 | DBG-I-06: comando fora da allowlist, campo extra, JSON inválido e cliente-only → 400 | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-07 | DBG-I-07: limite de taxa por usuário → 429 | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-08 | DBG-I-08: cenário em branco grava só em debug*; cities/ e users/ intactos | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-09 | DBG-I-09: cópia da minha cidade não altera a cidade real (preservação dos saves normais) | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-10 | DBG-I-10: outro usuário autorizado não acessa o cenário alheio | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-11 | DBG-I-11: rotas do jogador continuam iguais e nunca tocam debug* | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-12 | DBG-I-12: ajustar saldo (adicionar/remover/definir/zerar) é exato e entra no histórico | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-13 | DBG-I-13: commandId repetido não duplica o efeito | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-14 | DBG-I-14: revisão esperada divergente → 409 sem alterar nada | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-15 | DBG-I-15: avançar 1 dia aplica 48 lançamentos; sem economia o caixa não muda | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-16 | DBG-I-16: congelar despesas mantém o caixa; balanceamento substituído muda o custo real | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-17 | DBG-I-17: patch de configuração (A) validado é aplicado; item com reinício é recusado | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-18 | DBG-I-18: ciclos manuais não movem o relógio | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-19 | DBG-I-19: alíquota e verba passam pela ação real SET_POLICY | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-20 | DBG-I-20: ir para 18:00 nunca retrocede; ir para dia passado é recusado | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-21 | DBG-I-21: pausar congela; retomar com velocidade 10× avança 10 min de jogo por minuto real | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-22 | DBG-I-22: 1 tick = 30 s de jogo-real; salto em passos diários equivale ao agregado no caixa sem moradores | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-23 | DBG-I-23: população sintética e remoção preservam a integridade referencial | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-24 | DBG-I-24: OCCUPY real funciona na cópia com redes; override de felicidade é explícito | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-25 | DBG-I-25: construção com caixa negativo é recusada; com construção gratuita não cobra | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-26 | DBG-I-26: dinheiro ilimitado fixa o caixa e restaura o anterior ao desligar | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-27 | DBG-I-27: desgaste de via segue os limites do motor; evento de dano é registrado | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-28 | DBG-I-28: restaurar snapshot volta o estado inteiro e pausa o relógio (sem subtrair timestamps) | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-29 | DBG-I-29: desfazer e refazer; comando novo invalida o refazer | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-30 | DBG-I-30: excluir cenário remove documentos debug* e mantém o resto | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-31 | DBG-I-31: limite de 5 cenários por usuário | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-32 | DBG-I-32: cenário exportado (B) não contém credenciais nem uid | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-33 | DBG-I-33: importar com replay reproduz o estado final esperado | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-34 | DBG-I-34: importação inválida é recusada com prévia de erros e nada é criado | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-35 | DBG-I-35: perfil de regressão (C) passa; resultado adulterado falha | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-36 | DBG-I-36: presets usam comandos reais | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-39 | DBG-I-39: 2.000 cidadãos sintéticos + 1 ano em passos diários dentro do orçamento de tempo e do documento | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-37 | DBG-I-37: todo comando de servidor do registro tem execução real (nenhum controle falso) | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-38 | DBG-I-38: coeficientes padrão continuam idênticos aos da Sprint 01 | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-40 | DBG-I-40: BUILD, ROTATE, MOVE, terreno, regiões, CLOSE/OPEN, VACATE, DEMOLISH, SET_POLICY e RENAME_CITY mudam só o cenário | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-41 | DBG-I-41: ações automáticas (OCCUPY, ARRIVE_*, SYNC_TIME_STAGE) e ações inválidas são recusadas sem mudar revisão | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-42 | DBG-I-42: desfazer reverte a ação; exportar/importar com replay reproduz a construção | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-43 | DBG-I-43: 5 cenários seguidos da MESMA cidade oficial com 4 inconsistências → cada um tem exatamente 4, sem acúmulo, sem cidadão duplicado e sem alterar o save oficial | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| DBG-I-45 | DBG-I-45: GET ?integrity=all pagina TODAS as inconsistências sob demanda, sem gravar nada; parâmetros validados; isolamento por usuário | `tests/integration/debugtools.test.ts` | ✅ aprovado |
| ASU-01 | ASU-01: sem cenário, sourceNow é o próprio instante real (cidade oficial inalterada) | `tests/unit/activeScenario.test.ts` | ✅ aprovado |
| ASU-02 | ASU-02: pausado congela o instante virtual; em execução avança speed × tempo real | `tests/unit/activeScenario.test.ts` | ✅ aprovado |
| ASU-03 | ASU-03: reconciliação — aceita só o cenário ativo e revisão ≥ atual | `tests/unit/activeScenario.test.ts` | ✅ aprovado |
| ASU-04 | ASU-04: id do cenário ativo fica só nesta aba (sessionStorage) e é validado | `tests/unit/activeScenario.test.ts` | ✅ aprovado |
| ASU-05 | ASU-05: relógio visual 'real' segue a fonte ativa; override fixo (F4 visual) continua prevalecendo | `tests/unit/activeScenario.test.ts` | ✅ aprovado |
| ASU-06 | ASU-06: 4 cidadãos órfãos → 4 referentialIntegrity com origem OFFICIAL_CITY quando o clone os herdou | `tests/unit/activeScenario.test.ts` | ✅ aprovado |
| ASU-07 | ASU-07: problema ausente na oficial → SCENARIO; sem referência → UNKNOWN; cenário vazio/importado → SCENARIO | `tests/unit/activeScenario.test.ts` | ✅ aprovado |
| ASU-08 | ASU-08 (prompt 13): relatório JSON traz TODAS as inconsistências, a origem e a contagem real da oficial (sem teto) | `tests/unit/activeScenario.test.ts` | ✅ aprovado |
| ASU-09 | ASU-09 (prompt 14): checkIntegrity guarda até 50 itens mas informa total/truncated reais; integrityTotal aceita relatórios antigos | `tests/unit/activeScenario.test.ts` | ✅ aprovado |
| DBG-26 | DBG-26: tabela explícita coerente; perfis 02.1.0/02.1.1/02.1.2 = comandos que existiam em cada versão | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-27 | DBG-27 (02.1.0): arquivos reais A, B e C exportados pela versão são aceitos e validados pelas regras dela | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-27 | DBG-27 (02.1.1): arquivos reais A, B e C exportados pela versão são aceitos e validados pelas regras dela | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-27 | DBG-27 (02.1.2): arquivos reais A, B e C exportados pela versão são aceitos e validados pelas regras dela | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-28 | DBG-28: comandos, argumentos e parâmetros validados individualmente pela versão do arquivo | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-29 | DBG-29 (00.0.0): versão desconhecida, futura ou malformada é recusada (nunca aceita por padrão) | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-29 | DBG-29 (02.1.3): versão desconhecida, futura ou malformada é recusada (nunca aceita por padrão) | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-29 | DBG-29 (02.2.0): versão desconhecida, futura ou malformada é recusada (nunca aceita por padrão) | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-29 | DBG-29 (2.1.1): versão desconhecida, futura ou malformada é recusada (nunca aceita por padrão) | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-29 | DBG-29 (): versão desconhecida, futura ou malformada é recusada (nunca aceita por padrão) | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-29 | DBG-29 (2.11): versão desconhecida, futura ou malformada é recusada (nunca aceita por padrão) | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-29 | DBG-29 (null): versão desconhecida, futura ou malformada é recusada (nunca aceita por padrão) | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-29 | DBG-29 (undefined): versão desconhecida, futura ou malformada é recusada (nunca aceita por padrão) | `tests/unit/debugtools-compat.test.ts` | ✅ aprovado |
| DBG-30 | DBG-30: cada comando é listado por um único módulo, e esse módulo é o dono do comando | `tests/unit/debugtools-organization.test.ts` | ✅ aprovado |
| DBG-31 | DBG-31: cada comando tem exatamente um local (formulário, painel, rodapé, equivalente ou interno); formulários só no módulo dono | `tests/unit/debugtools-organization.test.ts` | ✅ aprovado |
| DBG-32 | DBG-32: comandos equivalentes não têm controle próprio e levam ao equivalente (mesmo handler do motor) | `tests/unit/debugtools-organization.test.ts` | ✅ aprovado |
| DBG-33 | DBG-33: cada parâmetro é exibido só no módulo dono | `tests/unit/debugtools-organization.test.ts` | ✅ aprovado |
| DBG-34 | DBG-34: seletores de entidade fora de contexto não existem — um tipo por módulo, chunks bloqueados sem seletor ativo | `tests/unit/debugtools-organization.test.ts` | ✅ aprovado |
| DBG-35 | DBG-35: eventos com o mesmo efeito de um comando de domínio só aparecem no domínio; nenhum evento bloqueado é disparável | `tests/unit/debugtools-organization.test.ts` | ✅ aprovado |
| DBG-36 | DBG-36: controles bloqueados não se repetem entre módulos nem repetem um módulo bloqueado | `tests/unit/debugtools-organization.test.ts` | ✅ aprovado |
| DBG-37 | DBG-37: a matriz de localização cobre cada comando, parâmetro, evento e entidade exatamente uma vez | `tests/unit/debugtools-organization.test.ts` | ✅ aprovado |
| DBG-01 | DBG-01: ids únicos e referências cruzadas válidas (módulo ↔ comando ↔ parâmetro ↔ evento) | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-02 | DBG-02: todo módulo tem nome, descrição, sprint, versão, dependências e critério | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-03 | DBG-03: módulos bloqueados não têm comandos nem parâmetros (nenhum controle falso) | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-04 | DBG-04: categorias do roadmap visíveis desde a v1 com a sprint correta | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-05 | DBG-05: desbloqueio progressivo — mecânicas existentes ativas, controles 00.3/00.4 bloqueados por item | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-06 | DBG-06: God Mode declara regras suspensas, escopo e término | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-07 | DBG-07: parâmetros de balanceamento apontam para os coeficientes reais com o valor de fábrica | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-08 | DBG-08: busca global sem acento encontra módulos bloqueados e comandos | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-09 | DBG-09: presets e inspetores só usam comandos registrados | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-10 | DBG-10: comando desconhecido, campos extras e args fora do esquema são recusados | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-11 | DBG-11: tipos, faixas e opções dos argumentos | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-12 | DBG-12: comandos de cliente nunca são aceitos pelo servidor; comando de cenário exige sandboxId | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-13 | DBG-13: pausado congela; velocidade multiplica; reancorar preserva o instante | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-14 | DBG-14: próximo hh:mm nunca é zero nem negativo; dia passado → null | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-15 | DBG-15: salto em passos cobre exatamente o total | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-16 | DBG-16: gerador com semente é determinístico e em [0,1) | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-17 | DBG-17: integridade referencial, ids duplicados e casas ocupadas sem moradores | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-18 | DBG-18: patch A contém só diferenças efetivas, com origem, unidade e autoridade | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-19 | DBG-19: importação valida versão, commit, ids, faixas e valor anterior; nunca código | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-20 | DBG-20: credenciais e identidade são detectadas em qualquer profundidade | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-21 | DBG-21: cenário B e perfil C recusam formato errado e comandos fora da allowlist | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-22 | DBG-22: tolerâncias absolutas e relativas | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-23 | DBG-23: precisa de DEBUGTOOLS_ENABLED=true exato E uid na allowlist; NODE_ENV não conta | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-24 | DBG-24: limite de taxa por janela e por usuário | `tests/unit/debugtools.test.ts` | ✅ aprovado |
| DBG-25 | DBG-25: matriz documenta todo módulo, comando, parâmetro e evento com o estado do registro | `tests/unit/debugtools.test.ts` | ✅ aprovado |

## UI e navegador (45)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| UI-40 | UI-40: o controlador dia/noite não usa clock.getDelta() e deriva o quadro do relógio compartilhado | `tests/unit/dayNight.test.ts` | ✅ aprovado |
| UI-C-01 | UI-C-01: casa — alvo no centro da casa (com altura), câmera perto e casa centralizada | `tests/unit/components/cameraFocus.dom.test.ts` | ✅ aprovado |
| UI-C-02 | UI-C-02: prédio grande/alto — distância maior que a da casa e o prédio inteiro enquadrado | `tests/unit/components/cameraFocus.dom.test.ts` | ✅ aprovado |
| UI-C-03 | UI-C-03: estrada — a via tem prioridade sobre a rede elétrica do mesmo tile e o alvo fica no chão | `tests/unit/components/cameraFocus.dom.test.ts` | ✅ aprovado |
| UI-C-04 | UI-C-04: entidades em regiões diferentes (cantos do mapa) — cada foco centraliza a sua entidade | `tests/unit/components/cameraFocus.dom.test.ts` | ✅ aprovado |
| UI-C-05 | UI-C-05: a inércia de um arrasto anterior NÃO desloca a câmera depois do foco | `tests/unit/components/cameraFocus.dom.test.ts` | ✅ aprovado |
| UI-C-06 | UI-C-06: navegação normal após o foco (arrastar gira em torno da entidade; rolar aproxima) | `tests/unit/components/cameraFocus.dom.test.ts` | ✅ aprovado |
| UI-C-07 | UI-C-07: interação do usuário durante a transição cancela o foco (não briga com o jogador) | `tests/unit/components/cameraFocus.dom.test.ts` | ✅ aprovado |
| UI-C-08 | UI-C-08: recentralizar volta à pose inicial (posição, alvo e distância) | `tests/unit/components/cameraFocus.dom.test.ts` | ✅ aprovado |
| UI-C-09 | UI-C-09: ângulo polar fora dos limites é corrigido; direção (azimute) atual preservada | `tests/unit/components/cameraFocus.dom.test.ts` | ✅ aprovado |
| UI-41 | UI-41: anoitece sem resposta do servidor e re-renderiza só nos degraus (17:59 → 20:00) | `tests/unit/components/day-night.dom.test.tsx` | ✅ aprovado |
| UI-42 | UI-42: após F5 (montagem nova) o estado é igual ao da cena que ficou aberta | `tests/unit/components/day-night.dom.test.tsx` | ✅ aprovado |
| UI-43 | UI-43: sem cidade (clockStartedAt ausente ou inválido) fica no dia, como na baseline | `tests/unit/components/day-night.dom.test.tsx` | ✅ aprovado |
| UI-44 | UI-44: brilho das janelas segue o degrau de intensidade; noite plena igual à baseline (0,9) | `tests/unit/components/day-night.dom.test.tsx` | ✅ aprovado |
| UI-52 | UI-52: em todas as categorias renderizadas, cada comando aparece uma única vez e só no módulo dono; nada interno/equivalente vira controle | `tests/unit/components/debugtools-organization.dom.test.tsx` | ✅ aprovado |
| UI-53 | UI-53: cada módulo tem no máximo o seletor da própria entidade — sem abas Cidadãos/Construções/Vias/Bairros/Chunks | `tests/unit/components/debugtools-organization.dom.test.tsx` | ✅ aprovado |
| UI-54 | UI-54: a entidade selecionada é usada automaticamente pelos comandos do módulo, sem digitar identificador | `tests/unit/components/debugtools-organization.dom.test.tsx` | ✅ aprovado |
| UI-55 | UI-55: cada parâmetro aparece numa única tabela, no módulo dono; o balanceamento mostra só os seus | `tests/unit/components/debugtools-organization.dom.test.tsx` | ✅ aprovado |
| UI-56 | UI-56: busca e favoritos levam ao controle original (destacado), sem cópia; equivalentes levam ao equivalente; internos não aparecem | `tests/unit/components/debugtools-organization.dom.test.tsx` | ✅ aprovado |
| UI-57 | UI-57: ações e indicadores com local único — desfazer/refazer, exportar, histórico/console, presets, eventos, relógio visual e resumo | `tests/unit/components/debugtools-organization.dom.test.tsx` | ✅ aprovado |
| UI-58 | UI-58: nenhuma funcionalidade inexistente tem controle ativo | `tests/unit/components/debugtools-organization.dom.test.tsx` | ✅ aprovado |
| UI-45 | UI-45: F4 abre o DebugTools, F3 abre o DevTools e os dois convivem abertos | `tests/unit/components/debugtools.dom.test.tsx` | ✅ aprovado |
| UI-46 | UI-46: servidor desativado → aviso, registro navegável e nenhum comando habilitado | `tests/unit/components/debugtools.dom.test.tsx` | ✅ aprovado |
| UI-47 | UI-47: todas as categorias visíveis; módulo bloqueado mostra sprint e nenhum controle | `tests/unit/components/debugtools.dom.test.tsx` | ✅ aprovado |
| UI-48 | UI-48: relógio visual fixo muda só a aparência (indicador) e volta ao real | `tests/unit/components/debugtools.dom.test.tsx` | ✅ aprovado |
| UI-49 | UI-49: comando de servidor envia commandId, sandboxId e revisão esperada; argumento inválido nem sai do navegador | `tests/unit/components/debugtools.dom.test.tsx` | ✅ aprovado |
| UI-30 | UI-30: só 404 CITY_NOT_CREATED abre a criação de cidade | `tests/unit/components/game-page.dom.test.tsx` | ✅ aprovado |
| UI-31 | UI-31: erro 500 mostra a falha (sem modal de criação) e 'Tentar novamente' refaz a leitura | `tests/unit/components/game-page.dom.test.tsx` | ✅ aprovado |
| UI-32 | UI-32: 401 oferece entrar novamente (logout → login), nunca a criação | `tests/unit/components/game-page.dom.test.tsx` | ✅ aprovado |
| UI-33 | UI-33: outro 404 (sem CITY_NOT_CREATED) e falha de rede também não abrem a criação | `tests/unit/components/game-page.dom.test.tsx` | ✅ aprovado |
| UI-34 | UI-34: sem sessão redireciona para /login sem consultar a cidade | `tests/unit/components/game-page.dom.test.tsx` | ✅ aprovado |
| UI-01 | UI-01: mostra os valores autoritativos do servidor formatados em pt-BR | `tests/unit/components/hud.dom.test.tsx` | ✅ aprovado |
| UI-01b | UI-01b: caixa em centavos (Sprint 01) — inteiro sem casas, centavos quando existem, negativo destacado | `tests/unit/components/hud.dom.test.tsx` | ✅ aprovado |
| UI-02 | UI-02: não renderiza sem mensagem e auto-dispensa após 3,2 s | `tests/unit/components/hud.dom.test.tsx` | ✅ aprovado |
| UI-51 | UI-51: cidadão em HOME com casa demolida aparece com moradia inexistente (inconsistência); morador válido aparece normal | `tests/unit/components/inspectorHome.dom.test.tsx` | ✅ aprovado |
| UI-20 | UI-20: população e totais do Gabinete são os do servidor; casa vaga não conta (KD-02) | `tests/unit/components/mayor-panel.dom.test.tsx` | ✅ aprovado |
| UI-21 | UI-21: cada rubrica exibida corresponde ao orçamento do servidor, com a base efetiva | `tests/unit/components/mayor-panel.dom.test.tsx` | ✅ aprovado |
| UI-22 | UI-22: rascunho é marcado como estimativa e usa computeBudget com os mesmos dados (prévia = servidor) | `tests/unit/components/mayor-panel.dom.test.tsx` | ✅ aprovado |
| UI-24 | UI-24: interface usa os mesmos limites do backend (0–100%) e aceita alíquotas extremas | `tests/unit/components/mayor-panel.dom.test.tsx` | ✅ aprovado |
| UI-25 | UI-25: a 100% a prévia do Gabinete continua idêntica ao cálculo do servidor (renda = salário dos empregados) | `tests/unit/components/mayor-panel.dom.test.tsx` | ✅ aprovado |
| UI-23 | UI-23: caixa negativo é avisado no Gabinete (construções bloqueadas) | `tests/unit/components/mayor-panel.dom.test.tsx` | ✅ aprovado |
| UI-50 | UI-50: painéis B/C mostram ocupação do registro; com operações fora do limite, alerta explícito de exportação indisponível | `tests/unit/components/replayLog.dom.test.tsx` | ✅ aprovado |
| UI-50b | UI-50b: sem cenário ativo (ou servidor antigo sem o campo) nada é mostrado | `tests/unit/components/replayLog.dom.test.tsx` | ✅ aprovado |
| UI-10 | UI-10 (KD-21): useGame é chamado em todo render, inclusive sem tile selecionado (regra dos hooks) | `tests/unit/components/tile-inspector.dom.test.tsx` | ✅ aprovado |
| UI-11 | UI-11 (KD-21): aberto → fechado → aberto no mesmo componente não quebra a ordem dos hooks | `tests/unit/components/tile-inspector.dom.test.tsx` | ✅ aprovado |

## Defeitos conhecidos (expected-failure) (10)

| ID | Cenário / regra | Arquivo | Resultado |
|---|---|---|---|
| KD-03 | KD-03 evidência: casa sem utilidades é listada como destino de spawn | `tests/regression/pending/pure-logic.test.ts` | ✅ aprovado |
| KD-03 | KD-03 regra desejada: spawn só escolhe casas que o servidor aceitaria (energia e água ativas) | `tests/regression/pending/pure-logic.test.ts` | 🟠 falha esperada (defeito presente) |
| KD-04 | KD-04 evidência: apenas 6 de 12 dimensões são devolvidas (também é erro TS2740 no typecheck) | `tests/regression/pending/pure-logic.test.ts` | ✅ aprovado |
| KD-04 | KD-04 regra desejada: todas as dimensões declaradas em CitizenOpinion existem e são numéricas | `tests/regression/pending/pure-logic.test.ts` | 🟠 falha esperada (defeito presente) |
| KD-06 | KD-06 evidência: com uma ação no dia 10 o desgaste no dia 20 é 20, sem ela é 40 | `tests/regression/pending/server.test.ts` | ✅ aprovado |
| KD-06 | KD-06 regra desejada: o desgaste após o mesmo tempo independe de quantas ações/leituras houve | `tests/regression/pending/server.test.ts` | 🟠 falha esperada (defeito presente) |
| KD-12 | KD-12 evidência | `tests/regression/pending/server.test.ts` | ✅ aprovado |
| KD-12 | KD-12 regra desejada: MOVE aplica as mesmas restrições de terreno do BUILD | `tests/regression/pending/server.test.ts` | 🟠 falha esperada (defeito presente) |
| KD-19 | KD-19 evidência: a mensagem contém o caractere de substituição U+FFFD | `tests/regression/pending/server.test.ts` | ✅ aprovado |
| KD-19 | KD-19 regra desejada: 'Nenhuma construção encontrada aqui.' em UTF-8 correto | `tests/regression/pending/server.test.ts` | 🟠 falha esperada (defeito presente) |

## Distribuição dos defeitos remanescentes (consolidação da baseline)

| KD | Sprint de destino | Regra desejada (`it.fails`) nesta execução |
|---|---|---|
| KD-03 | 03 | 🟠 falha esperada (defeito presente) |
| KD-04 | 13 | 🟠 falha esperada (defeito presente) |
| KD-06 | 00.4 (antecipado da 07, D-13) | 🟠 falha esperada (defeito presente) |
| KD-12 | 03 (todas as construções: terreno, ocupação e conectividade; sem relevo da 0.8) | 🟠 falha esperada (defeito presente) |
| KD-19 | 03 | 🟠 falha esperada (defeito presente) |

### Defeitos corrigidos e promovidos

| KD | Sprint | Testes promovidos | Resultado nesta execução |
|---|---|---|---|
| KD-02 | 01 | UI-20, UI-21, UI-22 | ✅ aprovados |
| KD-13 | 01 | UI-30, UI-31, UI-32, UI-33, UI-34 | ✅ aprovados |
| KD-14 | 01 | PER-06, PER-07, PER-08 | ✅ aprovados |
| KD-01 | 02 | CLK-14, CLK-15, CLK-16 | ✅ aprovados |
| KD-22 | 02.1 (antecipado da 03) | CID-I-30, CID-I-31, CID-I-32, CID-I-33, CID-I-34, CID-I-35, CID-I-36, CID-I-37, CID-I-38, CID-I-39, CID-I-40 | ✅ aprovados |

## Fora do `pnpm test:matrix` — dependem de infraestrutura

> Casos **escritos**; o resultado abaixo é o último registro manual de execução real, não deste comando.

| ID | Cenário / regra | Arquivo | Comando | Último resultado registrado |
|---|---|---|---|---|
| AEM-01 | AEM-01: convidado anônimo pelo SDK cliente real (via ponte) obtém token aceito pela API e cria a cidade | `tests/emulator-auth/auth-bridge.test.ts` | `pnpm test:emulator:auth` (Auth Emulator, sem Java) | ✅ 4/4 aprovados (validação final da Sprint 00.1, sandbox) |
| AEM-02 | AEM-02: identidade vem do token — usuário B não altera a cidade de A, mesmo informando o cityId de A | `tests/emulator-auth/auth-bridge.test.ts` | `pnpm test:emulator:auth` (Auth Emulator, sem Java) | ✅ 4/4 aprovados (validação final da Sprint 00.1, sandbox) |
| AEM-03 | AEM-03: token malformado ou ausente → 401 (o emulador não abre bypass para lixo) | `tests/emulator-auth/auth-bridge.test.ts` | `pnpm test:emulator:auth` (Auth Emulator, sem Java) | ✅ 4/4 aprovados (validação final da Sprint 00.1, sandbox) |
| AEM-04 | AEM-04: renomeação única + criação de cidade com token real (KD-20 de ponta a ponta) | `tests/emulator-auth/auth-bridge.test.ts` | `pnpm test:emulator:auth` (Auth Emulator, sem Java) | ✅ 4/4 aprovados (validação final da Sprint 00.1, sandbox) |
| EMU-01 | EMU-01: criar cidade grava cities/{uid} e o GET devolve os mesmos dados após nova leitura | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-02 | EMU-02: ação BUILD persiste e debita o tesouro no Firestore real | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-03 | EMU-03: token inválido → 401 e nada é gravado | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-04 | EMU-04: usuário B não lê nem altera a cidade de A | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-05 | EMU-05: cliente autenticado NÃO lê o próprio documento direto no Firestore (todo acesso via API) | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-06 | EMU-06: cliente anônimo NÃO lê users/ nem cities/ | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-07 | EMU-07: dono autenticado NÃO altera o próprio dinheiro direto no Firestore; documento intacto | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-08 | EMU-08: usuário B NÃO lê, escreve nem apaga a cidade de A direto no Firestore | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-09 | EMU-09: cliente sem autenticação NÃO cria documentos em cities/ nem users/ | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-10 | EMU-10: dono NÃO burla a regra de renomeação gravando users/{uid}.isRenamed direto | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-11 | EMU-11: listagem de coleções (cities, users) negada para anônimo e autenticado | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-12 | EMU-12: operação legítima continua funcionando pela API (Admin SDK) com as regras deny-all | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-13 | EMU-13: duas construções paralelas em tiles distintos persistem ambas, com dois débitos | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-14 | EMU-14: duas construções paralelas no MESMO tile → exatamente uma aceita e um único débito | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-15 | EMU-15: demolições paralelas da mesma construção → um único reembolso | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| EMU-16 | EMU-16 (KD-17): duas renomeações de perfil paralelas → exatamente uma 200 e uma 409 | `tests/emulator/api-firestore.test.ts` | `pnpm test:emulator` (Auth + Firestore Emulator, Java 21) | ⏳ NÃO EXECUTADO (sem Java no sandbox) — docs/VALIDACAO_LOCAL.md §8.2 |
| E2E-01 | E2E-01: landing carrega com marca e ação principal, sem erros inesperados | `tests/e2e/smoke.spec.ts` | `pnpm test:e2e` (Chromium ×3 viewports) / `pnpm test:e2e:webkit` | ✅ Chromium 12/12 (execução da Sprint 00.1); ⏳ WebKit NÃO EXECUTADO |
| E2E-02 | E2E-02: /login carrega | `tests/e2e/smoke.spec.ts` | `pnpm test:e2e` (Chromium ×3 viewports) / `pnpm test:e2e:webkit` | ✅ Chromium 12/12 (execução da Sprint 00.1); ⏳ WebKit NÃO EXECUTADO |
| E2E-03 | E2E-03: /game e /game/mayor sem sessão redirecionam para /login | `tests/e2e/smoke.spec.ts` | `pnpm test:e2e` (Chromium ×3 viewports) / `pnpm test:e2e:webkit` | ✅ Chromium 12/12 (execução da Sprint 00.1); ⏳ WebKit NÃO EXECUTADO |
| E2E-04 | E2E-04: convidado local entra em /game; sem backend autenticado a UI não quebra | `tests/e2e/smoke.spec.ts` | `pnpm test:e2e` (Chromium ×3 viewports) / `pnpm test:e2e:webkit` | ✅ Chromium 12/12 (execução da Sprint 00.1); ⏳ WebKit NÃO EXECUTADO |
| E2E-10 | E2E-10: convidado cria cidade, vê HUD, abre gabinete e a cidade persiste após recarga | `tests/e2e/full-flow.emulator.spec.ts` | E2E com emulador completo (docs/VALIDACAO_LOCAL.md §8.3) | ⏳ NÃO EXECUTADO (depende do Firestore Emulator) |
