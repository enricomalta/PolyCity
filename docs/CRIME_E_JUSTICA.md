# Crime, corrupção, polícia e justiça

> 📋 Planejamento (2026-12-14). Sprints 28 (criminalidade), 29 (polícia), 30 (investigações), 31 (justiça e prisões) e 32 (corrupção e abuso de poder). A base municipal fica nas Sprints 07 e 10 (segurança).
> **Diretriz de conteúdo** (`docs/GAME_DESIGN_DOCUMENT.md` §7): todas as atividades ilícitas são **mecânicas abstratas** do universo fictício, com categoria, probabilidade, gravidade e consequências, sem reproduzir procedimentos do mundo real.

## 1. Estado atual (✅)

- Só existe o serviço `security`: nível de verba de 0 a 3, índice de cobertura `serviceIndex` e prédios `POLICE_STATION`/`POLICE_DEPARTMENT`.
- Não há eventos de crime, polícia operacional nem justiça.
- A Sprint 10 (0.7.0) cria segurança e prevenção operacionais. As Sprints 28 a 31 **estendem** esse trabalho e não o duplicam.

## 2. Criminalidade individual (Sprint 28)

- **Categorias abstratas:** furto, roubo, vandalismo, invasão de propriedade, fraude, agressão, receptação, corrupção (detalhada no §6) e crime patrimonial.
- **Evento (`crime_events`):**
  - `id`, categoria, autor ou suspeito, vítima, local (prédio ou tile e chunk), data;
  - prejuízo (lançamento no razão, quando houver transferência);
  - gravidade, evidências simuladas (`crime_evidence`), testemunhas e estado da investigação.
- **Autores:** cidadãos autônomos e o cidadão controlado pelo jogador, sempre dentro das regras do jogo.
- **Modelo de decisão:** soma ponderada de vários fatores, com probabilidade parametrizada:
  - condições socioeconômicas (renda disponível, dívida);
  - personalidade, oportunidade (alvo, horário, iluminação);
  - segurança pública (probabilidade de detecção percebida);
  - histórico, legislação e penas percebidas.
- **Proibido** determinar crime automaticamente por pobreza ou desemprego. Nenhum fator isolado basta, e os testes devem provar que renda baixa sem os outros fatores não gera crime certo.

## 3. Polícia e ocorrências (Sprint 29)

- **Elementos:** delegacias (catálogo existente), efetivo, viaturas, atendimento de ocorrências, patrulhamento, denúncias, prisões em flagrante, mandados simulados, histórico de ocorrências (`police_reports`) e estatísticas criminais.
- **Capacidade** depende de:
  - infraestrutura, orçamento (verba da Sprint 07), efetivo, formação e equipamentos abstratos;
  - distribuição territorial e demanda;
  - **integridade institucional**: a corrupção reduz a eficácia.
- **Autonomia:** o sistema roda no motor do servidor mesmo quando o jogador controla outro cidadão ou está offline, com reconciliação por eventos.
- **Integração:** os indicadores de segurança alimentam a necessidade "segurança", a felicidade e a qualidade de vida.

## 4. Investigações (Sprint 30)

Fluxo: evidências simuladas e testemunhas (com confiabilidade) → suspeitos → investigação (`investigations`), com duração e recursos → arquivamento ou encaminhamento ao Ministério Público fictício.

A chance de esclarecimento depende de evidências, recursos, integridade e cooperação (que vem da confiança institucional).

## 5. Sistema jurídico e prisional (Sprint 31)

- **Instituições fictícias**, inspiradas nas brasileiras e adaptadas: polícia, Ministério Público, Defensoria, advocacia, tribunais, sistema prisional e órgãos de controle.
- **Fluxo:**
  - processo (`court_cases`) → acusação → defesa → julgamento → absolvição ou condenação;
  - pena (`sentences`: multa, prisão, alternativa) → cumprimento (`prisons`) → recursos abstratos → antecedentes → reinserção social.
- **Devido processo:**
  - uma acusação **nunca** equivale a condenação;
  - a condenação exige um limiar de prova parametrizado;
  - existe absolvição;
  - os antecedentes só vêm de condenação definitiva.
- **Governantes também** podem ser investigados, julgados e responsabilizados.
- A existência e a independência das instituições dependem do regime e da legislação (`docs/GOVERNANCA_E_REGIMES.md` §3). Exemplo: num regime autoritário, a independência judicial cai e cresce a impunidade dos aliados, com efeito na legitimidade e na confiança.

## 6. Corrupção governamental (Sprint 32)

- **Mecânicas abstratas:**
  - desvio de recursos públicos e enriquecimento ilícito;
  - favorecimento indevido, nepotismo e fraude administrativa;
  - corrupção eleitoral, abuso de autoridade, irregularidade contratual e confisco ilegal.
- O prefeito pode tomar decisões corruptas. Cada uma é um **comando** com efeitos sobre:
  - tesouro (transferência registrada `TREASURY → MAYOR_PERSONAL` ou para terceiros, `docs/ECONOMIA_PRIVADA.md` §2);
  - patrimônio pessoal, qualidade dos serviços (menos verba efetiva);
  - confiança institucional, aprovação, risco de investigação e estabilidade.
- **Rastreabilidade interna:** todo desvio gera lançamento no razão e um registro oculto ao jogador, mas existente, que pode ser descoberto por auditoria, denúncia ou investigação. Nada some.
- O cliente nunca altera valores ou registros diretamente.

## 7. Intervenção governamental em bens privados (Sprint 32; variação por regime em 34 e 36)

- **Ações:** fiscalização, multa, apreensão, desapropriação, confisco, interdição, remoção de objetos, abuso administrativo e retaliação política.
- **Legalidade avaliada pelo servidor** a partir de três fatores:
  - regime (36);
  - legislação vigente (34);
  - permissões do personagem.
  - Até a Sprint 34, vale uma base legal padrão "democrática" (⏳ proposta), na qual intervenção sem fundamento é ilegítima.
- **Consequências obrigatórias:**
  - prejuízo patrimonial (lançamento ou transferência de propriedade);
  - insatisfação da vítima e do círculo social;
  - registro de abuso de poder, denúncias, investigação;
  - instabilidade política e repercussão social (posts, Sprint 13).
- **Em democracia**, a intervenção ilegítima pode ter consequências jurídicas (31) e eleitorais (15).
- **No modo normal**, nenhuma intervenção é um comando gratuito. O sandbox tem regras próprias.
- **Exemplo:** retirar a cama de um opositor. A instância do móvel muda de dono (apreensão) ou é removida. O sono e o conforto do cidadão caem (taxas recalculadas), assim como a produtividade, a satisfação e a opinião. Fica um registro de abuso, e a probabilidade de denúncia sobe.

## 8. Dependências

Criminalidade (28) → polícia (29) → investigação (30) → justiça (31). A corrupção (32) exige patrimônios separados (25) e órgãos de controle (31).
