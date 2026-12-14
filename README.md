# PolyCity

Simulador de cidade 3D no navegador (Next.js + React Three Fiber), com estado autoritativo no servidor (rotas `/api` + Firebase Admin/Firestore). Baseline atual: **0.6.0.2**.

## Documentação

| Documento | Conteúdo |
|---|---|
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Stack, camadas, fluxo de ações, fronteira cliente/servidor, riscos |
| [docs/MODELO_DE_DADOS.md](docs/MODELO_DE_DADOS.md) | Coleções, tipos, defaults, migrações e limites |
| [docs/SIMULACAO.md](docs/SIMULACAO.md) | Fórmulas atuais de tempo, economia, redes, cidadãos e vias |
| [docs/API_E_SEGURANCA.md](docs/API_E_SEGURANCA.md) | Rotas, autenticação, validação, concorrência e riscos |
| [docs/TESTES.md](docs/TESTES.md) | Estratégia, comandos, fixtures, emulador, E2E, gate das sprints |
| [docs/BASELINE_0.6.0.2.md](docs/BASELINE_0.6.0.2.md) | Medição da baseline, defeitos conhecidos (KD) e observações |
| [docs/MATRIZ_DE_TESTES.md](docs/MATRIZ_DE_TESTES.md) | Matriz caso a caso com resultado real (gerada) |
| [docs/PROGRESSO.md](docs/PROGRESSO.md) · [docs/CHANGELOG.md](docs/CHANGELOG.md) | Status das sprints e histórico |
| [docs/ROADMAP.md](docs/ROADMAP.md) · [docs/PROMPT_MESTRE.md](docs/PROMPT_MESTRE.md) · [docs/sprints/](docs/sprints/) | Planejamento (não descreve código pronto) |
| [docs/ROTEIRO_VALIDACAO_MANUAL.md](docs/ROTEIRO_VALIDACAO_MANUAL.md) | Roteiro consolidado de validação manual das Sprints 00, 00.1 e 01 |
| [docs/VISAO_PRODUTO.md](docs/VISAO_PRODUTO.md) · [docs/GAME_DESIGN_DOCUMENT.md](docs/GAME_DESIGN_DOCUMENT.md) | Visão do simulador de sociedade e game design (📋 planejamento) |
| [docs/ARQUITETURA_ALVO.md](docs/ARQUITETURA_ALVO.md) · [docs/PLANO_ESCALABILIDADE.md](docs/PLANO_ESCALABILIDADE.md) | Arquitetura-alvo (domínios, motor, Supabase/PostgreSQL, segurança) e escalabilidade (📋) |
| [docs/SIMULACAO_INDIVIDUAL.md](docs/SIMULACAO_INDIVIDUAL.md) · [docs/ECONOMIA_PRIVADA.md](docs/ECONOMIA_PRIVADA.md) · [docs/CRIME_E_JUSTICA.md](docs/CRIME_E_JUSTICA.md) · [docs/GOVERNANCA_E_REGIMES.md](docs/GOVERNANCA_E_REGIMES.md) | Sistemas planejados das versões 0.9.0–0.11.0 (📋) |
| [docs/EXPANSAO_TERRITORIAL.md](docs/EXPANSAO_TERRITORIAL.md) · [docs/CHUNK_STREAMING.md](docs/CHUNK_STREAMING.md) · [docs/RENDERIZACAO_E_LOD.md](docs/RENDERIZACAO_E_LOD.md) · [docs/PIPELINE_ASSETS.md](docs/PIPELINE_ASSETS.md) | Território, chunks, streaming, LOD e assets (📋) |
| [docs/sprints/SPRINT_00.1.md](docs/sprints/SPRINT_00.1.md) | Saneamento técnico: requisitos, conflitos C-1..C-11, registro do KD-15 por erro e resultado |

## Instalação local

Pré-requisitos: Node 22 e pnpm 9 (gerenciador vigente; `package-lock.json` é mantido sincronizado para quem usa npm).

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local   # preencha com um projeto Firebase de DESENVOLVIMENTO
pnpm dev                     # http://localhost:3000
```

Variáveis (somente nomes; nunca versione valores reais):

- Cliente: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`. Sem elas, o app entra em modo **convidado local** e as rotas `/api` respondem 401.
- Servidor (segredos): `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (com `\n` escapados), declarados vazios em `.env.example`.
- Supabase/PostgreSQL (📋 reservadas para a Sprint 00.3; **o código atual não usa**): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (cliente), `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `DIRECT_URL` (servidor). Ver `docs/sprints/SPRINT_00.3.md` §4.
- Seleção de persistência (📋 nome aprovado, implementado só na Sprint 00.3; **ainda não existe no código nem no `.env.example`**): `PERSISTENCE_BACKEND` = `firebase` | `postgresql`.
- Emulador (somente desenvolvimento/teste, projeto `demo-*`): `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` (cliente), `FIREBASE_AUTH_EMULATOR_HOST` e `FIRESTORE_EMULATOR_HOST` (servidor). Com projeto não-demo ou host remoto, a aplicação **recusa** iniciar o Auth (fail-closed). Ver [docs/API_E_SEGURANCA.md](docs/API_E_SEGURANCA.md) §9.

## Testes

```bash
pnpm test              # unit + integração + regressões pendentes (KD-xx com it.fails)
pnpm test:coverage     # cobertura em coverage/
pnpm typecheck         # 0 erros desde a Sprint 00.1
pnpm lint              # ESLint 9 (0 problemas)
pnpm test:e2e          # Playwright (requer: pnpm exec playwright install --with-deps chromium)
pnpm test:emulator:auth  # Auth Emulator real, projeto demo-polycity (sem Java)
pnpm test:emulator     # Firebase Emulator completo, projeto demo-polycity (requer Java 21)
pnpm test:ci           # gate completo; sai ≠ 0 se qualquer etapa falhar
```

Detalhes, pré-requisitos e o protocolo das regressões pendentes estão em [docs/TESTES.md](docs/TESTES.md). Roteiro de validação local em Windows (emulador, regras, concorrência, E2E completo e WebKit, só com `demo-polycity`): [docs/VALIDACAO_LOCAL.md](docs/VALIDACAO_LOCAL.md). Na baseline, `typecheck` e `lint` falhavam (KD-15, KD-16); a Sprint 00.1 corrigiu os dois e `pnpm test:ci` aprova.

## Build

```bash
pnpm build             # requer acesso a fonts.googleapis.com
pnpm build:offline     # ambientes sem rede para Google Fonts (CI isolado)
pnpm start
```

`next build` reescreve `next-env.d.ts` e `tsconfig.tsbuildinfo`, que são versionados. Reverta-os antes de commitar se não houver mudança intencional.
