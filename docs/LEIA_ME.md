# Como usar no Arena
1. Extraia o ZIP e coloque a pasta de documentação no seu ambiente de desenvolvimento ou anexe os arquivos ao Arena.
2. Envie `PROMPT_MESTRE.md`, `ROADMAP.md` e `sprints/SPRINT_01.md` na primeira execução. Se o Arena não aceitar anexos, copie o conteúdo dos três. Não mande executar todas as sprints.
3. Use: "Leia o prompt mestre e o roadmap. Execute exclusivamente a Sprint 01. Apresente diagnóstico, implementação, resultados reais e roteiro de validação manual. Não avance, não faça push/deploy. Aguarde minha aprovação."
4. Ao final da sprint, com os testes automatizados aprovados, o Arena faz commit e push na branch de desenvolvimento (regra do `PROMPT_MESTRE.md`). Baixe a branch, valide localmente (`docs/VALIDACAO_LOCAL.md`), compartilhe o relatório para revisão e aprove ou não o avanço. Envie então a próxima sprint com o hash aprovado e o histórico de pendências.
5. Não use os gates 16/20 para mudar versão antes de concluir os testes correspondentes.

Arquivos markdown independentes; não há alterações no GitHub. Os valores econômicos, capacidades, raios e fórmulas ainda não definidos pelo proprietário são parâmetros de balanceamento sujeitos à validação, e os prompts distinguem requisitos de propostas.
