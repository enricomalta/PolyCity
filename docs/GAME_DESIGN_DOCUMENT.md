# Game Design Document — PolyCity (sistemas e consequências)

> 📋 Planejamento (2026-12-14). O que já existe no código está marcado com ✅ e é descrito em `docs/SIMULACAO.md`. A visão e os modos de jogo estão em `docs/VISAO_PRODUTO.md`.
> Este documento é o **mapa de sistemas**. Os detalhes de cada domínio ficam nos documentos temáticos citados, para não haver duplicação.

## 1. Sistemas e onde estão detalhados

| Sistema | Estado | Documento | Sprints |
|---|---|---|---|
| Orçamento municipal e tributação | ✅ Sprint 01 (+ retificação, PR #7) | `docs/SIMULACAO.md` §2 | 01, 11, 14 |
| Serviços públicos operacionais | 🟡 só níveis de verba e índices | sprints 07–10 | 07–10 |
| Cidadãos, identidade e opinião | 🟡 `Citizen` com casa, emprego, classe e opinião parcial (KD-04) | `docs/SIMULACAO_INDIVIDUAL.md` | 03, 13, 21, 24, 26 |
| Interiores e mobília | 📋 | `docs/SIMULACAO_INDIVIDUAL.md` §4–5 | 22, 23 |
| Economia pessoal, familiar e empresarial | 📋 | `docs/ECONOMIA_PRIVADA.md` | 25 (base: 11, 14) |
| Crime, polícia, investigação e justiça | 🟡 só o índice de serviço `security` | `docs/CRIME_E_JUSTICA.md` | 10, 28–31 |
| Corrupção e intervenção estatal | 📋 | `docs/CRIME_E_JUSTICA.md` §6–7 | 32 |
| Política, partidos, regimes e forças armadas | 🟡 ideologia e modelo econômico como campos da política; eleições planejadas na 15 | `docs/GOVERNANCA_E_REGIMES.md` | 15, 34–37 |
| Protestos, greves e revoltas | 📋 | `docs/GOVERNANCA_E_REGIMES.md` §6 | 38 |
| Rede social e opinião pública | 📋 (`CitizenPost` tipado, sem uso) | `docs/GOVERNANCA_E_REGIMES.md` §7 | 13 (+ integrações 28–38) |
| Território, chunks, LOD e assets | 📋 | `docs/EXPANSAO_TERRITORIAL.md` e correlatos | 17–20, 17.1–17.3, 19.1 |

## 2. Cadeias causais de referência (📋, a parametrizar)

As setas indicam influência, não determinismo. Todo efeito passa por parâmetros configuráveis e por atributos individuais.

```
Tributação ─► renda disponível ─► consumo ─► receita do comércio ─► empregos ─► renda
     │                 │              └──► qualidade de vida (necessidades) ─► felicidade
     │                 └──► endividamento/inadimplência ─► crédito (14) / opinião (13)
     └──► percepção de justiça fiscal (serviços × imposto × corrupção percebida) ─► aprovação ─► votos (15)
Serviços públicos (07–10) ─► necessidades (saúde, segurança, mobilidade) ─► felicidade, aprovação
Corrupção (32) ─► serviços piores + patrimônio desviado ─► denúncias (13) ─► investigação (30) ─► julgamento (31)
Abuso de poder / intervenção (32) ─► vítima (necessidades, patrimônio) ─► repercussão social ─► legitimidade (36)
Legitimidade baixa + estabilidade baixa + gatilhos (crise, abuso) ─► protestos/greves ─► revolta (38) ─► transição de regime (36/37)
```

## 3. Indicadores separados (obrigatório)

Os indicadores abaixo **não** podem ser fundidos num único número. Cada um tem função própria e interações documentadas.

| Indicador | Escopo | Função | Principais entradas | Principais saídas |
|---|---|---|---|---|
| Felicidade individual | cidadão | bem-estar pessoal | necessidades (24), renda disponível (25), casa, família, segurança | produtividade, emigração, crime (um dos fatores) |
| Aprovação popular | cidadão → agregado | avaliação do governo atual | serviços, impostos, eventos de decisão, ideologia, corrupção percebida | votos (15), apoio a protestos |
| Confiança institucional | agregado e por instituição | crença no funcionamento das instituições (polícia, justiça, eleição) | corrupção, impunidade, abuso, eficiência | denúncias, cooperação com investigação, resiliência a crises |
| Legitimidade governamental | governo | aceitação do direito de governar | origem do mandato (eleição × golpe), respeito às regras, aprovação | estabilidade, risco de destituição/revolta |
| Estabilidade política | cidade | probabilidade de ruptura | legitimidade, crise econômica, protestos, relação com forças armadas | eventos de crise, transições (36–38) |
| Segurança | bairro e cidadão | percepção e incidência de crime | crimes (28), cobertura policial (29), iluminação, serviços | necessidade "segurança", felicidade, emigração |

✅ **Hoje** existem `happiness` (agregado, inclui `− taxRate × 0,8`) e `CitizenOpinion` (com `government`, `economy`, `services`, `taxes` e `housing`; KD-04). A Sprint 13 separa aprovação de felicidade. Os demais indicadores entram nas sprints indicadas.

## 4. Tributação e consequências socioeconômicas

**Decisão do proprietário, vigente e implementada (✅ PR #7):** alíquotas de **0% a 100%** da base de cada imposto (`TAX_RATE_LIMITS` em `lib/game/balance.ts`). Não há limite artificial de 30% e a arrecadação incide sobre bases efetivas. Os limites **não** devem ser alterados novamente sem nova decisão.

Consequências futuras (📋, não implementadas):
- Acima de 30% (`TAX_DISCONTENT_REFERENCE`, apenas documental), descontentamento **progressivo**.
- Em tributação extrema:
  - redução da renda disponível e do consumo;
  - endividamento;
  - evasão fiscal simulada;
  - desemprego e falência empresarial;
  - emigração;
  - greves, protestos, instabilidade, revoltas e crises políticas.
- A intensidade depende de:
  - qualidade dos serviços, renda, custo de vida e classe social;
  - ideologia e personalidade;
  - percepção de corrupção;
  - segurança e liberdade política.
- **100% é uma situação extrema**, capaz de provocar colapso econômico e revolta. Ela **não garante arrecadação ilimitada**: evasão, queda de consumo, desemprego e emigração encolhem a **base**, e a receita continua sendo alíquota × base real.
- Faixas, curvas e probabilidades são parâmetros a balancear com testes, com valores propostos e aprovados pelo proprietário.

Sprints que tratam o tema (proposta de distribuição, ⏳ confirmar):

| Sprint | Efeito |
|---|---|
| 03 | Emigração pode considerar a renda disponível depois dos impostos |
| 13 | Opinião individual sobre tributos e posts de reação |
| 25 | Orçamento familiar e endividamento |
| 11 | Falência empresarial |
| 38 | Greves, protestos e revoltas por tributação extrema |

Situação atual: o jogo não tem consequências populacionais, o que deixa a alíquota de 100% sem freio até lá. Esse risco está registrado em `docs/ROADMAP.md` (R-02). **Decisão D-04 (2026-12-14):** manter a faixa de 0% a 100% e introduzir as consequências de forma progressiva nas sprints da tabela acima, sem novos tetos.

## 5. Intervenção governamental em bens privados (resumo)

Fiscalização, multa, apreensão, desapropriação, confisco, interdição, remoção de objetos, abuso administrativo e retaliação política são comandos do modo prefeito. Eles:

- dependem do regime, da legislação e das permissões do personagem;
- geram consequências próprias: prejuízo patrimonial, insatisfação, registro de abuso, denúncias, investigação, instabilidade e repercussão social;
- num regime democrático, quando ilegítimos, podem ter consequências jurídicas e eleitorais.

Detalhes em `docs/CRIME_E_JUSTICA.md` §7. Exemplo canônico: um governante autoritário manda retirar a cama de um opositor. O cidadão perde sono, conforto e produtividade, sua opinião piora e fica um registro de abuso.

## 6. Sandbox (📋 ⏳)

- Mundo marcado como `sandbox` na criação, sem possibilidade de mudar depois. Regras próprias (ações sem consequência, recursos ilimitados opcionais).
- Excluído de rankings, eleições entre jogadores e qualquer interação multijogador.
- Os dados e as estatísticas do sandbox nunca se misturam com a progressão normal.
- ✅ Já existe `economicModel = "SANDBOX"` na política. **Não é o modo sandbox**: é só um modelo econômico. A Sprint 27 deve decidir se ele será reaproveitado ou renomeado, com migração.

## 7. Diretrizes de conteúdo

- Crimes, corrupção, golpes, repressão e revoltas são **mecânicas abstratas**: eventos com categoria, gravidade, probabilidade, indicadores e consequências. Nada de passo a passo, técnicas, receitas ou instruções aplicáveis no mundo real.
- Instituições inspiradas nas brasileiras são **adaptadas** a um universo fictício, sem nomes de pessoas reais nem referências a partidos reais.
- Uma acusação nunca equivale a condenação. O devido processo é simulado (`docs/CRIME_E_JUSTICA.md` §5).
- Nenhum grupo social é determinado a priori a cometer crimes ou apoiar regimes.

## 8. Parametrização

Todos os coeficientes novos ficam num local único por domínio (padrão `lib/game/balance.ts`), com unidade, justificativa e status (proposta ou aprovado). Valores não aprovados pelo proprietário são **propostas** e nunca viram requisito (`docs/PROMPT_MESTRE.md`).
