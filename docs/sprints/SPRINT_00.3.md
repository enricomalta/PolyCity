# Sprint 00.3 — Migração para Supabase e PostgreSQL

**Destino:** técnica (sem mudança de versão; pertence ao ciclo 0.7.0) | **Pré-requisito:** Sprint 01 homologada e Sprint 02 concluída (Opção A aprovada, D-01; `docs/PLANO_ESCALABILIDADE.md` §7); projeto `polycity-dev` criado (D-09); decisão ⏳ de autenticação | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Trocar a persistência autoritativa do documento único do Firestore (`cities/{uid}`) por PostgreSQL gerenciado (Supabase), mantendo a API, as regras de jogo (em especial as regras econômicas da Sprint 01) e os saves. Ao mesmo tempo, preparar os contratos de coordenadas globais e de territórios, sem implementar a expansão.

## 2. Escopo
- Modelo relacional mínimo em paridade com `CityDoc`: `profiles`, `cities`, `buildings`, `citizens`, `regions`, `terrain_overrides`, política da cidade (colunas ou `jsonb` validado) e `game_commands`.
- Camada de repositório (interface) entre `lib/game/server.ts` e o provedor, com um adaptador Firestore (atual) e um adaptador PostgreSQL.
- Transações e controle de concorrência equivalentes à Sprint 00.1: `version` otimista ou `SELECT … FOR UPDATE`, decidido por teste.
- Dinheiro em centavos inteiros (`bigint`) com paridade numérica da Sprint 01 (AR-04).
- `schema_version` e migrações versionadas (AR-05); `command_id` idempotente (AR-06).
- RLS habilitado e deny-by-default em todas as tabelas; o backend acessa com credencial de servidor só por variável de ambiente.
- Script idempotente de migração Firestore → PostgreSQL, executado em emulador e banco local.
- Contrato (tipos e colunas) de coordenadas globais `gx/gz` e `city_chunks`, com o mapa atual como chunk (0,0) (`docs/EXPANSAO_TERRITORIAL.md` §3).

## 3. Fora do escopo
- Expansão territorial, novas mecânicas, alteração de fórmulas ou de balanceamento.
- Cutover de produção, desligamento do Firestore, alteração ou publicação das regras do Firebase (o deny-all de produção é mantido).
- Deploy; mudança de workflow de CI sem autorização (um serviço Postgres na CI exige autorização).
- Instalar dependências sem aprovação do proprietário (o cliente PostgreSQL e o Supabase CLI são decisões desta sprint, com autorização).

## 4. Dependências
- Sprint 01 (regras econômicas a preservar) e retificação tributária (PR #7).
- ⏳ Decisão de autenticação: manter o Firebase Auth e validar o token no backend, ou migrar para o Supabase Auth.
- ✅ **Projeto Supabase de desenvolvimento `polycity-dev` criado pelo proprietário** (2026-12-14, D-09), com **RLS automático**. Nenhuma migration foi executada, e a primeira só pode acontecer quando esta sprint for autorizada.
- ✅ **Variáveis de ambiente** cadastradas pelo proprietário na Vercel e declaradas em `.env.example` (commit `a848d65`). Aparecem aqui só pelo nome, nunca pelo valor:

  | Variável | Uso previsto | Exposição |
  |---|---|---|
  | `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto | pública (cliente) |
  | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | chave publicável | pública por design; sem acesso a dados graças à RLS sem políticas para `anon`/`authenticated` |
  | `SUPABASE_SECRET_KEY` | operações de backend | **somente servidor**; nunca no bundle (S-02) |
  | `DATABASE_URL` | conexão da aplicação (pooler) | somente servidor |
  | `DIRECT_URL` | conexão direta para migrations | somente servidor e ferramenta de migration |

- ✅ As variáveis do Firebase (cliente e Admin SDK) **continuam disponíveis** e em uso durante a migração (adaptadores paralelos). Nenhuma é removida antes do cutover autorizado.
- ✅ **Escopo confirmado (D-11, 2026-12-14):** as cinco variáveis estão no ambiente **Production** da Vercel. Hoje é o **único ambiente hospedado**, usado para desenvolvimento e testes. A separação definitiva entre homologação e produção será feita depois.
  - Se as variáveis não estiverem também no escopo Preview, os deploys de preview (PRs) não as recebem. Por isso, o código desta sprint deve funcionar sem elas, com o adaptador Firebase como padrão.
  - O deploy de produção acontece só a partir de `main`, e esta sprint não faz deploy.
  - Antes de gravar dados reais de jogadores no PostgreSQL, separar homologação e produção (risco R-10).
  - Valores de credenciais nunca são pedidos nem registrados.
- **RLS automático** não substitui os testes. Toda tabela criada precisa ter teste negativo com a chave publicável (S-01), e qualquer política explícita exige justificativa.
- Suíte de testes existente (fake Firestore + emulador) como oráculo de paridade.

## 5. Requisitos funcionais
- Todas as rotas atuais (`GET`/`POST /api/cities/[cityId]`, `POST /api/cities/[cityId]/actions`, `GET`/`POST /api/profile`) respondem igual com o adaptador PostgreSQL.
- Criação de cidade, ações, ticks de orçamento e migração da política (KD-14) produzem o mesmo estado que o adaptador Firestore.
- Repetir um comando com o mesmo `command_id` não repete o efeito (por exemplo, construção debitada uma vez).
- Um save migrado do Firestore preserva IDs, coordenadas, saldo, política, seed, `terrainOverrides`, cidadãos e regiões.

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Chaves estrangeiras `buildings.city_id`, `citizens.home_building_id` etc. com regra de demolição explícita (sem relação órfã).
- Índices `(city_id)`, `(city_id, gx, gz)` e, para comandos, `(city_id, command_id)` único.
- Nenhum arquivo binário (GLB/texturas) no banco.
- Seleção do adaptador por configuração de servidor, com o Firestore como padrão até a autorização do cutover.

## 7. Contratos
- `CityRepository`: `load(cityId, forUpdate)`, `save(diff, expectedVersion)`, `create(city)`, `recordCommand(commandId)`.
- `GameAction` estendido com `commandId?: string` (opcional no início, para compatibilidade com o cliente atual).
- Coordenadas: `gx = x`, `gz = z`; `chunk = floor(g/32)`; saves antigos = chunk (0,0).

## 8. Tarefas
1. Inventariar todos os acessos ao Firestore (`server.ts`, `app/api/*`, testes de emulador).
2. Escrever o esquema SQL e as migrações versionadas (só depois da autorização de dependências e ambiente).
3. Extrair a interface de repositório e o adaptador Firestore sem mudar comportamento (todos os testes verdes).
4. Implementar o adaptador PostgreSQL e rodar a mesma suíte contra ele.
5. Criar o script de migração idempotente e validá-lo com fixtures e emulador.
6. Escrever as políticas RLS deny-by-default e os testes de acesso negado.
7. Documentar no `docs/MODELO_DE_DADOS.md` (esquema real), no `docs/API_E_SEGURANCA.md` e o roteiro de cutover (não executado).

## 9. Riscos
- Perda ou corrupção de dados na migração
- Divergência numérica do caixa (float × centavos inteiros)
- Concorrência diferente do Firestore
- Custo e limites do plano Supabase
- Troca de autenticação quebra contas anônimas

## 10. Estratégias de mitigação
- **Perda ou corrupção de dados na migração** → script idempotente, dry-run com relatório de diferenças e nada destrutivo no Firestore
- **Divergência numérica do caixa (float × centavos inteiros)** → testes de paridade ECO/ECO-I/ECO-S nos dois adaptadores
- **Concorrência diferente do Firestore** → repetir CON-I-* contra PostgreSQL; escolher a estratégia de lock por teste
- **Custo e limites do plano Supabase** → estimativa na 00.5; decisão do proprietário
- **Troca de autenticação quebra contas anônimas** → opção (a) manter o Firebase Auth como padrão conservador

## 11. Testes
- Paridade: a suíte de integração inteira com os dois adaptadores (mesmo resultado).
- PER-*: migração Firestore → PostgreSQL idempotente (rodar duas vezes = mesmo estado).
- CON-*: duas abas e ações concorrentes sem perda de atualização.
- Segurança: RLS nega leitura e escrita com chave anônima ou de cliente; o backend só acessa a cidade do dono.
- Comando repetido com o mesmo `command_id` não duplica débito nem construção.
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Suíte cumulativa verde com o adaptador PostgreSQL e com o Firestore.
- Migração de fixtures sem diferença em IDs, coordenadas, saldo, política e cidadãos.
- RLS deny-by-default comprovado por teste.
- Nenhuma alteração de regra de jogo (a tabela ECO-S-06 é idêntica).

## 13. Validação manual
1. Criar uma cidade com o adaptador PostgreSQL em ambiente de desenvolvimento. Esperado: HUD com $5.000 e Gabinete com −$4,04/dia.
2. Construir, demolir e alterar a política; recarregar. Esperado: estado preservado.
3. Abrir duas abas e agir nas duas. Esperado: sem perda nem duplicação.
4. Migrar um save de teste do emulador. Esperado: cidade idêntica.

## 14. Entregáveis
- Esquema SQL e migrações versionadas, script de migração, relatório de paridade e roteiro de cutover (não executado).
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/ARQUITETURA_ALVO.md`, `docs/PLANO_ESCALABILIDADE.md`, `docs/MODELO_DE_DADOS.md`
