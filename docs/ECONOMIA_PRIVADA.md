# Economia privada, familiar e empresarial — e integridade contábil

> 📋 Planejamento (2026-12-14). A economia **municipal** já existe (✅ Sprint 01, `docs/SIMULACAO.md` §2). A economia individual e familiar é da Sprint 25, a empresarial da Sprint 11 e os empréstimos da Sprint 14. A corrupção, que depende da separação de patrimônios, é da Sprint 32.

## 1. Estado atual (✅)

- O caixa municipal é `CityDoc.money` (centavos, por `toCents`). Só se movimenta pelos ticks do orçamento (`applyBudgetTicks`) e pelo custo das construções.
- Cidadãos **não têm dinheiro próprio**:
  - `salary` é a referência da classe;
  - `monthlyExpenses` é o custo de vida diário calculado;
  - impostos pagos pelos cidadãos = arrecadação (ECO-31).
- Não existe razão contábil: as receitas e despesas são **fluxos calculados**, não lançamentos individuais.

**Regras da Sprint 01 que devem ser preservadas em toda migração ou extensão** (paridade testada pelos ECO/ECO-I/ECO-S):
- valores por dia de jogo, com 1/48 por tick e caixa em centavos;
- bases efetivas;
- imposto regional que substitui o da classe;
- alíquotas de 0 a 100%;
- custo administrativo por nível e operação só com prédio;
- manutenção de 0,2% por dia;
- importação e exportação;
- caixa negativo bloqueia construção;
- ticks centralizados.

## 2. Separação rigorosa de patrimônios

| Conta (`financial_accounts.owner_type`) | Exemplos | Quem movimenta |
|---|---|---|
| `TREASURY` — tesouro municipal | caixa atual da cidade | motor de simulação (orçamento) e comandos do prefeito |
| `MAYOR_PERSONAL` — patrimônio pessoal do prefeito | salário do cargo, bens | **nunca** o tesouro diretamente. Qualquer passagem do tesouro para cá é salário legal ou desvio registrado (32) |
| `CITIZEN` — patrimônio individual | salário, poupança | o cidadão (autônomo ou controlado) |
| `HOUSEHOLD` — patrimônio familiar | conta conjunta, casa, móveis compartilhados | membros conforme regra do domicílio |
| `BUSINESS` — patrimônio empresarial | caixa de loja ou indústria | a empresa (11) |
| `INSTITUTION` — instituições públicas | polícia, tribunal, forças armadas (orçamentos destinados) | o tesouro transfere; a instituição gasta |
| `EXTERNAL` — mundo exterior | importações e exportações (05/11), imigrantes que chegam com poupança | fronteira do sistema (§3) |

## 3. Razão contábil e conservação do dinheiro

Toda movimentação relevante vira um lançamento imutável (`personal_transactions` / `public_transactions`, ou um razão único com `ledger_entries`; ⏳ decidir na Sprint 25). Campos:
- `id` (idempotente, derivado do comando ou evento);
- origem, destino, valor em centavos inteiros;
- `kind`, justificativa (`reason` + referência ao evento ou comando) e `at`.

**Classificação explícita de `kind`** (cada operação pertence a exatamente uma):

| Classe | Efeito na massa monetária da cidade | Exemplos |
|---|---|---|
| Transferência | nenhum (débito = crédito) | salário empresa → cidadão; compra de móvel; aluguel; imposto cidadão → tesouro; desvio (32) |
| Arrecadação | transferência para o tesouro, classificada como tributo | impostos de renda e seletivos |
| Emissão | **entra** dinheiro no sistema, só por fonte declarada | exportação (receita vinda de `EXTERNAL`); crédito bancário concedido (14), com passivo correspondente; poupança de imigrante |
| Retirada de circulação | **sai** dinheiro do sistema, só por destino declarado | importação (para `EXTERNAL`); emigrante que leva a poupança; multa destruída, se a lei assim definir (⏳) |

**Invariantes (testáveis):**
1. Σ(saldos internos) muda apenas por emissão − retirada.
2. O mesmo `id` de lançamento nunca é aplicado duas vezes.
3. Nenhum saldo muda sem lançamento.
4. Os cálculos ficam no backend. O cliente nunca envia valores de lançamento, só intenções.

**Transição a partir do modelo atual:**
- Enquanto cidadãos e empresas não tiverem contas (antes das Sprints 11 e 25), a arrecadação continua como fluxo agregado sobre bases efetivas (Sprint 01).
- A Sprint 25 introduz as contas sem alterar o resultado municipal. Paridade: o mesmo cenário dá o mesmo saldo diário do tesouro.
- O fluxo diário agregado pode ser lançado como **um lançamento por tick e por rubrica**, e não por cidadão, para limitar escrita.

## 4. Economia individual e familiar (Sprint 25)

- Fluxos: salários, renda familiar, consumo, alimentação, aluguel, compra de imóveis e móveis, contas de energia e água, impostos.
- Também: poupança, investimentos (⏳ escopo mínimo), empréstimos pessoais (⏳ a Sprint 14 é municipal; o crédito pessoal precisa de autorização), dívidas, inadimplência, transferências, benefícios sociais, herança, falência pessoal e empresarial.
- O orçamento familiar decide as compras por prioridade de necessidade (`docs/SIMULACAO_INDIVIDUAL.md` §3). Exemplo: com pouca renda disponível, comida vem antes de móvel.
- Os impostos dos cidadãos passam a sair das contas, com a mesma alíquota e a mesma base da Sprint 01. O tesouro recebe por arrecadação.
- Benefícios sociais são transferências do tesouro e entram como despesa no orçamento municipal.

## 5. Economia empresarial (Sprints 11 e 25)

- Empresas com caixa, folha (contratos de emprego), estoque abstrato, preços, receita de vendas e impostos.
- A falência ocorre quando o caixa fica negativo por N dias sem crédito (⏳ parâmetro). O efeito é desemprego e menos oferta.

## 6. Segurança financeira

- Comandos financeiros são idempotentes (`game_commands.id`) e transacionais: lançamento e saldo na mesma transação.
- Há prevenção de duplicação de objetos e de dinheiro, ver `docs/API_E_SEGURANCA.md` §10.
- O cliente não altera saldos nem registros autoritativos.
