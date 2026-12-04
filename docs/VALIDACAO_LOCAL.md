# Validação local (Windows / PowerShell) — PolyCity

Roteiro para o **proprietário** executar, numa máquina Windows, as validações que
não puderam rodar no sandbox das Sprints 00/00.1:

- Firestore Emulator (exige Java);
- testes de regras de segurança no emulador;
- concorrência com transações reais;
- E2E completo (E2E-10);
- Playwright WebKit.

Criado na validação final da Sprint 00.1. Os resultados esperados abaixo vêm das
execuções feitas no sandbox. Onde nada foi executado, isso está escrito como
**não executado**.

> **Garantia de isolamento.** Todo este roteiro usa **apenas** infraestrutura local:
> Firebase Emulator Suite em `127.0.0.1` e o projeto **`demo-polycity`**. Projetos
> `demo-*` não existem no Google Cloud, então nenhuma chamada alcança dados reais.
> Nenhum passo exige `firebase login`, credenciais, service account ou deploy.
> **Não execute** `firebase deploy`, `firebase use <projeto-real>` nem defina
> variáveis de produção durante este roteiro.

---

## 1. Dependências e versões compatíveis

| Ferramenta | Versão | Motivo |
|---|---|---|
| Windows | 10 22H2+ ou 11, PowerShell 5.1+ (recomendado PowerShell 7) | — |
| Git | 2.40+ | checkout do branch |
| Node.js | **22 LTS** (validado: 22.22.3); 20 LTS também atende | Next 16.3, Vitest 5.1, firebase-tools 15.38.1 (`node >=20`) |
| pnpm | **9.15.9** (mesma major do lockfile; CI usa pnpm 9) | gerenciador primário; `--frozen-lockfile` |
| Java (JDK) | **Temurin 21** (mínimo 21) | firebase-tools 15.38.1 recusa Java < 21 (`MIN_SUPPORTED_JAVA_MAJOR_VERSION = 21`) |
| firebase-tools | **15.38.1** (fixado nos scripts via `pnpm dlx`) | Firestore Emulator v1.22.0 e Auth Emulator |
| Playwright | 1.65.2 (devDependency; browsers instalados à parte) | Chromium e WebKit |

Não é preciso instalar o firebase-tools globalmente: os scripts usam
`pnpm dlx firebase-tools@15.38.1`.

## 2. Instalação (PowerShell)

Abra o PowerShell **como usuário comum**. Use administrador só se o winget pedir.

```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id EclipseAdoptium.Temurin.21.JDK -e

# Feche e reabra o PowerShell para atualizar o PATH. Depois:
npm install -g pnpm@9.15.9
```

Se o PowerShell bloquear `pnpm.ps1` com "execução de scripts desabilitada":

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Recomendado em Windows (caminhos longos de `node_modules`):

```powershell
git config --global core.longpaths true
```

## 3. Verificação das versões

```powershell
git --version                                   # 2.40+
node -v                                         # v22.x (ou v20.x)
pnpm -v                                         # 9.15.9
java -version                                   # deve conter: version "21
pnpm dlx firebase-tools@15.38.1 --version       # 15.38.1
```

Se `java -version` mostrar uma versão menor que 21 ou não for encontrado, veja o §10.

## 4. Código e dependências do projeto

```powershell
git clone https://github.com/enricomalta/PolyCity.git
cd PolyCity
git checkout newArena                           # branch oficial de desenvolvimento
git log -1 --oneline                            # confira o hash informado no relatório
pnpm install --frozen-lockfile
```

`--frozen-lockfile` garante as mesmas versões do lockfile. Se o comando falhar por
divergência, **não** rode `pnpm install` sem a flag: registre o erro.

Se o repositório já estiver clonado: `git fetch origin` seguido de
`git checkout newArena` e `git pull`.

## 5. Guarda contra produção (executar SEMPRE antes dos testes)

### 5.1 Limpar variáveis da sessão

Execute no PowerShell da sessão de testes. Vale só para esta janela.

```powershell
$vars = 'GOOGLE_APPLICATION_CREDENTIALS','FIREBASE_PROJECT_ID','FIREBASE_CLIENT_EMAIL',
        'FIREBASE_PRIVATE_KEY','GCLOUD_PROJECT','GOOGLE_CLOUD_PROJECT',
        'FIREBASE_AUTH_EMULATOR_HOST','FIRESTORE_EMULATOR_HOST',
        'NEXT_PUBLIC_FIREBASE_API_KEY','NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
        'NEXT_PUBLIC_FIREBASE_PROJECT_ID','NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
        'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID','NEXT_PUBLIC_FIREBASE_APP_ID',
        'NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST','E2E_FIREBASE_EMULATOR','E2E_BASE_URL'
foreach ($v in $vars) { Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
Get-ChildItem Env: | Where-Object Name -Match 'FIREBASE|GCLOUD|GOOGLE_' # deve sair vazio
```

### 5.2 Afastar arquivos `.env` reais

O Next carrega `.env`, `.env.local` e `.env.production*` automaticamente. Renomeie
esses arquivos durante a validação e restaure no final. O `.env.example` pode ficar.

```powershell
Get-ChildItem -Force -Filter '.env*' | Where-Object Name -ne '.env.example' |
  ForEach-Object { Rename-Item $_.FullName ($_.Name + '.validacao-bak') }
# Ao final do roteiro:
# Get-ChildItem -Force -Filter '*.validacao-bak' | ForEach-Object { Rename-Item $_.FullName ($_.Name -replace '\.validacao-bak$','') }
```

### 5.3 Guardas automáticas (falham fechado)

Mesmo que algo escape do §5.1/§5.2, o código recusa rodar fora do emulador:

| Guarda | Onde | Condição para abortar |
|---|---|---|
| Suíte `emulator` | `tests/support/setup.emulator.ts` | projeto ≠ `demo-*`; hosts não locais; `GOOGLE_APPLICATION_CREDENTIALS` definido |
| Ponte de emulador (cliente e servidor) | `lib/firebase/emulator.ts` | variável de emulador com host não local ou projeto ≠ `demo-*` → `EmulatorGuardError` |
| Playwright | `playwright.config.ts` | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (ambiente ou `.env*`) ≠ `demo-*` |
| Scripts | `package.json` | `--project demo-polycity` fixo em `test:emulator` e `test:emulator:auth` |

Verificação opcional da guarda. **Deve falhar** com `[emulator] projectId "" não é demo-*`:

```powershell
pnpm exec vitest run --project emulator
```

## 6. Configuração do emulador

`firebase.json` (versionado):

| Serviço | Host | Porta |
|---|---|---|
| Auth Emulator | 127.0.0.1 | 9099 |
| Firestore Emulator | 127.0.0.1 | 8080 (regras: `firestore.rules`) |
| Emulator UI | desabilitada | — |

`singleProjectMode: true`. Não há `.firebaserc`; o projeto vem sempre de
`--project demo-polycity`.

Confirme que as portas estão livres. Este comando deve sair vazio:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 8080,9099,3100 -ErrorAction SilentlyContinue
```

Na **primeira** execução, o firebase-tools baixa o jar do Firestore Emulator
(`cloud-firestore-emulator-v1.22.0.jar`, de `storage.googleapis.com`) para
`%USERPROFILE%\.cache\firebase\emulators`. Esse download precisa de internet
uma única vez. Ele não acessa nenhum projeto.

### Variáveis de ambiente (somente nomes; nenhum valor é segredo)

| Variável | Quem define | Valor no modo local |
|---|---|---|
| `FIRESTORE_EMULATOR_HOST` | `emulators:exec` (automático) | `127.0.0.1:8080` |
| `FIREBASE_AUTH_EMULATOR_HOST` | `emulators:exec` (automático) | `127.0.0.1:9099` |
| `GCLOUD_PROJECT` | `emulators:exec` (automático) | `demo-polycity` |
| `FIREBASE_PROJECT_ID` | você, só no E2E-10 (§8.3) | `demo-polycity` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | você, só no E2E-10 | `demo-polycity` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | você, só no E2E-10 | `demo-api-key` (fictício; o emulador não valida) |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | você, só no E2E-10 | `demo-polycity.firebaseapp.com` |
| `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` | você, só no E2E-10 | `127.0.0.1:9099` |
| `E2E_FIREBASE_EMULATOR` | você, só no E2E-10 | `1` (sem ela o E2E-10 é pulado com motivo) |
| `CI_GATE_BUILD` | você, opcional | `offline` (build sem Google Fonts) |

No modo emulador, o Admin SDK **não usa** credenciais (`lib/firebase/admin.ts`).
`FIREBASE_CLIENT_EMAIL` e `FIREBASE_PRIVATE_KEY` **não** devem ser definidos. A
suíte `emulator` gera em memória um par RSA descartável, que não dá acesso a nada.

## 7. Gate básico (sem emulador)

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm test:coverage
pnpm build                     # build convencional (precisa de internet p/ Google Fonts)
pnpm build:offline             # alternativa sem rede (fontes mockadas)
$env:CI_GATE_BUILD = 'offline'; pnpm test:ci; Remove-Item Env:CI_GATE_BUILD
pnpm test:ci                   # gate com o build convencional
pnpm test:matrix               # regenera docs/MATRIZ_DE_TESTES.md
pnpm test:runner-canary        # prova que o runner falha diante de assertiva errada
```

| Comando | Esperado (medido no sandbox, Linux, validação final 00.1) |
|---|---|
| `pnpm typecheck` | exit 0 |
| `pnpm lint` | exit 0, 0 problemas |
| `pnpm test` | 26 arquivos; **324 aprovados + 9 expected fail = 333**; exit 0 |
| `pnpm test:coverage` | 23 arquivos, 315/315; linhas 39,79%, branches 37,48% |
| `pnpm build:offline` | exit 0; inclui "Running TypeScript … Finished" (P-02: o build valida tipos) |
| `pnpm build` | **não executado** no sandbox (Google Fonts bloqueado). Esperado: exit 0 com rede |
| `CI_GATE_BUILD=offline pnpm test:ci` | `[ci-gate] APROVADO` (5 etapas PASS) |
| `pnpm test:matrix` | 333 casos; exit 0 |

> Os scripts `test:ci`, `build:offline`, `test:matrix` e `test:runner-canary`
> iniciam `pnpm` com `shell` no Windows (ajuste da validação final 00.1). Eles
> **nunca foram executados em Windows**: registre o resultado.
>
> As linhas que começam com `$env:` são a forma PowerShell de `VAR=valor comando`.

## 8. Emulador e E2E

### 8.1 Auth Emulator (sem Java)

```powershell
pnpm test:emulator:auth
```

Esperado: **4 aprovados** (AEM-01..04): SDK cliente real → ponte
`connectAuthEmulator` → rotas reais → `verifyIdToken` do Admin SDK. O Firestore
fica em memória. **Executado no sandbox: 4/4.**

### 8.2 Firestore Emulator: persistência, regras de segurança e concorrência (Java 21)

```powershell
pnpm test:emulator
```

Sobe Auth + Firestore (`demo-polycity`) e roda `tests/emulator/api-firestore.test.ts`:

| IDs | O que prova | Esperado |
|---|---|---|
| EMU-01..04 | persistência real pela API, isolamento entre usuários, recarga | aprovados |
| EMU-05..12 | **regras de segurança** (deny-all de produção): cliente comum (anônimo e autenticado) recebe 403 ao ler, criar, alterar, apagar ou listar; dono não grava `money` nem `isRenamed`; a API (Admin SDK) continua funcionando | aprovados (403 em todas as tentativas diretas) |
| EMU-13..16 | **concorrência com transações reais** (KD-05/KD-17): BUILD paralelo em tiles distintos persiste os dois; BUILD paralelo no mesmo tile aceita só um; DEMOLISH paralelo reembolsa uma vez; renomeação paralela de perfil → 200 + 409 | aprovados |

Total esperado: **16 testes**. **Não executado no sandbox** (sem Java):
este é o primeiro resultado real. EMU-13..16 foram ensaiados contra o Firestore em
memória (4/4), o que não substitui o emulador.

Filtros úteis:

```powershell
pnpm dlx firebase-tools@15.38.1 emulators:exec --project demo-polycity --only auth,firestore "vitest run --project emulator -t regras"
pnpm dlx firebase-tools@15.38.1 emulators:exec --project demo-polycity --only auth,firestore "vitest run --project emulator -t concorr"
```

Os testes **estáticos** das regras (RUL-01..07, em `pnpm test`) já rodam sem
emulador. RUL-07 garante que `firestore.rules` continua idêntico às regras de
produção (deny-all). Controle de acesso é responsabilidade do backend
(`verifyBearer` + Admin SDK); o frontend não tem permissão direta. Ver
`docs/API_E_SEGURANCA.md`.

### 8.3 E2E completo com emulador (E2E-10, Chromium)

O E2E-10 cobre: convidado → criar cidade → HUD → Gabinete → alterar alíquota e
salvar → recarga preserva política e cidade.

As variáveis `NEXT_PUBLIC_*` são embutidas no **build**. Por isso o servidor do
Playwright (`pnpm build` + `next start` na porta 3100) precisa ser iniciado com
elas. Confirme antes que a porta 3100 está livre (§6), senão o Playwright
reaproveita um servidor sem emulador.

```powershell
pnpm exec playwright install chromium

$env:FIREBASE_PROJECT_ID = 'demo-polycity'
$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'demo-polycity'
$env:NEXT_PUBLIC_FIREBASE_API_KEY = 'demo-api-key'
$env:NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = 'demo-polycity.firebaseapp.com'
$env:NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
$env:E2E_FIREBASE_EMULATOR = '1'

pnpm dlx firebase-tools@15.38.1 emulators:exec --project demo-polycity --only auth,firestore "pnpm exec playwright test --project chromium-desktop full-flow"
```

Esperado: **E2E-10 aprovado (1 teste)**. **Não executado no sandbox.**

Notas:
- **Não** use `pnpm test:e2e:emulator` no Windows. O script usa a sintaxe POSIX
  `E2E_FIREBASE_EMULATOR=1 …`, que o `cmd.exe` não entende. O comando acima é o
  equivalente em PowerShell.
- Depois do E2E-10, limpe as variáveis (§5.1, ou feche a janela) e apague o build
  com configuração de emulador: `Remove-Item -Recurse -Force .next`.

### 8.4 E2E smoke (Chromium e WebKit)

```powershell
pnpm exec playwright install chromium webkit
pnpm test:e2e            # Chromium desktop + iPhone 12 Pro emulado (retrato/paisagem)
pnpm test:e2e:webkit     # WebKit (iPhone 12 Pro)
```

| Comando | Esperado |
|---|---|
| `pnpm test:e2e` | **12 aprovados, 3 pulados** (E2E-10 sem `E2E_FIREBASE_EMULATOR`). Executado no sandbox com Chromium local e build offline |
| `pnpm test:e2e:webkit` | **4 aprovados (E2E-01..04), 1 pulado (E2E-10)**. **Não executado** no sandbox (CDN de browsers bloqueado) |

O webServer padrão executa `pnpm build` (precisa de internet para Google Fonts).
Sem internet, use o build offline e o servidor já construído:

```powershell
pnpm build:offline
$env:E2E_WEB_SERVER_COMMAND = 'pnpm exec next start -H 127.0.0.1 -p 3100'
pnpm test:e2e:webkit
Remove-Item Env:E2E_WEB_SERVER_COMMAND
```

> **WebKit do Playwright ≠ Safari real.** O WebKit no Windows é a build do
> Playwright. A validação em Safari/iOS real continua pendente e deve ser feita
> manualmente num iPhone (roteiro manual em `docs/BASELINE_0.6.0.2.md` §9.6).

### 8.5 Jogo manual no emulador (roteiro manual §9.6, passo 5)

Use para validar à mão: construção, demolição, concorrência em duas abas, Gabinete,
perfil e Inspector de tile. Nenhum projeto real é usado.

**Janela 1** (deixe aberta):

```powershell
pnpm dlx firebase-tools@15.38.1 emulators:start --project demo-polycity --only auth,firestore
```

**Janela 2.** Execute primeiro o §5. Ao contrário do `emulators:exec`, o
`emulators:start` não define variáveis em outras janelas, então defina-as aqui:

```powershell
$env:FIREBASE_PROJECT_ID = 'demo-polycity'
$env:FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'demo-polycity'
$env:NEXT_PUBLIC_FIREBASE_API_KEY = 'demo-api-key'
$env:NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = 'demo-polycity.firebaseapp.com'
$env:NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
pnpm dev
```

Abra `http://localhost:3000`. Os dados ficam só na memória do emulador e somem ao
fechar a janela 1. **Não executado no sandbox.**

Roteiro sugerido (detalhado em `docs/BASELINE_0.6.0.2.md` §9.6, passo 5):

1. JOGAR como convidado → criar cidade → HUD com $5.000 e "Dia 1 07:00".
2. Construir via, casa, usina e caixa d'água. Demolir uma construção e conferir o
   reembolso de 25% do custo.
3. Duas abas na mesma cidade: construir em tiles diferentes quase ao mesmo tempo e
   recarregar. As duas construções e os dois débitos devem existir.
4. Gabinete: alterar a alíquota, "Salvar políticas", recarregar → valor mantido.
5. Perfil: renomear uma vez (aceito) e de novo (recusado).
6. Inspector de tile: selecionar várias vezes, sem "Rendered more hooks" no console
   (F12).
7. Mobile: DevTools (F12 → modo dispositivo) com iPhone 12 Pro em retrato e
   paisagem. Safari real, se possível, registrado à parte.

Comportamentos **conhecidos** que não são regressão (KD abertos com sprint definida):

- **KD-02:** o Gabinete prevê arrecadação contando casas vagas.
- **KD-12:** o MOVE aceita água/rocha via API.
- **KD-13:** qualquer erro de carga abre a criação de cidade.
- **KD-19:** a mensagem do MOVE sai com caracteres corrompidos.

Lista completa em `docs/ROADMAP.md`.

### 8.6 Modo sem Firebase (só interface)

```powershell
pnpm dev
```

Sem nenhuma variável `NEXT_PUBLIC_FIREBASE_*`, o app entra em sessão de convidado
**local**. Landing, login, navegação e layout funcionam, mas as rotas `/api` exigem
token, então criar e carregar cidade falha. O modal de criação reaparece (KD-13). Use
este modo só para inspecionar a interface. A validação de jogabilidade usa o §8.5.

## 9. Sequência completa e registro

Execute nesta ordem numa janela nova, depois do §5:

```powershell
pnpm install --frozen-lockfile
pnpm typecheck; pnpm lint; pnpm test; pnpm test:coverage
pnpm build
$env:CI_GATE_BUILD = 'offline'; pnpm test:ci; Remove-Item Env:CI_GATE_BUILD
pnpm test:emulator:auth
pnpm test:emulator
pnpm exec playwright install chromium webkit
pnpm test:e2e
pnpm test:e2e:webkit
# E2E-10: bloco do §8.3. Depois: Remove-Item -Recurse -Force .next
pnpm test:matrix
git status --short   # tsconfig.tsbuildinfo / next-env.d.ts podem mudar; reverta com git checkout -- <arquivo>
```

Para registrar um resultado (código de saída e resumo):

```powershell
pnpm test:emulator *> emulator.log; "exit=$LASTEXITCODE"; Select-String -Path emulator.log -Pattern 'Tests '
```

| Etapa | Esperado | Resultado no Windows (preencher) |
|---|---|---|
| typecheck / lint | 0 / 0 | |
| `pnpm test` | 324 + 9 expected fail = 333 | |
| `pnpm build` | exit 0 | |
| gate offline | APROVADO | |
| `test:emulator:auth` | 4/4 | |
| `test:emulator` | 16/16 (EMU-01..16) | |
| `test:e2e` | 12 aprovados / 3 pulados | |
| `test:e2e:webkit` | 4 aprovados / 1 pulado | |
| E2E-10 | 1 aprovado | |
| Jogo manual no emulador (§8.5) | roteiro sem erros fora dos KD conhecidos | |

Qualquer resultado diferente deve ser registrado como **falha**, com o log, sem
alterar testes ou expectativas. Se um teste `it.fails` (regressão pendente) passar a
falhar, um defeito KD foi corrigido sem promoção. Veja `docs/TESTES.md`.

### 9.1 Resultado real no CI (GitHub Actions, Linux)

O workflow `.github/workflows/ci.yml` roda a cada push. O primeiro resultado real
das verificações que o sandbox não consegue executar veio do CI:

| Job (run `47436870777`, commit `7749829`) | Comando | Conclusão |
|---|---|---|
| Typecheck | `pnpm typecheck` | aprovado |
| Lint | `pnpm lint` | aprovado |
| Unit + integração + regressões pendentes | `pnpm test:coverage`, `test:regression`, `test:runner-canary` | aprovado |
| Build de produção | `pnpm build` (com rede, Google Fonts) | aprovado |
| Auth Emulator | `pnpm test:emulator:auth` | aprovado |
| Firebase Emulator (Java 21) | `pnpm test:emulator` (EMU-01..16) | aprovado |
| E2E smoke Chromium | `pnpm test:e2e` | aprovado |
| E2E smoke WebKit | `pnpm test:e2e:webkit` | aprovado |
| Agregador `ci-ok` | todos os anteriores | aprovado |

Limitações:
- Os logs dos jobs não puderam ser lidos do sandbox (armazenamento do GitHub
  bloqueado), então as **contagens** (por exemplo, 16/16 no emulador) não foram
  conferidas. Abra o run no GitHub (aba Actions) para ver os números.
- O CI roda em Linux. **O Windows continua sem execução registrada**: a tabela do §9
  segue para preenchimento.
- O E2E-10 não roda no CI e continua pendente (§8.3).
- Num run (`47439282391`), o EMU-14 estourou o limite de 5 s por espera de lock no
  emulador. Desde então, o projeto `emulator` usa limite de 30 s, sem mudar
  asserções. Se ainda houver timeout no Windows, registre-o como falha, com o log.
- WebKit do Playwright ≠ Safari real.
- O jogo manual e o visual 3D são validação do proprietário.

## 10. Solução de problemas

| Sintoma | Causa provável | Ação |
|---|---|---|
| `Could not spawn 'java -version'` | Java fora do PATH | reabra o PowerShell; confirme `where.exe java`; defina `JAVA_HOME` para `C:\Program Files\Eclipse Adoptium\jdk-21…` e acrescente `%JAVA_HOME%\bin` ao PATH |
| `firebase-tools no longer supports Java version before 21` | JDK antigo primeiro no PATH | instale o Temurin 21 e coloque-o antes no PATH |
| `Port 8080 is not open` / `port taken` | porta ocupada (8080 é comum em proxies e Tomcat) | `Get-NetTCPConnection -LocalPort 8080` → encerre o processo; **não** altere `firebase.json` sem registrar |
| Download do jar falha / timeout | proxy corporativo ou firewall | libere `storage.googleapis.com` uma vez, ou configure `HTTPS_PROXY`; depois o jar fica em cache |
| `[emulator] projectId "…" não é demo-*` | rodou `vitest --project emulator` fora do `emulators:exec` | use `pnpm test:emulator` |
| `[emulator] GOOGLE_APPLICATION_CREDENTIALS definido` | credencial real no ambiente | §5.1 |
| `[e2e] Projeto Firebase não-demo detectado` | `.env*` real ou variável de produção | §5.2 / §5.1 |
| `EmulatorGuardError` no servidor Next | variável de emulador com projeto não-demo | confira `FIREBASE_PROJECT_ID=demo-polycity` (§8.3) |
| E2E-10 pulado | `E2E_FIREBASE_EMULATOR` ausente | §8.3 |
| E2E-10 falha no login de convidado | build sem `NEXT_PUBLIC_*` ou servidor antigo reaproveitado | porta 3100 livre; `Remove-Item -Recurse .next`; repita §8.3 |
| `Executable doesn't exist … webkit` | browser não instalado | `pnpm exec playwright install webkit` |
| `pnpm build` falha em `fonts.googleapis.com` | sem internet | `pnpm build:offline` / `CI_GATE_BUILD=offline` |
| `'E2E_FIREBASE_EMULATOR' não é reconhecido…` | script POSIX no `cmd.exe` | use o comando PowerShell do §8.3 |
| `pnpm.ps1 não pode ser carregado` | ExecutionPolicy | §2 |
| RUL-* falhando só no Windows | arquivo com CRLF (`core.autocrlf=true`) | os testes aceitam CRLF desde a validação final 00.1; se ainda falhar, registre o diff (`git diff --stat`) |
| Testes de tempo instáveis | máquina lenta ou antivírus varrendo `node_modules` | repita uma vez; se persistir, registre (não ajuste o teste) |

## 11. O que este roteiro NÃO faz

- Não publica regras (`firebase deploy --only firestore:rules` está **proibido**).
  As regras de produção são deny-all, e `firestore.rules` é idêntico a elas (RUL-07).
- Não acessa projeto Firebase real, não usa service account e não altera dados de
  produção.
- Não substitui o teste manual em Safari/iOS real nem a validação visual 3D.
