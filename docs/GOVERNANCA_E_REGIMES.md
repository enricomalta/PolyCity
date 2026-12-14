# Governança, regimes, forças armadas, protestos e opinião pública

> 📋 Planejamento (2026-12-14). Sprints 13 (opinião e rede social), 15 (eleições), 34 (instituições e legislação), 35 (partidos e oposição), 36 (regimes), 37 (instituições militares), 38 (protestos e crises) e 39 (integração 0.11.0).
> **Diretriz:** golpes, repressão e revoltas são representados por **eventos, indicadores e consequências abstratas**, nunca por instruções operacionais reproduzíveis no mundo real (`docs/GAME_DESIGN_DOCUMENT.md` §7).

## 1. Estado atual (✅)

- `policy.ideology` (14 valores) e `policy.economicModel` (5 valores) são campos da política. Nenhuma regra de ideologia pode mudar sem autorização do proprietário.
- O sistema eleitoral está **planejado** na Sprint 15 e preservado integralmente:
  - opcional na criação;
  - ciclo semanal real de 5 dias de gestão, 1 de campanha e 1 de votação;
  - vitória só com aprovação **estritamente acima de 51%**;
  - derrota encerra a partida.

## 2. Sistema político expandido (Sprints 34 e 35)

- Partidos políticos e ideologias.
- Disputa: candidaturas, campanhas, oposição e apoio popular.
- Poder: legitimidade, representação, legislação, instituições, mandatos, sucessão, destituição e crises de governo.
- Leis (`laws`) como dados versionados que definem permissões. Exemplo: a lei de desapropriação habilita a desapropriação com indenização obrigatória.
- Ações de governo (`government_actions`) validadas contra as leis e o regime.
- **Eleições:** o ciclo da Sprint 15 continua valendo **enquanto o regime for democrático**. A Sprint 35 o integra a partidos e oposição sem alterar as regras aprovadas.

## 3. Regimes políticos (Sprint 36)

Regimes: democracia, democracia autoritária, ditadura civil, ditadura militar, governo provisório, estado de emergência, colapso institucional e anarquia.

Cada regime é uma **tabela de regras** (`political_regimes`), com dados e não código espalhado:

| Dimensão | Exemplos de efeito |
|---|---|
| Eleições e mandatos | ocorrem, são suspensas ou são apenas formais |
| Liberdade política e de expressão | limita oposição e posts. A repressão eleva a insatisfação latente |
| Independência judicial | probabilidade de responsabilizar o governo |
| Poder administrativo | o que o prefeito pode fazer sem lei |
| Propriedade privada | facilidade e custo político de intervenções |
| Segurança | uso das forças, com efeito na confiança |
| Legitimidade e direitos | piso e teto da legitimidade e direitos garantidos |
| Transições | quais transições são possíveis e por quais gatilhos |

- A **ideologia** influencia políticas e opiniões, mas **não determina** o regime.
- **Transições** (`political_events`) acontecem por eventos e decisões fictícias: eleição, destituição, golpe (37), revolta (38), restauração democrática ou estado de emergência com prazo. Toda transição tem pré-condições, consequências e registro.
- **O autoritarismo não garante estabilidade permanente.** A legitimidade e a estabilidade continuam evoluindo, e a repressão tem custo.

## 4. Instituições militares e golpes fictícios (Sprint 37)

- **Atributos:** orçamento institucional, quartéis, efetivo, confiança institucional, relação com o governo e posição (apoio ou oposição).
- **Mecânica de golpe:** um **evento abstrato** cuja probabilidade é função de indicadores (legitimidade, estabilidade, relação com o governo, crise). Não há sequência operacional.
- **Resultados possíveis:**
  - interrupção de mandato e suspensão de eleições;
  - mudança de regime (ditadura militar ou governo provisório) e crise institucional;
  - protestos, instabilidade econômica, perda de legitimidade;
  - transição política futura.

## 5. Indicadores

Felicidade, aprovação, confiança institucional, legitimidade, estabilidade e segurança são indicadores separados, definidos em `docs/GAME_DESIGN_DOCUMENT.md` §3.

## 6. Sociedade, protestos e revoltas (Sprint 38)

- **Eventos (`social_events`):**
  - manifestações, greves, oposição organizada, protestos espontâneos;
  - crises sociais, desobediência civil simulada e revoltas populares;
  - crises econômicas, emigração em massa e colapso institucional.
- **Fatores:** tributação excessiva (`docs/GAME_DESIGN_DOCUMENT.md` §4), corrupção, desemprego, inflação (⏳ só existe após um modelo de preços dinâmico), desigualdade, escassez, abuso de poder, falta de serviços, criminalidade e descontentamento político.
- **Escalada por limiares com histerese:** insatisfação latente → protesto → greve → revolta. Os efeitos são econômicos (produtividade, comércio fechado), políticos (legitimidade) e de segurança.

## 7. Rede social e opinião pública (Sprint 13 + integrações)

O escopo original da Sprint 13 é preservado: identidade, opinião, feed limitado e paginado, toast, cooldown e deduplicação.

Integrações futuras (📋):

| Integração | Sprints |
|---|---|
| Reclamações e apoio político | 13, 35 |
| Denúncias de corrupção | 32 |
| Repercussão de decisões e notícias fictícias | 34–36 |
| Reações a crimes | 28–31 |
| Opiniões sobre serviços | 07–10 |
| Mobilização e histórico de manifestações | 38 |

- Os posts saem de **eventos relevantes reais** do estado da cidade e dos cidadãos. Sem evento, sem post.
- Há limites de geração por cidadão, tema e cidade, e política de retenção (ex.: últimos N posts por cidade e agregados históricos). Nada de escrita a cada leitura.
- Não depende de LLM pago (regra da Sprint 13).
