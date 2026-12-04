# Sprint 08 — Resíduos sólidos

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 07 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Implementar coleta, acúmulo, aterro, incineração e reciclagem com efeitos reais.

## Implementação solicitada
Reaproveite `GARBAGE_COLLECTION`, adicione instalações de incineração e reciclagem e demarcação reservada para aterro (tipos finais após auditar catálogo). Modelar geração por população/atividade, estoque local de lixo, coleta com cobertura, capacidade logística e destinação. Sem coleta ou destino disponível acumula lixo; lixo afeta saúde, poluição, felicidade e opinião. Aterro ocupa área demarcada exclusiva, não permite construção comum, cresce em ocupação ao longo do tempo e possui capacidade finita; mostrar saturação. Incineração reduz lixo e gera poluição; reciclagem mais cara e eficiente, sem ocupar área de aterro e sem poluição direta na abstração aprovada; não tornar infinita. Evitar descarte duplicado; registrar destino efetivo. Aplicar verbas e manutenção da Sprint 07. Custos de implantação/operação, empregos, redes, catálogo, UI e visual. Valores e capacidades a calibrar.

## Critérios de aceite e validação
Sem coleta, sem destino, aterro cheio, reciclagem/incineração com capacidade e sem verba; balanço de massa de lixo não negativo. Impedir construção em aterro, não apagar resíduos ao editar/demolir sem regra aprovada. Comparar efeitos de poluição, custos e recuperação de bairro.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
