# Plano de escalabilidade — Sprints técnicas 00.3, 00.4 e 00.5

> 📋 Planejamento **aprovado pelo proprietário** (2026-12-14, `docs/ROADMAP.md` D-01..D-09). Nada implementado e nenhuma migration executada.
> Não havia no repositório nenhum documento anterior sobre Supabase, PostgreSQL ou as Sprints 00.3–00.5. O conteúdo foi registrado a partir das instruções do proprietário e aprovado por ele. O projeto Supabase de desenvolvimento **`polycity-dev`** já foi criado pelo proprietário (RLS automático; variáveis em `.env.example`, commit `a848d65`).
> Sprints: `docs/sprints/SPRINT_00.3.md`, `SPRINT_00.4.md`, `SPRINT_00.5.md`.

## 1. Por que agora

| Evidência | Fonte | Impacto |
|---|---|---|
| Cidade num único documento Firestore. L ≈ 760–790 KB, limite de 1 MiB | `docs/sprints/SPRINT_00.2.md` §4 | Cidades um pouco maiores que a L deixam de gravar (AR-02) |
| Cada ação devolve o estado inteiro | idem | O tráfego e o parse crescem com a cidade |
| Ocupação e trabalho disparados pelo cliente | `docs/ARQUITETURA_ALVO.md` AR-01 | Simulação depende da aba aberta, o que é incompatível com chunks descarregados, modo cidadão e simulação offline |
| ~7.100 a 15.000 draw calls, 0 instâncias (diagnóstico pré-00.2) | `docs/RENDERIZACAO_E_LOD.md` §1 | Limita cidades grandes e a expansão territorial |
| Roadmap até a 1.0.0 (cidadãos com necessidades, interiores, razão contábil, crimes, processos) | `docs/ROADMAP.md` | O volume de dados e de eventos cresce em ordens de grandeza |

## 2. Sprint 00.3 — Supabase e PostgreSQL (resumo)

- Modelo relacional mínimo com paridade do estado atual.
- Camada de repositório que isola `server.ts` do provedor.
- Migração idempotente Firestore → PostgreSQL em ambiente isolado.
- RLS deny-by-default, `schema_version`, centavos inteiros e `command_id`.
- **Contratos** de coordenadas globais e territórios (`docs/EXPANSAO_TERRITORIAL.md` §3), **sem** implementar a expansão.
- Sem cutover de produção sem autorização.
- **Regras de transição (D-14):**
  - ambiente local e isolado para desenvolvimento e testes;
  - nenhum teste destrutivo no banco hospedado;
  - Firebase preservado;
  - fonte autoritativa explícita em cada etapa (E0–E4), sem escrita dupla indiscriminada;
  - sem fallback silencioso após a migração definitiva;
  - credenciais fora de logs, documentação e commits (`docs/sprints/SPRINT_00.3.md` §4.1).

## 3. Sprint 00.4 — Motor de simulação e persistência inteligente (resumo)

- Motor determinístico `advance()` com agendamento de eventos, checkpoints e Simulation LOD (S0/S1/S2).
- Dirty tracking, lotes e reconciliação offline.
- O servidor passa a decidir ocupação e transições (AR-01) **sem alterar as regras econômicas da Sprint 01**.
- Independência entre simulação lógica e carregamento gráfico.
- Política de dívida offline **aprovada (D-03)**: reconciliação financeira limitada a 24 horas reais por período de ausência, sem piso negativo e sem perdão de dívida (`docs/sprints/SPRINT_01.md` §10).

## 4. Sprint 00.5 — Escalabilidade e observabilidade (resumo)

- **Observabilidade:** logs estruturados por comando, métricas (latência p50/p95 por rota, tamanho de payload, linhas lidas e gravadas por comando, conflitos e tentativas de transação) e custo estimado por jogador ativo.
- **Benchmarks de servidor e banco:** cidades S, M, L e XL sintéticas.
- **Cliente:**
  - reavaliação de P2 (instancing), P3 (sombras) e P7 (respostas parciais/delta) com benchmark;
  - definição do orçamento gráfico e do contrato do Asset Registry;
  - plano do F3 ampliado.
- **Regras de preservação:**
  - a implementação de P2, P3 e P7 depende de autorização expressa;
  - nada de reduzir qualidade, veículos, distância de renderização ou resolução.

## 5. Cenários de benchmark

**Escala urbana (00.5):** S, M e L (as fixtures de desempenho existentes, `tests/perf/`) e XL (≈ 2 × L, sintético).

**Territorial (17.1–17.3 e 20):** 1, 4, 9, 25 e 49 chunks, além de 100 em caráter exploratório. Medir separadamente:

| Medida | Como |
|---|---|
| Territórios adquiridos, carregados e renderizados | contadores do ChunkManager |
| População total e agentes ativos (S0/S1/S2) | motor |
| Geometrias e texturas | `renderer.info.memory` |
| FPS, frame time (p50/p95/p99) | F3, em **GPU real** (SwiftShader não representa GPU) |
| CPU e RAM | DevTools/Performance API |
| Memória gráfica | **estimativa** (soma de buffers), rotulada como estimativa |
| Latência de carregamento | Chunk Load Time |
| Operações no banco | linhas lidas e gravadas por comando e por minuto |
| Tráfego de rede | bytes por ação e por GET |

**Nenhuma promessa de suporte** a N chunks sem evidência medida.

## 6. Custos de infraestrutura

- A 00.5 estima o custo mensal por jogador ativo: banco, egress, armazenamento de assets e CDN.
- A estimativa considera a persistência seletiva, ou seja, gravações por comando e não por frame.
- Toda escolha de plano ou serviço pago é do proprietário (⏳).

## 7. Sequência de execução (✅ Opção A aprovada pelo proprietário em 2026-12-14, D-01)

| Opção | Ordem | Prós | Contras |
|---|---|---|---|
| **A (✅ aprovada, D-01)** | Homologar 01 → **02** → 00.3 → 00.4 → 00.5 → 03 … | A 02 (dia e noite, KD-01) é quase toda cliente e relógio, sem dados novos persistidos nem dependência de banco. Entrega valor visível e corrige o relógio **antes** de o motor (00.4) incorporá-lo | Uma sprint a mais em Firebase (porte trivial) |
| B (descartada) | Homologar 01 → 00.3 → 00.4 → 00.5 → 02 → 03 … | Migração antes de qualquer outra mudança | Adia correções visíveis. O motor incorporaria o relógio ainda com o KD-01 |

**Em qualquer opção**, 00.3, 00.4 e 00.5 devem ser concluídas **antes da Sprint 03**:
- a 03 (imigração e emigração) depende da decisão de ocupação no servidor (AR-01) e aumenta a população e os dados;
- a 07 (motor de serviços com histórico de eventos) depende do motor da 00.4;
- a 13 (feed persistente) depende de persistência escalável.

## 8. Orçamentos de desempenho e regra de evolução arquitetural (📋 proposto)

**Orçamentos.** Os valores-alvo serão definidos **pela 00.5 a partir de medições** e aprovados pelo proprietário. Nenhum número abaixo é meta vigente:

| Orçamento | Unidade | Origem da linha de base |
|---|---|---|
| Latência de comando (p95) | ms por `POST .../actions` | medida na 00.5 (hoje sem instrumentação de produção) |
| Custo do GET de carregamento | ms e linhas lidas | 00.5 |
| Gravações por cidade por minuto | operações | 00.4/00.5, persistência seletiva |
| Tamanho do estado carregado no cliente | KB | hoje ≈ 790 KB na cidade L (AR-02) |
| Draw calls e meshes por cena | contagem (F3) | diagnóstico pré-00.2: M ≈ 7.100 draw calls / 2.720 malhas; L ≈ 15.000 / 6.136 (`docs/DIAGNOSTICO_DESEMPENHO.md`); remedir na 00.5 |
| Frame time p95 | ms, em GPU real | a medir; SwiftShader não vale como referência |
| Orçamento por asset | triângulos, texturas e KB por LOD | 19.1, após o benchmark dos pilotos |

Regra: uma sprint que piore um orçamento aprovado precisa justificar a piora e obter aceite. **Nunca** se atinge um orçamento reduzindo qualidade gráfica, veículos, distância de renderização ou resolução (`docs/PROMPT_MESTRE.md`).

**Microsserviços.** O sistema continua um monólito modular (`docs/ARQUITETURA_ALVO.md` §2). Um domínio só é extraído para serviço próprio (por exemplo, um worker de simulação) com **evidência medida** de que o monólito não atende um orçamento aprovado, de que a extração resolve o gargalo e de que o custo operacional é aceito pelo proprietário. Workers agendados (cron/fila) para o motor da 00.4 não contam como microsserviço: são o mesmo código de domínio executado fora da requisição.

