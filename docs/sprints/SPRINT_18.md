# Sprint 18 — Estradas, pontes e redes sobre relevo

**Destino:** 0.8.0 | **Pré-requisito:** Sprint 17 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Vias acompanham topografia, com transições válidas e redes contínuas.

## Implementação solicitada
Reutilize a superfície de Sprint 06. Defina perfil de elevação de estrada por bordas compartilhadas, gradiente máximo e regras de conectividade 3D; rampas compatíveis com altura do terreno, sem degraus, frestas ou vias flutuantes/enterradas. Não permita estrada em inclinação inviável sem terraplanagem/suporte explícito. Pontes devem conectar cotas reais com tabuleiro e suportes, mantendo regras de água e continuidade. Redes elétrica e saneamento seguem vias e altura correspondente, sem desconectar por mudança puramente visual; atualizar grafos com inclinação/fechamento e preservar importação/exportação. Validação e preview compartilhados, custo proposto se terraplanagem for necessária; backend autoritativo.

## Critérios de aceite e validação
Estrada plana, subida/descida, curva, interseção, crista e inclinação inválida. Ponte com margens de alturas diferentes dentro da regra; rede acompanha estrada, sem quebrar serviço. Testar alterações e reload; roteamento não atravessa degraus proibidos.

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
- pontes ligam cotas reais e permanecem rotas válidas para todos os veículos;
- paradas adjacentes às cabeceiras validam elevação e acesso;
- nenhuma parada sobre o tabuleiro.

### Integração territorial (complemento 2026-12-14)
- Vias, pontes e redes atravessam fronteiras de chunk sem descontinuidade de cota nem de conectividade (`docs/EXPANSAO_TERRITORIAL.md`).
- Os grafos de rotas e de redes são globais (por cidade), não por chunk, e funcionam com chunks descarregados (`docs/CHUNK_STREAMING.md` §1).
- Os requisitos originais desta sprint são integralmente preservados.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
