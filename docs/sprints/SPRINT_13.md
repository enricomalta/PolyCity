# Sprint 13 — Identidade, opinião e rede social

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 12 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Cidadãos identificáveis e mensagens dinâmicas ligadas à simulação.

## Implementação solicitada
Estenda `Citizen` com gender masculino/feminino conforme especificação, nomes brasileiros e pronomes coerentes; geração persistente por ID, migração idempotente preservando nomes personalizados e relações. `monthlyExpenses` são despesas mensais, não renomear sem razão. Preservar idade, classe, escolaridade, emprego, casa, salário e workState. Reaproveite `CitizenOpinion` e `CitizenPost`, corrigindo divergência de dimensões em `calculateCitizenOpinion`; avaliar opinião individual por renda, despesas, tributos, habitação, cobertura real de serviços, poluição, lixo, crime, transporte, saúde e eventos de decisões. Separar aprovação do prefeito de felicidade; explicar componentes. Criar feed persistente limitado/paginado e toast discreto, com autoria por ID e nome; clicar abre perfil, residência e trabalho se existentes. Mensagens de crítica/elogio contextualizadas em bairro e evento real, com cooldown por cidadão/tema, limites globais e deduplicação. Exemplos: "O bairro está perigoso", "Cadê a coleta?", "As indústrias estão poluindo o ar", "Finalmente arrumaram nossa rua", "Na hora de cortar gastos, sempre sobra para a população". Cortes geram reação política somente quando efetivamente salvos, com intensidade proporcional e repercussão local, sem narrar privilégios como fato não simulado (pode ser opinião do NPC). Não hardcode opinião por ideologia. API autoritativa, sem LLM pago obrigatório. Integrar futura campanha eleitoral com eventos tipados sem implementá-la agora.

## Critérios de aceite e validação
Migração repetida mantém nome/ID e pronomes; dois bairros com experiências diferentes geram opiniões diferentes. Corte, restauração, imposto e poluição geram posts pertinentes; sem evento não inventa problema. Reload e múltiplas abas não duplicam; histórico limitado, acessível e toast não bloqueia mobile. Verificar ausência de posts novos de cidadão falecido/emigrado.

## Defeitos conhecidos atribuídos a esta sprint (consolidação da baseline 0.6.0.2)

Os defeitos abaixo estão reproduzidos em `tests/regression/pending/` com um par
evidência + `it.fails`. Ao corrigi-los, o `it.fails` passa a falhar ("Expect test to
fail"). Mova a regra desejada para `tests/unit` ou `tests/integration` como teste
normal, apague a evidência e atualize `docs/BASELINE_0.6.0.2.md` §9.4,
`docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e `docs/PROGRESSO.md`. Nunca use
`it.skip` nem apague sem promover. Detalhes de cada KD em `docs/BASELINE_0.6.0.2.md`.

| KD | Defeito | Teste atual |
|---|---|---|
| KD-04 | `calculateCitizenOpinion` devolve 6 das 12 dimensões declaradas em `CitizenOpinion`. Na 00.1, as 6 não calculadas foram tipadas como opcionais (decisão C-2), sem nova regra | `tests/regression/pending/pure-logic.test.ts` |

Ao calcular as 12 dimensões, volte a torná-las obrigatórias no tipo.

## Complemento de planejamento (2026-12-14)

### Integrações futuras da rede social (complemento 2026-12-14; escopo original preservado)
Esta sprint entrega o escopo original. As integrações abaixo virão nas sprints indicadas, e o modelo de feed desta sprint deve permitir novos tipos de evento sem migração destrutiva:
- reclamações e apoio político (35);
- denúncias de corrupção (32);
- repercussão de decisões e notícias fictícias (34–36);
- reações a crimes (28–31);
- opiniões sobre serviços (07–10);
- mobilização e histórico de manifestações (38).

Regras: posts só a partir de eventos relevantes reais, limites de geração e política de retenção (`docs/GOVERNANCA_E_REGIMES.md` §7).

## Complemento de planejamento (2026-12-14) — consequências tributárias (📋)

- **Opinião e rede social:** a opinião e os posts devem reagir à **carga tributária efetiva** e à mudança brusca de alíquota (⏳ coeficientes provisórios), sem duplicar o `taxPenalty` atual da felicidade: opinião ≠ felicidade (`docs/GOVERNANCA_E_REGIMES.md`).
- **Integração futura:** o sinal de insatisfação alimenta protestos e greves na Sprint 38.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
