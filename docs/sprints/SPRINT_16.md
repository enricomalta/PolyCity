# Sprint 16 — Gate de integração e release 0.7.0

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 15 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Consolidar toda a simulação e publicar versão apenas após aceite.

## Implementação solicitada
Revisar Sprints 01–15 e respectivos commits/testes. Testar cenário completo: cidade pequena sustentável, redes externas, mudança de moradores, bairros, serviços em cobertura, cortes e recuperação, lixo/saúde/crime, comércio/indústria/importação, ônibus, rede social, empréstimo e eleição offline. Validar economia e consistência temporal, concorrência, permissões e limites de dados Firestore; monitorar performance com cidade crescente e mobile. Verificar migração desde 0.6.0.2, rollback e backups não destrutivos. Não implementar relevo. Identificar todos os locais reais de versão e alinhar para 0.7.0 conforme convenção do projeto, sem mudar dependências desnecessariamente. Criar changelog e checklist de deploy; aprovação antes de commit/tag/push/deploy.

## Critérios de aceite e validação
Todos os critérios de 01–15 aceitos ou bloqueios explicitados; nenhuma regressão crítica, build/typecheck/testes executados e evidências manuais. Dois perfis de partida com/sem eleição. Reversão em ambiente isolado demonstrada. Somente então versão 0.7.0.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
