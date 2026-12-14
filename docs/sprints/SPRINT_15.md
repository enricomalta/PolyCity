# Sprint 15 — Eleições: ciclo semanal real

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 14 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Modo opcional na criação e game over por derrota, com adversário cidadão real.

## Implementação solicitada
Adicionar opção explícita e persistente em `CityCreationOptions`, formulário/API e estado. Cidades antigas ficam desabilitadas por padrão para não impor game over (proposta conservadora). Não permitir alternar após criação. Prefeito inicia eleito; usar timestamp UTC do início do mandato e relógio do servidor: [0h,120h) gestão; [120h,144h) campanha (6º dia); [144h,168h) votação (7º dia inteiro); em 168h resultado/início do 8º dia. Novo mandato usa marco anterior +168h, não instante de login. Não alterar relógio do mundo (7 dias reais=420 dias do jogo). Persistir ciclo, candidato, fase, votos/resultado, eventos e histórico limitado. Na campanha selecionar um cidadão adulto real elegível, com ID estável e perfil consultável (casa, emprego, salário, opinião, idade e demais dados disponíveis), sem NPC fictício externo. Oposição critica problemas reais e políticas do prefeito exclusivamente durante campanha; no dia de votação, apenas informações eleitorais e votos, não campanha. Acompanhar opinião do adversário e permitir efeitos das ferramentas existentes de salário por classe, impostos regionais e verbas; sem criar controle individual inexistente sem aprovação. Perseguição política pode provocar reação negativa baseada em impactos reais, não bônus por expulsar concorrente. Propor método de votação que transforme opinião individual em apoio e percentagem de votos sem confundir média de score com percentual de cidadãos; eleitorado sugerido >=18 anos, snapshot/registro por eleitor, uma escolha por ciclo, votos distribuídos ao longo de 24h, determinísticos e conciliáveis offline. Vitória SOMENTE se aprovação eleitoral >51%; exatamente 51% perde. Usar valores sem arredondar na decisão; UI mostra critério. Se sem candidato elegível ou eleitores (cidade vazia, morte/emigração do candidato), apresentar regra proposta antes de implementar e não gerar cidadão fantasma nem permitir exploit. Preservar prazo semanal e pedir decisão específica sobre como resolver esses casos; não mudar limiar nem duração. Backend reconcilia todas as fronteiras atravessadas offline, resolve primeiro game over e bloqueia ações mutáveis de cidade perdida; data do cliente não altera resultado. Não deletar save automaticamente; tela de derrota e ação explícita de iniciar nova cidade do zero, conforme fluxo de conta existente. Aba Eleições mostra modo, aprovação, fase, contagem regressiva, candidato/perfil, resultado e histórico; modo desligado não gera campanha nem game over.

## Critérios de aceite e validação
Relógio injetável: 119:59:59, 120h, 144h, 167:59:59, 168h; campanha exatas 24h, votação 24h. Aprovação 50%, 51%, 51.01% e 100%; repetir resultado sem duplicação. Offline durante campanha/votação/mais de um mandato, reload e duas abas, tentativa de alterar horário ou desativar modo; derrota bloqueia ações e novo jogo exige confirmação. Cidades antigas/desativadas sem eleição. Testar candidato válido, morte/saída e ausência de eleitores conforme regra aprovada.

## Complemento de planejamento (2026-12-14)

### Relação com o sistema político expandido (complemento 2026-12-14)
As regras desta sprint são **preservadas integralmente** e continuam valendo enquanto o regime for democrático:
- ciclo de 168 h reais;
- vitória só com aprovação > 51%;
- derrota encerra a partida.

Partidos e oposição (35) e regimes (36) se integram depois, sem alterar estas regras (`docs/GOVERNANCA_E_REGIMES.md` §2–3).

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
