# Sprint 03 — Entrada e saída dos moradores

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 02 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Veículo de mudança só entra para residência válida; ao desocupar, sai da casa até a borda.

## Implementação solicitada
Em `traffic.ts`, `findVacantConnectedHouses` considera via e vaga, mas não água/energia; `server.ts` OCCUPY já exige redes ativas. Extraia regra compartilhada para residência aberta, vaga, rota real de borda, água e energia suficientes na componente conectada (não só saldo global). Use em seleção de destino, reserva e revalidação da chegada; se rede/rota some, cancelar ou recalcular sem população fantasma. Preserve entrada de família e deslocamentos WORK/HOME existentes; proíba spawn de imigração sem destino, não proíba tráfego legítimo de residentes. Em VACATE, registre evento/viagem de saída com ID estável, origem e rota até saída válida; preferir caminho inverso original quando possível, senão rota atual. Animar veículo da residência à borda e remover após chegada; se desconectada, pendência/reconciliação sem teleporte visual ou bloqueio eterno. Evitar reocupação durante saída e duplicidade por abas/reload. Defina momento de baixa dos moradores no servidor e mantenha consistência com população, emprego e utilidades; preservar IDs e não depender de callback visual para permanência indevida. Corrija reservas por cidadão/viagem e rotas unitárias se necessário. Demolição residencial não deve deixar residentes órfãos (**já garantido desde a Sprint 02.1, KD-22**: preservar CID-I-30..40 e a regra permanente "Integridade referencial em operações sobre entidades" do `PROMPT_MESTRE.md`).

## Critérios de aceite e validação
Estrada+comércio sem casa: nenhum carro de imigração. Casa sem uma ou ambas redes, rede desconectada, sem capacidade, casa fechada, sem via: nenhum spawn/ocupação. Com tudo válido: uma mudança por vaga/família. Cortar rede durante percurso; VACATE com rota e sem rota, F5, duas abas, retorno de trabalho e estrada interditada. Conferir saldo/população/empregos no servidor.

## Defeitos conhecidos atribuídos a esta sprint (consolidação da baseline 0.6.0.2)

Os defeitos abaixo estão reproduzidos em `tests/regression/pending/` com um par
evidência + `it.fails`. Ao corrigi-los, o `it.fails` passa a falhar ("Expect test to
fail"). Mova a regra desejada para `tests/unit` ou `tests/integration` como teste
normal, apague a evidência e atualize `docs/BASELINE_0.6.0.2.md` §9.4,
`docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e `docs/PROGRESSO.md`. Nunca use
`it.skip` nem apague sem promover. Detalhes de cada KD em `docs/BASELINE_0.6.0.2.md`.

| KD | Defeito | Teste atual |
|---|---|---|
| KD-03 | Spawn (`findVacantConnectedHouses`) ignora energia/água; o servidor recusa `OCCUPY` | `tests/regression/pending/pure-logic.test.ts` |
| KD-12 | `MOVE` ignora a regra de terreno no servidor: leva construções para água/rocha por POST direto. O bloqueio só existe no cliente (`canPlace`). Análise completa em `docs/sprints/SPRINT_00.1.md` §7.3 | `tests/regression/pending/server.test.ts` |
| KD-19 | Mensagem de "construção não encontrada" do `MOVE` com texto corrompido (U+FFFD) | `tests/regression/pending/server.test.ts` |
| ~~KD-22~~ | **Antecipado e corrigido na Sprint 02.1 (prompt 21)**: o DEMOLISH de residência remove os moradores pela regra do VACATE (`lib/game/residents.ts`), na mesma escrita atômica; testes CID-I-30..40; reconciliação do save oficial por `scripts/reconcile-orphans.mjs` (`docs/RECONCILIACAO_KD22.md`). A Sprint 03 mantém a mecânica de saída animada (VACATE com veículo até a borda), que deve **reutilizar** `removeResidentsOf` também no DEMOLISH. Histórico do registro: `DEMOLISH` de residência ocupada remove a casa e deixa os moradores com `homeBuildingId` inexistente (continuam empregados, ocupando vagas). Registrado na 02.1 a partir do cenário do proprietário; corresponde à regra já prevista acima ("Demolição residencial não deve deixar residentes órfãos"). Saves existentes com órfãos exigem reconciliação/migração **aprovada pelo proprietário** — nunca remoção silenciosa.<br>**Evidência do proprietário (prompt 15):** 32 órfãos, em `b_bfdryauc` (4), `b_vkb4jw21` (24, era `LOW_INCOME_APARTMENT`) e `b_04jfnxw4` (4); 40 cidadãos para população 8.<br>**Efeitos verificados:**<ul><li>os órfãos ficam com as vagas de emprego e os moradores reais ficam desempregados;</li><li>não geram carros e travam em `TO_WORK`;</li><li>zeram os impostos de renda e de consumo correspondentes;</li><li>o Gabinete e o Inspetor os contam como trabalhadores;</li><li>a opinião usa `citizens.length`.</li></ul>A correção precisa cobrir a regra e a reconciliação dos saves existentes (detalhes em `SPRINT_02.1.md` → Prompt 15) | `tests/regression/pending/server.test.ts` (evidências + `it.fails`) |

**Escopo obrigatório do KD-12** (definido pelo proprietário):

- A regra de posicionamento vale para **todas as construções** (residenciais,
  comerciais, serviços, vias, redes, pontes) e para as ações que as posicionam:
  BUILD e MOVE.
- A validação cobre três aspectos:
  - **terreno**: água/rocha e `terrainOverrides`;
  - **ocupação**: tile livre e construção encontrada pelo id, não pelo primeiro item
    em x,z;
  - **conectividade**: acesso viário e utilidades. Uma casa ocupada movida para fora
    da rede não pode continuar com moradores sem reconciliação.
- Implemente uma regra **única no servidor**, compartilhada pelas ações. O cliente pode
  manter a validação dele só para pré-visualização.
- Não antecipe o relevo da versão 0.8 (Sprints 17–20): nada de altura, declive ou
  contrato de elevação nos tiles.
- O KD-19 fica no mesmo ramo `MOVE`, então corrija-o junto.
- A regra de conectividade e utilidades deve ser a mesma usada pelo KD-03 (residência
  válida), sem duplicação.

## Complemento de planejamento (2026-12-14) — consequências tributárias (📋)

- **Tributação extrema:** desde a retificação da Sprint 01, as alíquotas vão de 0% a 100% e hoje só a felicidade reage (risco R-02 em `docs/ROADMAP.md`). Esta sprint é o primeiro ponto natural de freio. ⏳ Proposta para decisão do proprietário: a **emigração** passa a considerar a renda disponível após os impostos (salário efetivo − imposto de renda/regional − seletivos sobre o consumo), com a referência `TAX_DISCONTENT_REFERENCE` (30%) de `lib/game/balance.ts` como início do efeito progressivo. Coeficientes provisórios e cenário de 100% testado (`TAX-C-01`, `docs/TESTES.md` §12).
- **Persistência:** o aumento de população pressiona o documento único (AR-02). A ordem aprovada (Opção A, D-01) executa as Sprints 00.3–00.5 antes desta (`docs/PLANO_ESCALABILIDADE.md` §7).
- **Ocupação no servidor:** OCCUPY/ARRIVE hoje são disparados pelo cliente (AR-01). Com o motor da 00.4, a ocupação passa a ser decidida no servidor.
- **Restrições:** não alterar os limites de imposto (0–100%) nem `calculateCitizenOpinion`/`taxPenalty` sem decisão explícita.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
