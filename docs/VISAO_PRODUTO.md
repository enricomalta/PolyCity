# Visão de produto — PolyCity

> Documento de planejamento, registrado em 2026-12-14 por decisão do proprietário ("Expansão do roadmap: simulador de sociedade, vida, crime e política").
> **Nada aqui está implementado**, exceto o que estiver marcado com ✅. Legenda usada em todos os documentos de planejamento: ✅ implementado · 🟡 parcial · 📋 proposto (não implementado) · ⏳ decisão pendente do proprietário.
> Estado real do código: `docs/ARQUITETURA.md`, `docs/SIMULACAO.md`, `docs/MODELO_DE_DADOS.md`. Planejamento técnico: `docs/ARQUITETURA_ALVO.md`. Sequência: `docs/ROADMAP.md`.

## 1. De construtor de cidades a simulador de sociedade

Hoje (0.6.0.2 + Sprint 01) o PolyCity é um construtor e administrador de cidades com servidor autoritativo: construção, redes de energia e água, vias, cidadãos com casa, emprego e opinião, e um orçamento municipal discriminado (Sprint 01).

A meta de longo prazo (1.0.0) é um **simulador integrado de sociedade**. Num único universo persistente, o jogador constrói a cidade, governa a sociedade, controla cidadãos e vive as consequências econômicas, sociais, jurídicas e políticas das próprias decisões.

| Referência conceitual | O que inspira | Onde entra no roadmap |
|---|---|---|
| SimCity | administração municipal e economia | 0.7.0 (Sprints 01–16) |
| Cities: Skylines II | infraestrutura, urbanização, trânsito e serviços públicos | 0.7.0 e 0.8.0 (17–20, 17.1–17.3, 19.1) |
| The Sims | vida individual, famílias, necessidades, casas e patrimônio | 0.9.0 (21–27) |
| The Crimes | criminalidade, escolhas individuais e consequências | 0.10.0 (28–33) |

**Identidade própria:** governança, democracia, eleições, corrupção, autoritarismo, regimes políticos, crises institucionais, revoltas, sistema jurídico e economia pública e privada integradas (0.10.0, 0.11.0 e 1.0.0).

**Regra de propriedade intelectual:** as referências são apenas inspiração conceitual. É proibido copiar código, assets, interfaces, textos ou qualquer conteúdo proprietário desses jogos.

## 2. Princípio fundamental: um único universo persistente

1. **Uma cidade, um conjunto de cidadãos.** O cidadão da simulação urbana é o **mesmo registro** usado na simulação individual: mesmo `id`, casa, emprego, patrimônio, histórico e relações. Não existem universos paralelos nem cópias de personagens por modo de jogo.
2. **Causalidade nos dois sentidos.**
   - **Decisão administrativa → cidadãos.** Exemplo: o imposto sobe, a renda disponível cai, o cidadão deixa de comprar móveis ou comida, sua qualidade de vida e sua opinião pioram, e o comércio local vende menos.
   - **Ação individual → sociedade.** Uma escolha de um cidadão pode ter consequências familiares, econômicas, sociais, jurídicas e políticas.
3. **A câmera não decide resultados.** Câmera, nível de detalhe visual, chunk carregado e modo de jogo não podem alterar resultados autoritativos: dinheiro, população, crimes, votos.
   - A simulação lógica é separada da renderização (Simulation LOD × Rendering LOD; `docs/ARQUITETURA_ALVO.md` §4).
   - ⚠️ **Achado no código atual:** a ocupação de casas (`OCCUPY`) e as transições de trabalho (`ARRIVE_WORK`/`ARRIVE_HOME`) são disparadas pelo **cliente** quando o carro animado chega (`hooks/useGame.tsx`, `TrafficSystem.tsx`). A população cresce só com a aba aberta. Isso contraria o princípio e está registrado como **AR-01** (`docs/ARQUITETURA_ALVO.md` §9), com correção planejada nas Sprints 00.4 e 03.
4. **Backend autoritativo.** O cliente anima, apresenta e solicita. O servidor calcula dinheiro, moradores, crimes, sentenças, votos e regimes.
5. **Permissão no jogo ≠ permissão técnica.** Ser prefeito ou ditador dentro do jogo não dá nenhum acesso administrativo ao banco de dados nem aos dados de outros jogadores (`docs/API_E_SEGURANCA.md` §10).

## 3. Modos de jogo (📋)

| Modo | Situação | Resumo | Sprint de fundação |
|---|---|---|---|
| **Prefeito** | ✅ parcial (construção, demolição, zoneamento, infraestrutura, orçamento, tributação, políticas, serviços) | Administração municipal. Será ampliada com legislação, instituições, eleições, segurança pública, gestão de crises e governança | 0.7.0 existente; 15, 34–39 |
| **Cidadão** | 📋 | Assumir um cidadão existente: rotina, casa, trabalho, transporte, compras, móveis, patrimônio, alimentação, sono, higiene, estudo, família, relações, política e atividades legítimas ou ilícitas **dentro das regras do jogo** | 21 (fundação), 22–26 |
| **Inspeção** | 📋 (o `TileInspector` atual é um embrião) | Inspecionar cidadãos, casas, estabelecimentos e instituições sem assumir o controle. O que aparece depende das permissões do jogador e do regime | 21; ampliado em 34 e 36 |
| **Sandbox** | 📋 ⏳ | Liberdade ampliada para testar mecânicas e cenários. Regras **separadas** da progressão normal, sem afetar rankings, eleições ou interação entre jogadores | proposta em 27 (avaliação) |

Regras comuns:
- Ao alternar de modo, o cidadão conserva identidade, residência, emprego, patrimônio, histórico e relações. Os outros cidadãos continuam simulados.
- Ao sair do controle individual, o personagem volta à rotina autônoma.
- Decisões positivas, negativas, democráticas ou autoritárias são permitidas conforme o regime vigente (`docs/GOVERNANCA_E_REGIMES.md`). No modo normal, nenhuma ação extrema é gratuita: toda intervenção tem consequências próprias.
- O modo cidadão deve avaliar controles diretos e comandos de interação no estilo dos simuladores de vida (⏳ decisão de UX na Sprint 21).

## 4. Pilares de design

1. **Liberdade com consequência.**
   - O jogador pode tomar decisões extremas: alíquotas até 100% (decisão do proprietário, Sprint 01, PR #7), corrupção, autoritarismo.
   - O freio vem da simulação (descontentamento, evasão, emigração, investigação, revolta), **nunca** de um limite artificial.
2. **Economia real.** A receita nasce de atividade econômica efetiva (Sprint 01). O dinheiro não é criado nem destruído sem uma operação explícita (`docs/ECONOMIA_PRIVADA.md` §3).
3. **Sistemas com causas múltiplas.**
   - Nenhum fator único determina um resultado. Exemplo: pobreza não gera crime automaticamente (`docs/CRIME_E_JUSTICA.md` §2).
   - Felicidade, aprovação, confiança, legitimidade, estabilidade e segurança são indicadores separados (`docs/GAME_DESIGN_DOCUMENT.md` §3).
4. **Ficção abstrata e responsável.**
   - Crime, corrupção, golpes e repressão aparecem como **eventos, indicadores e comandos abstratos** do universo fictício.
   - O jogo nunca reproduz procedimentos criminosos, operacionais ou táticos do mundo real.
5. **Sustentabilidade técnica.**
   - Persistência seletiva: nada de gravar cada passo, animação ou segundo de fome.
   - Simulação determinística e reconciliável.
   - Escalabilidade e custo de infraestrutura medidos (`docs/PLANO_ESCALABILIDADE.md`).

## 5. Versões

| Versão | Tema | Sprints | Situação |
|---|---|---|---|
| 0.6.0.2 | Baseline | — | ✅ versão atual (package.json 0.1.0; versão exibida 0.6.0.2) |
| 0.7.0 | Simulação municipal e governança | 01–16 (+ técnicas 00.3–00.5) | 🟡 Sprint 01 entregue, aguardando validação |
| 0.8.0 | Relevo, território, streaming, LOD e assets | 17, 17.1, 17.2, 17.3, 18, 19, 19.1, 20 | 📋 |
| 0.9.0 | Simulação de vida | 21–27 | 📋 |
| 0.10.0 | Crime e justiça | 28–33 | 📋 |
| 0.11.0 | Poder e sociedade | 34–39 | 📋 |
| 1.0.0 | Simulador de sociedade | 40–42 | 📋 |

A versão só muda nos gates de release (16, 20, 27, 33, 39 e 42).

## 6. Mapa dos documentos de planejamento

| Documento | Conteúdo |
|---|---|
| `docs/GAME_DESIGN_DOCUMENT.md` | Sistemas, indicadores, cadeias causais, tributação e consequências, sandbox |
| `docs/SIMULACAO_INDIVIDUAL.md` | Cidadão, ciclo de vida, necessidades, interiores e mobília |
| `docs/ECONOMIA_PRIVADA.md` | Contas, razão contábil, patrimônio, economia familiar e empresarial |
| `docs/CRIME_E_JUSTICA.md` | Criminalidade, corrupção, polícia, investigação, justiça, prisões e intervenção estatal |
| `docs/GOVERNANCA_E_REGIMES.md` | Política, partidos, regimes, instituições militares, protestos, revoltas e opinião pública |
| `docs/ARQUITETURA_ALVO.md` | Monólito modular, domínios, simulação, persistência, segurança e Supabase |
| `docs/PLANO_ESCALABILIDADE.md` | Sprints 00.3–00.5, orçamentos de desempenho, benchmarks e custos |
| `docs/EXPANSAO_TERRITORIAL.md` · `docs/CHUNK_STREAMING.md` · `docs/RENDERIZACAO_E_LOD.md` · `docs/PIPELINE_ASSETS.md` | Território, coordenadas, streaming, LOD e assets 3D (0.8.0) |
