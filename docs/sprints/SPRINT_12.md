# Sprint 12 — Transporte público urbano

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 11 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Pontos sobre o passeio da estrada, garagem para frota e terminal para integração.

## Implementação solicitada
Corrija nomenclatura "ponte de ônibus" e audite semântica de `BUS_STOP`, `BUS_TERMINAL`, `BUS_BRIDGE`. Mapear IDs legados por função real, não renomear/destruir indiscriminadamente; casos ambíguos exigem proposta de migração. Ponto de ônibus é acessório da estrada/passeio cinza, não consome slot de construção; permite coexistir com via, rede elétrica e saneamento, sem duplicidade por lado/posição definida. Garagem de ônibus ocupa terreno e guarda/mantém frota; terminal urbano ocupa terreno e integra linhas municipais. Rodoviária intermunicipal é futura. Criar linha com pontos ordenados, itinerário viário válido, ônibus vinculados à garagem, capacidade, frequência, demanda, embarque/desembarque, tarifa e custo operacional. Cidadão usa transporte quando rota é acessível e disponível; efeito em opinião e mobilidade. Verba, manutenção e fechamento afetam frequência/serviço; cancelar/recalcular linhas interrompidas. Revisar `applyOccupancy`, BUILD/DEMOLISH/MOVE/ROTATE, preview, seleção/inspector por entidade e camadas; remover ponto sem remover via; remover via trata anexos explicitamente. Visual do ponto na lateral, não bloqueia pista. Backend confirma rotas/lotação e impede fraude.

## Critérios de aceite e validação
Ponto sobre rua existente, sem slot adicional, rejeitar fora da rua, sem duplicar e com redes coexistentes; remover apenas ponto ou via, reload e migração legada. Garagem + linha + terminal + passageiros; linha sem garagem/rota/lotação, falta verba e interdição; custos e demanda coerentes. Testar toque e render.

## Complemento de planejamento (2026-12-14)

### Regras de pontes e transporte (decisão do proprietário, 2026-12-14)
Pontes são parte integral da infraestrutura viária e da circulação urbana. Elas permitem a passagem de automóveis, ônibus, caminhões e veículos de serviço público, integram a malha viária, participam do cálculo de rotas e, no futuro, ligam territórios e chunks. Regras gerais:
- não é permitido instalar pontos de ônibus, terminais ou estações sobre pontes;
- linhas de ônibus atravessam pontes normalmente;
- paradas podem ficar em terreno terrestre adjacente, desde que respeitem as regras de acesso, elevação e conectividade;
- a existência de uma ponte não gera cobertura de transporte público;
- a manutenção das pontes pertence à infraestrutura viária e não é cobrada de novo quando o transporte público usa a ponte.

Estado atual (✅, HEAD `f63c7eb`): `SERVICE_INFRASTRUCTURE.roads = ["ROAD", "BRIDGE"]` e `transit = ["BUS_STOP", "BUS_TERMINAL", "BUS_BRIDGE"]` (`lib/game/balance.ts`). A ponte viária (`BRIDGE`) **não** ativa o serviço de transporte, e sua manutenção é contada uma única vez (0,2%/dia). `BUS_BRIDGE` ("Ponte de Ônibus") é outra construção, terrestre, de categoria SERVICES. Sua semântica será auditada na Sprint 12.

**Responsabilidade desta sprint:**
- a validação recusa `BUS_STOP`, `BUS_TERMINAL` e estações sobre `BRIDGE`, com mensagem clara;
- o itinerário de uma linha pode atravessar pontes;
- uma parada em tile terrestre adjacente à cabeceira é aceita se tiver acesso ao passeio e conectividade (e elevação, depois da 18);
- **Decisões do proprietário (2026-12-14):**
  - D-05: pontes integradas à malha viária, com circulação de ônibus e **sem** ponto de parada sobre elas;
  - D-06: **investigar nesta sprint** a classificação do `BUS_BRIDGE`. Classificação e migração exigem proposta aprovada antes de mudar dados.
- **`BUS_BRIDGE`:** o nome "Ponte de Ônibus" contradiz a regra "sem estação sobre ponte". Mapear pela função real (hoje é construção terrestre: provável passarela ou estação elevada sobre a via, ou ponto) e propor a migração dos IDs legados (já previsto acima). Não destruir saves;
- testes:
  - parada sobre ponte → recusa;
  - linha atravessando ponte → aceita;
  - parada adjacente → aceita;
  - ponte sem paradas → cobertura de transit inalterada;
  - custo de manutenção da ponte inalterado com linha ativa.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
