# Sprint 07 — Verbas, conservação e serviços operacionais

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 06 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Construir base comum de capacidade, cobertura regional, condições e financiamento real.

## Implementação solicitada
Reutilize `PublicService`, `FundingLevel` 0/1/2/3 e índices existentes 0/30/50/100 como níveis de verba, não como atendimento garantido. Distinguir capacidade nominal, demanda, cobertura via rede viária (distância/custo configurável), trabalhadores, utilidades, qualidade, conservação 0–100 e estado operacional. Sem prédio não há cobertura fictícia; ausência de verba deteriora e reduz serviço progressivamente até parar; baixa mantém atendimento limitado e pode degradar; média opera regularmente dentro da capacidade; máxima recupera gradualmente, sem recuperação instantânea. Custos refletidos no orçamento e capacidade não extrapolada. Criar motor de atualização único no backend, com histórico de eventos e timestamps próprios; não derivar desgaste de lastTickAt de modo que ações o eliminem. Estradas/pontes: desgaste por passagem de veículos simulados e tempo quando aplicável; sem verba não regenera; estados regular/irregular/interditada, rerota e recuperação gradual. Não aceitar contadores arbitrários do cliente. Diferenciar fechamento manual e interdição, não permitir OPEN burlar desgaste. Mapas de cobertura por serviço/bairro. Preservar importação externa de água/energia e travas atuais até avaliar contrato, não inferir importação apenas por falta de excedente. Emitir eventos de redução/restauração de verba para Sprint 13. Não fabricar eventos repetidos em GET.

## Critérios de aceite e validação
Zero, baixa, média, máxima sob tempo controlado; redução afeta serviço real, recuperação gradual; sem instalação ou conexão/capacidade não há cobertura. Dois bairros, um servido; duas estradas com tráfego diferente; interdição e reabertura por recuperação; fechamento manual independente. Comparar offline/online, ticks repetidos e despesas proporcionais.

## Defeitos conhecidos atribuídos a esta sprint (consolidação da baseline 0.6.0.2)

> **Atualização (2026-12-14, D-13):** o **KD-06 foi antecipado para a Sprint 00.4** e integra o motor de simulação e a reconciliação temporal (`docs/sprints/SPRINT_00.4.md` §2, garantias G-1..G-9). **Esta sprint não tem mais KD atribuído.** O registro original fica abaixo como histórico.

| KD | Defeito | Teste atual | Sprint vigente |
|---|---|---|---|
| KD-06 | Desgaste das vias depende do padrão de acesso: só degrada no GET, com âncora em `lastTickAt` (dia 20: 40 com só GET × 20 com uma ação no dia 10) | `tests/regression/pending/server.test.ts` | **00.4** (antecipado, D-13) |

Histórico: a fórmula atual foi preservada nas Sprints 00/00.1 (decisão C-11), e o plano original era tornar o desgaste independente do padrão de acesso nesta sprint.

**Responsabilidade remanescente desta sprint em relação ao desgaste:**
- usar o checkpoint autoritativo de desgaste criado na 00.4, sem recriar uma âncora própria;
- implementar o **reparo de vias** e a deterioração ligada à verba, sobre o motor da 00.4, preservando o limite de 24 horas por ausência (D-10);
- manter verde a regressão do KD-06 promovida na 00.4.

## Complemento de planejamento (2026-12-14)

### Regras de pontes e transporte (decisão do proprietário, 2026-12-14)
Pontes são parte integral da infraestrutura viária e da circulação urbana. Elas permitem a passagem de automóveis, ônibus, caminhões e veículos de serviço público, integram a malha viária, participam do cálculo de rotas e, no futuro, ligam territórios e chunks. Regras gerais:
- não é permitido instalar pontos de ônibus, terminais ou estações sobre pontes;
- linhas de ônibus atravessam pontes normalmente;
- paradas podem ficar em terreno terrestre adjacente, desde que respeitem as regras de acesso, elevação e conectividade;
- a existência de uma ponte não gera cobertura de transporte público;
- a manutenção das pontes pertence à infraestrutura viária e não é cobrada de novo quando o transporte público usa a ponte.

Estado atual (✅, HEAD `f63c7eb`): `SERVICE_INFRASTRUCTURE.roads = ["ROAD", "BRIDGE"]` e `transit = ["BUS_STOP", "BUS_TERMINAL", "BUS_BRIDGE"]` (`lib/game/balance.ts`). A ponte viária (`BRIDGE`) **não** ativa o serviço de transporte, e sua manutenção é contada uma única vez (0,2%/dia). `BUS_BRIDGE` ("Ponte de Ônibus") é outra construção, terrestre, de categoria SERVICES. Sua semântica será auditada na Sprint 12.

**Relação com a D-10 e a D-13 (2026-12-14):** a Sprint 00.4 aplica o limite de 24 horas ao desgaste offline e corrige o KD-06 (antecipado). Esta sprint só confirma a regressão e implementa o reparo sobre o checkpoint da 00.4.

**Responsabilidade desta sprint:**
- a conservação, o desgaste e a interdição de pontes pertencem ao serviço **roads**, e o motor de serviços conta cada ponte uma única vez;
- a passagem de ônibus soma desgaste pela mesma regra de passagem de veículos, sem custo de manutenção adicional para o transporte;
- a cobertura do serviço **transit** só pode vir de equipamentos de transporte (pontos e terminais), nunca da ponte;
- um teste deve provar que adicionar uma ponte não altera a cobertura nem o custo de transit.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
