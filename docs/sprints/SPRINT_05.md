# Sprint 05 — Mobile: controles e HUD

**Destino:** 0.7.0 | **Pré-requisito:** Sprint 04 aprovada | **Status:** PENDENTE

## Prompt ao Arena
Leia `PROMPT_MESTRE.md` e `ROADMAP.md`. Execute exclusivamente esta sprint. Antes de modificar, confira HEAD, alterações locais, diagnóstico e testes existentes; preserve o comportamento fora do escopo.

## Objetivo
Permitir deslocar, girar e aproximar câmera e reduzir ocupação visual em celulares.

## Implementação solicitada
`CameraController.tsx` trata teclado; `CityScene` usa OrbitControls. Defina gestos de pan/zoom/rotação distinguíveis de toque para selecionar, com joystick ou controle compacto de deslocamento como proposta, sem bloquear Canvas nem disparar BUILD durante gesto. Tratar pointer capture, touch-action, cancelamento, blur e múltiplos dedos. Preservar WASD, mouse e desktop. Redesenhar `ResourceBar`, `GameHUD`, `TopBar`, `ToolBar`, menus e inspetor responsivos: dinheiro, população, felicidade, energia e água em indicadores compactos, detalhes expansíveis, safe areas, `dvh/svh`, orientação e rolagem confinada. Relógio acessível também em mobile sem ocupar tela excessiva. Não ocultar funções essenciais.

### Diretriz de responsividade (proprietário, 2026-12-04; `PROMPT_MESTRE.md`, "Responsividade e compatibilidade de navegadores")
- O iPhone 12 Pro **não é requisito**: foi só referência de dimensões em uma validação manual. **Não desenvolver interface direcionada a modelo específico de dispositivo** (nem detecção de aparelho por user agent). Breakpoints e adaptações por faixa de viewport, orientação e tipo de entrada.
- **Responsividade com viewports genéricas** (matriz mínima do `PROMPT_MESTRE.md`): smartphones pequenos/médios/grandes, tablets, notebooks e desktops, em retrato e paisagem.
- **Compatibilidade entre motores separada da responsividade**: projetos, scripts, jobs de CI e relatórios distintos.
- **Migração obrigatória nesta sprint** (dívida registrada):
  - substituir os projetos Playwright `chromium-iphone12pro-portrait`/`-landscape` por projetos de responsividade nomeados por faixa e orientação (ex.: `phone-sm-portrait`, `phone-lg-landscape`, `tablet-portrait`, `laptop`, `desktop-lg`), com viewport, `isMobile`/`hasTouch` e `deviceScaleFactor` explícitos e genéricos;
  - substituir `webkit-iphone12pro` por projeto de **compatibilidade de motor** (ex.: `engine-webkit`, viewport padrão; `engine-firefox` quando viável), sem preset de aparelho;
  - renomear o job de CI "E2E smoke (WebKit / iPhone 12 Pro)" e os scripts `test:e2e`/`test:e2e:webkit` de acordo (ex.: `test:e2e:responsive`, `test:e2e:engines`), mantendo o gate "CI aprovada" com as duas categorias;
  - atualizar o passo 3.9 do `ROTEIRO_VALIDACAO_MANUAL.md` e os demais documentos que citam o aparelho como critério.

## Critérios de aceite e validação
**Responsividade:** testar a matriz genérica de viewports (smartphones 320/360/390/430 CSS px de largura, tablets, notebooks e desktops; retrato e paisagem), sem nomes de aparelho. **Compatibilidade de motor**, em separado: Chromium e WebKit automatizados (Firefox quando viável) e, quando disponíveis, navegadores reais (Chrome Android, Safari iOS), registrados à parte (WebKit automatizado ≠ Safari real). Em ambos: pan, giro, pinch, toque, construir, selecionar, menus, teclado desktop. Sem overflow horizontal, sobreposição crítica, construção acidental ou travamento. Entregar screenshots ou declarar validação manual pendente.

## Entrega obrigatória
- Diagnóstico com arquivos/símbolos e evidências; solução e mudanças de contrato, migração e configuração.
- Testes automatizados e comandos com resultados reais, incluindo erros preexistentes e bloqueios.
- Roteiro de validação manual passo a passo, resultado esperado e evidência visual quando aplicável.
- Diff resumido, riscos e decisões de balanceamento pendentes; não declarar aprovado por conta própria.
- Após a aprovação dos testes automatizados: commit e push na branch de desenvolvimento (`docs/PROMPT_MESTRE.md`, "Encerramento de sprint"). Sem merge na `main` e sem deploy. Aguardar aprovação humana para a próxima sprint.
