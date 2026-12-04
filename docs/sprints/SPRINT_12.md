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

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
