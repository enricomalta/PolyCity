# Sprint 19 — Edificações, fundações e tráfego no relevo

**Destino:** 0.8.0 | **Pré-requisito:** Sprint 18 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Nenhuma casa abaixo da estrada, flutuando ou sem apoio; alinhar sistemas 3D.

## Implementação solicitada
Construção em montanha exige ao menos dois slots compatíveis distintos: via adjacente acessível e terreno da edificação adequado à cota de acesso da via. Validar footprint e desnível admissível, não apenas coordenada y do centro. Casa/edificação permanece nivelada, com fundação, plataforma ou contenção geometricamente apoiada até terreno; se incompatível, bloquear e explicar. Não autoelevar terreno vizinho sem ação explícita. Aplicar regra a todas as categorias e também MOVE/ROTATE, preview/seleção e persistência; sem alterar IDs. Alinhar pontos de ônibus ao passeio, redes, parques, aterro, indicadores, mapas de calor, zoning, sombras e raycast. Tráfego usa altura da superfície por ponto/segmento e inclinação, inclusive ônibus, imigração, emigração e viagens ao trabalho; evitar carros atravessando terreno ou voando. Verificar cobertura de serviços via rede 3D e condições de acesso. Manter mapa plano compatível.

## Critérios de aceite e validação
Montanha de um tile só com estrada sem terreno adjacente compatível: casa bloqueada. Dois slots compatíveis: construir casa alinhada à via com fundação sólida. Testar cotas diferentes, rotação, mover/demolir, edifícios diversos e veículos em rampas/pontes. Sem sobreposição de HUD/preview e sem quebra das redes ou saves antigos.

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
- pontos de ônibus ficam alinhados ao passeio, nunca sobre ponte;
- ônibus, caminhões e veículos de serviço usam a altura e a inclinação da superfície nas rampas e no tabuleiro.

### Integração territorial (complemento 2026-12-14)
- Edificações, fundações e tráfego funcionam entre territórios. Viagens ao trabalho, imigração, emigração e ônibus podem cruzar chunks.
- A simulação não depende de o chunk estar renderizado.
- Os requisitos originais são integralmente preservados.
- A substituição de modelos visuais vem na Sprint 19.1 (`docs/PIPELINE_ASSETS.md`) e não altera as regras de footprint nem as fundações desta sprint.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
