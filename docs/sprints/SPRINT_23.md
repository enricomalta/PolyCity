# Sprint 23 — Sistema de mobília

**Destino:** 0.9.0 | **Pré-requisito:** Sprints 22 e 25 aprovadas (ordem de execução **aprovada**, D-02: 25 antes de 23) | **Status:** PENDENTE · 📋 planejamento (2026-12-14), nada implementado

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint, e só com autorização explícita do proprietário. Antes de modificar, confira o HEAD de `origin/newArena`, as alterações locais, o diagnóstico e os testes existentes. Não presuma que módulos citados aqui já existem: confirme no código. Preserve o comportamento fora do escopo.

## 1. Objetivo
Catálogo de móveis, inventário e propriedade, com compra, venda, posicionamento e interações que afetam as necessidades.

## 2. Escopo
- `furniture_catalog` versionado.
- Instâncias com dono, posição, rotação, condição e durabilidade.
- Comprar, posicionar, mover, girar, vender, remover, reparar, substituir e usar.
- Validação de colisão, espaço, acesso, propriedade e saldo.
- Consumo de energia e água dos objetos.

## 3. Fora do escopo
- Interiores de não residências.
- Mercado de usados entre jogadores.

## 4. Dependências
- 22 (interiores).
- 25 (contas e razão; compra é transferência).
- 19.1 (assets).

## 5. Requisitos funcionais
- Comprar não cria dinheiro; vender transfere.
- Duplo clique não compra duas vezes.
- Remover a cama altera a taxa de sono (quando a 24 estiver ativa; antes disso fica registrado como benefício).

## 6. Requisitos técnicos
- Requisitos transversais (`docs/ARQUITETURA_ALVO.md` §3–5 e §8):
  - backend autoritativo;
  - comandos idempotentes (`command_id`) e transações atômicas;
  - persistência seletiva (nada por frame ou por segundo);
  - migrações retrocompatíveis e idempotentes;
  - coeficientes num local único, com unidade e justificativa;
  - regras econômicas da Sprint 01 preservadas.
- Comandos idempotentes; propriedade explícita (`property_ownership`).

## 7. Contratos
- `BUY_FURNITURE`, `PLACE_FURNITURE`, `MOVE_FURNITURE`, `SELL_FURNITURE`, `REPAIR_FURNITURE`, `USE_OBJECT`.

## 8. Tarefas
1. Catálogo.
2. Comandos e validações.
3. UI de construção interna.
4. Integração com o razão e as redes.

## 9. Riscos
- Duplicação de objeto ou dinheiro
- Colisão inválida

## 10. Estratégias de mitigação
- **Duplicação de objeto ou dinheiro** → idempotência + transação + invariantes
- **Colisão inválida** → validação no servidor

## 11. Testes
- Conservação do dinheiro.
- Idempotência.
- Colisão e acesso.
- Propriedade (não mover móvel alheio).
- Categorias obrigatórias (`docs/TESTES.md` §12): unitários, integração, regressão, E2E quando aplicável, persistência, segurança, concorrência, desempenho e validação manual. Resultados só reais: o que não puder ser executado fica registrado como não executado.

## 12. Critérios de aceitação
- Invariantes contábeis verdes; interação funcional.

## 13. Validação manual
1. Comprar uma cama e posicioná-la. Esperado: saldo debitado uma vez e a cama aparece.
2. Tentar colocá-la sobre outro móvel. Esperado: recusa.

## 14. Entregáveis
- Diagnóstico com arquivos/símbolos e evidências; solução, contratos, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, com resultado esperado.
- Atualização de `docs/PROGRESSO.md`, `docs/CHANGELOG.md`, `docs/MATRIZ_DE_TESTES.md` (`pnpm test:matrix`) e dos documentos técnicos afetados.
- Após a aprovação dos testes automatizados: commit, PR para `newArena` e merge conforme `docs/PROMPT_MESTRE.md`. Sem merge na `main` e sem deploy. Aguardar aprovação humana.

**Referências:** `docs/SIMULACAO_INDIVIDUAL.md`, `docs/ECONOMIA_PRIVADA.md`
