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

## 4. Não executado no sandbox

- E2E (Playwright), WebKit e Firestore Emulator: rodam na CI; o DebugTools não adicionou casos E2E nem de emulador (as regras do Firestore não mudaram).
- Desempenho em GPU real do relógio visual acelerado: roteiro manual §10.

## 5. Regra para as sprints futuras

Cada sprint que desbloqueia um módulo ou comando adiciona, no mínimo:
1. caso de registro (o DBG-03/DBG-I-37 já impedem controle sem handler);
2. caso de efeito real no cenário (`DBG-I-xx`), comparando com a regra do jogo;
3. caso de integridade e, se o comando for reexecutável, de replay (B) e de regressão (C);
4. atualização de `docs/DEBUGTOOLS_MODULOS.md` (o DBG-25 falha se faltar).
