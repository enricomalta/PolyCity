# Simulação individual — cidadãos, necessidades, interiores e mobília

> 📋 Planejamento (2026-12-14). Nada deste documento existe no código, exceto o que estiver marcado com ✅.
> Sprints: 21 (modo cidadão), 22 (interiores), 23 (mobília), 24 (necessidades e rotinas), 26 (famílias e relações). Dependem de 03, 13, 00.3 e 00.4.

## 1. Cidadão: evoluir o modelo existente, sem modelo paralelo

✅ `Citizen` atual (`types/city.ts`) tem estes campos:
- `id`, `name`, `age`, `lifeStage`, `education`;
- `homeBuildingId`, `workplaceBuildingId`, `employed`, `workState`;
- `citizenClass`, `salary` (referência da classe, $/dia de jogo), `monthlyExpenses` (custo de vida **diário**; nome mantido por compatibilidade) e `opinion`.

Os cidadãos são criados em grupos de 4 por residência (`OCCUPY`) e removidos de imediato em `VACATE`.

**Regra:** os campos planejados abaixo **estendem** `Citizen`, ou ficam em tabelas ligadas por `citizen_id` depois da Sprint 00.3. Não existe um segundo tipo de cidadão. O `id` é permanente e é o mesmo em todos os modos.

| Atributo planejado | Situação | Sprint | Observação |
|---|---|---|---|
| Identificador permanente | ✅ `id` | — | Preservar em todas as migrações |
| Nome, idade, escolaridade, classe | ✅ | 13 (nomes, gênero, pronomes) | Migração preserva nomes personalizados |
| Personalidade / traços | 📋 | 13 (base), 24 | Traços estáveis gerados por seed (ex.: prudência, sociabilidade, ambição, tolerância a risco). Influenciam escolhas, nunca determinam |
| Profissão e histórico profissional | 🟡 `workplaceBuildingId` | 11, 25 | Contratos de emprego (`employment_contracts`) |
| Residência | ✅ `homeBuildingId` | 03, 26 | Mudança de residência é evento |
| Família / domicílio | 📋 (`createHousehold` cria o grupo, sem entidade) | 26 | Entidade `household` explícita |
| Renda, patrimônio, dívidas, inventário | 📋 | 25, 23 | `docs/ECONOMIA_PRIVADA.md` |
| Histórico de vida | 📋 | 26 | Só eventos relevantes (`citizen_life_events`) |
| Relações sociais | 📋 | 26 | Grafo esparso e limitado por cidadão |
| Opinião política | 🟡 `opinion` (KD-04) | 13, 35 | Separar aprovação de felicidade |
| Antecedentes criminais | 📋 | 28, 31 | Somente após condenação ou registro formal |
| Saúde | 📋 | 09 (doenças), 24 | |
| Necessidades | 📋 | 24 | §3 |

**Ciclo de vida (📋, Sprint 26, exceto onde indicado):** nascimento, envelhecimento, falecimento, formação de famílias, casamento e separação, mudança de residência, imigração e emigração (03), contratação e demissão (11, 25), aposentadoria e mobilidade social.
- Todos são **eventos** com timestamp, causa e efeitos. Nunca são recalculados a cada leitura.
- Restrição de conteúdo: relacionamentos são representados de forma abstrata e adequada à classificação indicativa do jogo (⏳ classificação a definir pelo proprietário).

## 2. Modo cidadão: estado compartilhado (Sprint 21)

- **Controle = vínculo `controlled_by`**, uma sessão de jogador ligada a um `citizen_id`, com no máximo um controlador por cidadão. O cidadão não é copiado.
- Ao assumir o controle, a rotina autônoma é suspensa para esse cidadão e os comandos do jogador passam a ser **intenções** validadas pelo servidor (ir a, usar objeto, comprar, conversar).
- Ao liberar o controle, o cidadão volta à rotina autônoma a partir do estado atual.
- Os demais cidadãos seguem no LOD de simulação vigente (`docs/ARQUITETURA_ALVO.md` §4).
- Os resultados (salário, compra, crime) são calculados no backend, com as mesmas regras do cidadão autônomo.

## 3. Necessidades individuais (Sprint 24)

Atributos (0–100, 📋):
- fome, sede, energia, sono, higiene, saúde, conforto;
- diversão, socialização, segurança, felicidade, estresse;
- satisfação profissional, satisfação econômica, aprovação do governo (esta última vem da Sprint 13 e não é duplicada).

Interagem com:
- residência, móveis, alimentação, renda e condições de trabalho;
- serviços públicos, segurança, tributação, família, criminalidade e políticas públicas.

| Exemplo | Mecânica proposta |
|---|---|
| Sem cama | O teto de recuperação do sono cai (ex.: dormir no sofá recupera menos e o conforto cai) |
| Sono ruim | Multiplicador de produtividade < 1 |
| Falta de comida | Saúde e satisfação caem; a prioridade de compra de comida sobe |
| Desemprego | Renda disponível = benefícios + poupança; a satisfação econômica cai |
| Imposto excessivo | Renda disponível menor; adia compras de bens duráveis |
| Bons serviços públicos | Bônus em saúde e segurança e menos estresse |

**Persistência (obrigatório):**
- Nunca gravar a cada segundo. Cada necessidade é guardada como `{ valor, taxa, desde }`, e o valor num instante é `valor + taxa × (agora − desde)`, limitado à faixa.
- O servidor só grava quando há um **evento** que muda taxa ou valor (comer, dormir, perder a cama, mudar de emprego) ou num **checkpoint** periódico do motor (Sprint 00.4).
- A reconciliação é determinística: a mesma sequência de eventos sempre leva ao mesmo estado.
- Cidadãos em LOD agregado têm necessidades estimadas por coorte, e não por indivíduo (`docs/ARQUITETURA_ALVO.md` §4).

## 4. Interiores das residências (Sprint 22)

- Abrir a residência: visão com teto removível ou câmera interna, com cômodos, portas, janelas, paredes, pisos, iluminação, móveis, eletrodomésticos, circulação interna e interação entre cidadãos e objetos.
- **Cena interna independente, carregada sob demanda.** No máximo N interiores carregados ao mesmo tempo (N medido; proposta inicial 1 ativo + 1 em cache). Nunca renderizar todos os interiores da cidade.
- Ao sair, a cena é descarregada e geometrias e materiais sem referência são liberados (`docs/CHUNK_STREAMING.md` §5, a mesma política de descarte).
- **Associação exterior ↔ interior:** `building_interiors.building_id` (1:1). Demolir a construção remove o interior, devolve ou trata os objetos (§5) e não deixa relações inválidas.
- **Layout inicial procedural**, gerado de forma determinística a partir de:
  - tipo de construção, dimensões (`size` do catálogo) e classe social;
  - patrimônio familiar e quantidade de moradores;
  - `seed = hash(city.seed, building.id)`.
- **Persistir só** a versão do gerador e as modificações (diferenças: paredes ou cômodos alterados, móveis adicionados, movidos ou removidos). O layout base sempre pode ser reconstruído.
- Assets internos passam pelo Asset Registry (Sprint 19.1, `docs/PIPELINE_ASSETS.md`).

## 5. Sistema de mobília (Sprint 23)

**Catálogo** (`furniture_catalog`, dados estáticos versionados): cama, sofá, mesa, cadeira, armário, geladeira, fogão, chuveiro, vaso sanitário, TV, computador, iluminação e decoração.

| Campo da instância (`furniture_instances`) | Observação |
|---|---|
| `id`, `catalog_id`, `owner` (cidadão, domicílio, empresa ou instituição) | Propriedade explícita (`property_ownership`) |
| `interior_id`, `room`, posição, rotação | Só quando está posicionado; caso contrário, fica no inventário |
| `condition`, `durability` | Desgaste por uso, calculado por evento e não por frame |
| Consumo de energia e água | Entra na conta da casa (25) e na demanda das redes (05) |
| Benefícios e interações | Ex.: cama → sono; geladeira → conserva comida; chuveiro → higiene |

- **Ações:** comprar, posicionar, mover, girar, vender, remover, reparar, substituir e usar.
- **Validação no servidor:** colisão, espaço disponível, acesso (porta e circulação), propriedade e saldo.
- **Compra é transferência** (comprador → vendedor ou loja), registrada no razão (`docs/ECONOMIA_PRIVADA.md` §3). Não cria nem destrói dinheiro. O comando é idempotente (`game_commands`), para que um duplo clique não compre duas vezes.
- Os móveis **não são decorativos**: afetam necessidades (§3) e qualidade de vida.
- Remover um objeto atualiza na hora as taxas das necessidades relacionadas (invariante de teste em `docs/TESTES.md` §12).
