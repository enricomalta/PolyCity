# Arquitetura — PolyCity 0.6.0.2 (baseline)

> Documento da Sprint 00, atualizado na Sprint 00.1. Descreve **o código existente** (base `986e8cb` + alterações não commitadas das Sprints 00/00.1), não o planejamento.
> Legenda: ✅ implementado · 🟡 incompleto/parcial · 🐞 defeito conhecido (ID `KD-xx`, ver `docs/BASELINE_0.6.0.2.md`) · 📋 planejado (sprint futura).

## 1. Stack

| Camada | Tecnologia (versão resolvida no lockfile) | Observação |
|---|---|---|
| Framework web | Next.js 16.3.0 (App Router, Turbopack no build) | `typescript.ignoreBuildErrors` removido na validação final da 00.1 (P-02): o `next build` valida tipos |
| UI | React 19.2.4, Tailwind CSS 4.3.3, `@base-ui/react`, `lucide-react` | Componentes em `components/` |
| 3D | three 0.185.1, `@react-three/fiber` 9, `@react-three/drei` 10 | Tudo em `components/game/` |
| Autenticação | Firebase Web SDK 12.17.1 (cliente) + `firebase-admin` 13.10.0 (servidor) | Google e anônimo; modo convidado local sem Firebase |
| Persistência | Cloud Firestore via **Admin SDK somente no servidor** | O cliente nunca acessa o Firestore diretamente |
| Linguagem | TypeScript 5.7.3 (`strict: true`, alias `@/*`) | 0 erros desde a Sprint 00.1 (eram 22, KD-15) |
| Telemetria | `@vercel/analytics` (apenas `NODE_ENV=production`) | 404 fora da Vercel (observação O-05) |
| Testes (Sprint 00) | Vitest 5.1.2, Testing Library, jsdom, Playwright 1.65.2 | Ver `docs/TESTES.md` |
| Lint (Sprint 00.1) | ESLint 9.39.5, `eslint-config-next` 16.3.0, `typescript-eslint` 8.74.0 | Só desenvolvimento; `docs/TESTES.md` §10 |

Versão do jogo: **0.6.0.2** é o nome da baseline no planejamento; o código não declara essa versão (`package.json` → `"name": "my-project"`, `"version": "0.1.0"`). Observação O-01. A Sprint 00 não altera versões.

## 2. Árvore de diretórios (relevante)

```
app/
  layout.tsx                 # fontes next/font/google, metadata, <Analytics/> em produção
  page.tsx                   # landing (botão JOGAR / Google)
  login/page.tsx             # login (Google ou convidado)
  game/page.tsx              # carrega cidade → GameShell ou CityCreationModal
  game/mayor/page.tsx        # Gabinete do prefeito (MayorShell/MayorPanel)
  api/cities/[cityId]/route.ts          # GET (carregar) / POST (criar) cidade
  api/cities/[cityId]/actions/route.ts  # POST ação de jogo
  api/profile/route.ts                  # GET / POST perfil (renomear uma vez)
components/
  game/   CityScene.tsx (cena R3F), Building.tsx, Road.tsx, Bridge.tsx, GroundTiles.tsx,
          TrafficSystem, CameraController, GameShell, CityCreationModal, ...
  hud/    GameHUD, TopBar, ResourceBar, BuildMenu, ToolBar, GameToast
  mayor/  MayorPanel.tsx, MayorShell.tsx
  auth/, brand/, ui/ (DevTools, button, loader)
hooks/
  useAuth.tsx      # contexto de sessão (Firebase ou convidado local em localStorage)
  useGame.tsx      # contexto do jogo: estado autoritativo + ações + laço de 1 s do relógio
  useGameClock.ts, useBuildMode.ts, useCity.ts, useGameState.ts
lib/
  api/client.ts    # fetch autenticado (Bearer ID token), ApiError, mensagens amigáveis
  firebase/        # admin.ts (servidor, server-only), auth.ts e config.ts (cliente),
                   # emulator.ts (guarda fail-closed do emulador, Sprint 00.1)
  game/            # REGRAS DO JOGO (TypeScript puro, sem React)
    server.ts      # ÚNICO módulo que muta dados (server-only); transacional desde a 00.1
    validation.ts  # validação estrutural de GameAction (Sprint 00.1), pura e sem I/O
    economy.ts     # orçamento, ticks, índices de serviço, opinião, deriveState
    clock.ts       # relógio do jogo derivado de timestamp real
    time.ts        # modelo de tempo legado (ainda gravado, não lido) — O-03
    grid.ts        # terreno procedural e validação de posição
    roadAutoTile.ts, traffic.ts, utilityNetwork.ts, citizens.ts
    buildings.ts   # catálogo de 42 tipos; constants.ts (GRID_SIZE 32, STARTING_MONEY 5000)
    performance/   # utilitários de desempenho da cena (não cobertos)
services/game/     # GameService (interface) → apiGameService (HTTP)
types/             # city.ts, game.ts, auth.ts — contratos compartilhados cliente/servidor
docs/              # planejamento (PROMPT_MESTRE, ROADMAP, sprints/) + docs técnicos (Sprint 00)
tests/             # Sprint 00 — ver docs/TESTES.md
```

## 3. Camadas e responsabilidades

```mermaid
flowchart LR
  subgraph Navegador
    UI[Páginas app/*<br/>HUD, Gabinete] --> Ctx[hooks/useGame<br/>hooks/useAuth]
    Scene[components/game/CityScene<br/>React Three Fiber] --> Ctx
    Ctx --> Svc[services/game/apiGameService]
    Svc --> Client[lib/api/client.ts<br/>Bearer ID token]
    Ctx -. leitura .-> Pure[lib/game puro<br/>clock, traffic, roadAutoTile,<br/>utilityNetwork, buildings]
  end
  subgraph Servidor Next
    Routes[app/api/*/route.ts] --> Admin[lib/firebase/admin.ts<br/>verifyBearer]
    Routes --> Server[lib/game/server.ts<br/>getOrCreateCity / performAction]
    Server --> Pure2[lib/game puro<br/>economy, grid, citizens, ...]
  end
  Client -- HTTPS JSON --> Routes
  Admin --> Auth[(Firebase Auth)]
  Server --> FS[(Firestore<br/>cities/uid, users/uid)]
```

- **Servidor autoritativo** ✅: toda mutação passa por `performAction`/`getOrCreateCity` em `lib/game/server.ts`. O cliente envia *intenções* (`GameAction`) e recebe o estado completo recalculado.
- **Lógica pura compartilhada** ✅: `lib/game/*` (exceto `server.ts`) não depende de React nem de Firebase e é usada nos dois lados (o cliente usa `clock`, `traffic`, `roadAutoTile`, `utilityNetwork` para visualização e spawn local).
- **Fronteira cliente/servidor**: `server.ts` e `lib/firebase/admin.ts` importam `server-only`. As credenciais Admin (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) só existem no servidor; o cliente usa `NEXT_PUBLIC_FIREBASE_*`.

## 4. Fluxo de uma ação

```mermaid
sequenceDiagram
  participant U as Jogador
  participant G as useGame (cliente)
  participant R as POST /api/cities/me/actions
  participant S as performAction (server.ts)
  participant F as Firestore
  U->>G: clique (ex.: construir casa)
  G->>R: {type:"BUILD", buildingType, x, z, rotation} + Bearer
  R->>R: verifyBearer → uid (401 se inválido)
  R->>R: JSON + validateGameAction (400 se inválido, sem tocar no Firestore)
  R->>S: performAction(user, action)
  S->>F: runTransaction → tx.get cities/{uid} (404 se não existe)
  S->>S: reconcilia tempo (ticks de orçamento, estágio, desgaste*) e valida a regra
  alt regra violada
    S-->>R: {success:false, message} (HTTP 200)
  else ok
    S->>F: tx.update(campos acumulados) — commit atômico; conflito → reexecuta
    S-->>R: {success:true, state}
  end
  R-->>G: JSON
  G-->>U: atualiza estado / toast
```

\* O desgaste das vias é aplicado só no GET (`getOrCreateCity`), não nas ações 🐞 KD-06.

Pontos importantes do fluxo atual:
- **Transação por requisição** (Sprint 00.1, KD-05 corrigido): leituras primeiro, escritas acumuladas em `PendingCityWrites` e aplicadas num único `tx.update`. A função é pura em relação ao mundo externo (sem efeitos antes do commit) e relê o relógio a cada tentativa, então a reexecução automática do Firestore não duplica cobrança, construção nem tick. Antes: leitura-modificação-escrita sem transação.
- **Validação na borda** (Sprint 00.1): `lib/game/validation.ts` rejeita payload malformado com 400 antes de abrir a transação; corpo não-JSON → 400; cidade inexistente → 404 (KD-07, 08, 09, 10, 11, 18 corrigidos). Regras de jogo continuam com **HTTP 200 e `success:false`**; só erro inesperado ou contenção esgotada vira 500.
- O segmento `:cityId` da URL é ignorado; a cidade é sempre `cities/{uid}` do token (O-07).

## 5. Estado e renderização no cliente

- `lib/firebase/auth.ts` (Sprint 00.1): todo acesso ao Auth passa por `authFor(app)`, que conecta ao Auth Emulator **apenas** com `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` local e projeto `demo-*` (P-03); sem a variável, idêntico à baseline. `lib/firebase/admin.ts` aplica a mesma guarda no servidor (fail-closed → 401). Ver `docs/API_E_SEGURANCA.md` §9.
- `hooks/useAuth.tsx`: sessão via Firebase (`subscribeToAuth`) ou, se `NEXT_PUBLIC_FIREBASE_*` não estiver configurado, **convidado local** salvo em `localStorage` (`polycity:guest`). Nesse modo não há ID token e as rotas `/api` respondem 401 (comportamento usado pelo smoke E2E).
- `app/game/page.tsx`: chama `apiGameService.getCity()`; **qualquer erro** abre o `CityCreationModal` 🐞 KD-13 (o correto seria só `404 CITY_NOT_CREATED`).
- `hooks/useGame.tsx` (1038 linhas): guarda `city`/`state` autoritativos, expõe ações (`build`, `demolish`, `updatePolicy`, …) e roda um `setInterval` de 1 s que recalcula o estágio dia/noite com `createGameClock` e envia `SYNC_TIME_STAGE` quando ele muda.
- `components/game/CityScene.tsx`: cena R3F; usa `createRoadSet` para auto-tiling e um `TrafficSystem` com spawn local a partir de `findVacantConnectedHouses` 🐞 KD-03.
- `components/mayor/MayorPanel.tsx`: recalcula no cliente uma **previsão** de arrecadação que diverge do servidor 🐞 KD-02.

## 6. Dependências externas e riscos de arquitetura

| Item | Situação | Risco / referência |
|---|---|---|
| Firestore sem `firestore.rules` versionado | ✅ `firestore.rules` idêntico às regras de produção (deny-all; RUL-07); P-04 encerrada; acesso só via backend (Admin SDK). Execução no emulador pendente | `docs/API_E_SEGURANCA.md` §5 |
| Sem transações | ✅ corrigido na 00.1 (KD-05, KD-17) | Concorrência provada com Firestore em memória; confirmação no Firestore real depende do emulador (Java) |
| `ignoreBuildErrors: true` | ✅ removido (P-02, validação final da 00.1) | O build reprova erros de tipo (sonda: exit 1) |
| Script `lint` sem ESLint | ✅ corrigido na 00.1 (KD-16) | `pnpm lint` 0 problemas |
| Google Fonts no build | Observação O-12 | Build exige rede; `pnpm build:offline` para ambientes isolados |
| Dois lockfiles (`pnpm-lock.yaml`, `package-lock.json`) | Observação O-14 | pnpm é o gerenciador vigente (há `pnpm.overrides`); ambos foram sincronizados |
| Cena 3D sem testes automatizados | Limitação | WebGL não é testado em jsdom; validação manual (`docs/TESTES.md`) |
| `tsconfig.tsbuildinfo` e `next-env.d.ts` versionados | Observação O-13 | `next build` os reescreve; reverter antes de commitar |

📋 Planejado (não implementado): relevo, bancos, eleições, serviços operacionais etc. — ver `docs/ROADMAP.md`. Nada disso existe no código atual além de tipos/catálogo citados no ROADMAP.

## 7. Arquitetura-alvo — expansões propostas (📋 não implementadas)

Registro da retificação da Sprint 01 (2026-12-14). Nada desta seção existe no código. Ela serve para que as sprints atuais não fechem portas para as propostas listadas em `docs/ROADMAP.md` → "Propostas de expansão futura" e para as diretrizes de tributação.

- **Tributação:** os limites ficam numa fonte única (`TAX_RATE_LIMITS`/`clampTaxRate` em `lib/game/balance.ts`), já usada por servidor, validação e Gabinete. Reações a impostos (descontentamento, sonegação, emigração, greves, revoltas) devem entrar como regras de simulação **no servidor**, alimentadas pelo orçamento discriminado (`computeBudget`, bases efetivas) e pelo custo de vida do cidadão (`computeCitizenFinances`), nunca como teto de alíquota.
- **Cidadão como entidade:** o modo cidadão, o controle individual, as necessidades, a propriedade privada, a mobília e o interior das casas exigem dados por cidadão (renda disponível, bens, necessidades, traços) persistidos de forma escalável. Hoje `citizens` fica no documento da cidade. Provavelmente será preciso uma subcoleção, com a mesma regra atual: escrita só pelo backend (Admin SDK) e regras deny-all mantidas.
- **Governança:** crime, corrupção, polícia/judiciário, regimes políticos, mudanças de governo, crises institucionais e revoltas dependem de opinião/identidade (Sprint 13) e eleições (Sprint 15). O estado de governo (regime, legitimidade, estabilidade) deve ser um campo explícito da cidade, migrado como em `migratePolicy`.
- **Modo de jogo:** a UI atual (`MayorPanel`, HUD, cena) é o "modo prefeito". Um "modo cidadão" exigiria rotas/cena separadas reaproveitando o mesmo contrato de ações do servidor (`POST /api/game/action`).

