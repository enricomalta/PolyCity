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

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
