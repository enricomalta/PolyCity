# Sprint 05 — Mobile: controles e HUD

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 04 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Permitir deslocar, girar e aproximar câmera e reduzir ocupação visual em celulares.

## Implementação solicitada
`CameraController.tsx` trata teclado; `CityScene` usa OrbitControls. Defina gestos de pan/zoom/rotação distinguíveis de toque para selecionar, com joystick ou controle compacto de deslocamento como proposta, sem bloquear Canvas nem disparar BUILD durante gesto. Tratar pointer capture, touch-action, cancelamento, blur e múltiplos dedos. Preservar WASD, mouse e desktop. Redesenhar `ResourceBar`, `GameHUD`, `TopBar`, `ToolBar`, menus e inspetor responsivos: dinheiro, população, felicidade, energia e água em indicadores compactos, detalhes expansíveis, safe areas, `dvh/svh`, orientação e rolagem confinada. Relógio acessível também em mobile sem ocupar tela excessiva. Não focar exclusivamente iPhone 12 Pro; é referência. Não ocultar funções essenciais.

## Critérios de aceite e validação
Testar 320/360/390/430 CSS px, tablet, portrait/landscape, iPhone 12 Pro referência e Android/Safari/Chrome quando disponíveis; pan, giro, pinch, toque, construir, selecionar, menus, teclado desktop. Sem overflow horizontal, sobreposição crítica, construção acidental ou travamento. Entregar screenshots ou declarar validação manual pendente.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
