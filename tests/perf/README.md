# tests/perf — ferramentas de diagnóstico de desempenho

Ferramentas criadas na **investigação de desempenho da baseline** (ver
`docs/DIAGNOSTICO_DESEMPENHO.md`). Elas **não fazem parte** de `pnpm test` nem
do CI: os globs de `vitest.config.mts` só incluem `*.test.ts(x)`, e estes
arquivos usam `*.perf.ts` com uma configuração própria
(`tests/perf/vitest.perf.config.ts`). Não usam Firebase real: a API roda sobre
o mesmo `fakeDb` dos testes de integração (`tests/support`).

| Arquivo | O que faz |
|---|---|
| `scenario.ts` | Gera cidades sintéticas determinísticas **S / M / L** (213 / 621 / 1.647 construções): malha viária com redes de energia e esgoto, quarteirões 3x3 com parque, 5 residências e 3 locais de trabalho. |
| `api-harness.perf.ts` | Sobe as **rotas reais** (`/api/profile`, `GET /api/cities/:id`, `POST /api/cities/:id/actions`) como servidor HTTP em `127.0.0.1:PERF_API_PORT`, com a cidade do cenário semeada e ~60% das casas ocupadas por ações `OCCUPY` reais. Registra cada requisição (ms, bytes, ação) em JSONL. |
| `derive.bench.perf.ts` | Microbenchmark em Node do que o cliente recalcula a cada resposta da API (rotas de tráfego, `applyOccupancy`, `JSON.parse`...) para S/M/L. |
| `measure.mjs` | Mede o jogo de **produção** (`next start`) num Chromium real via Playwright, com `/api` redirecionado ao harness: intervalo entre quadros, Long Tasks, compilação de shaders, commits do React por renderer, respostas da API, heap, perfil de CPU (geral e só nas pausas) e censo da cena three.js (malhas, geometrias, materiais, luzes, draw calls). |

## Como reproduzir

Pré-requisitos: dependências instaladas e um build de produção
(`node scripts/build-offline.mjs` funciona sem acesso ao Google Fonts).

```bash
# 1) API real com a cidade M, relógio às 17:10 (atravessa o anoitecer às 18:00)
PERF_SIZE=M PERF_GAME_MINUTE=1030 PERF_DURATION_S=400 PERF_API_PORT=3290 \
  pnpm exec vitest run --config tests/perf/vitest.perf.config.ts api-harness &

# 2) jogo de produção
pnpm exec next start -H 127.0.0.1 -p 3100 &

# 3) medição (aguarde a linha {"kind":"ready"} em /tmp/perf-api.jsonl)
PERF_LABEL=m-dusk PERF_DURATION_S=100 PERF_NULL_DRAW=1 node tests/perf/measure.mjs
#   -> /tmp/perf-m-dusk.json

# microbenchmark do cliente (S, M e L)
pnpm exec vitest run --config tests/perf/vitest.perf.config.ts derive.bench
```

Variáveis do `measure.mjs`: `PERF_BASE_URL` (padrão `http://127.0.0.1:3100`),
`PERF_API_URL` (`http://127.0.0.1:3290`), `PERF_DURATION_S`, `PERF_WARMUP_S`,
`PERF_VIEWPORT` (`1280x720`), `PERF_CHROMIUM` (executável alternativo),
`PERF_NULL_DRAW=1`.

Variáveis do harness: `PERF_SIZE` (`S`/`M`/`L`), `PERF_GAME_MINUTE` (minuto do
dia no início; 1080 = 18:00), `PERF_OCCUPIED` (0.6), `PERF_DURATION_S`,
`PERF_API_PORT`, `PERF_API_LOG`.

## Limites conhecidos

- Em máquinas sem GPU o Chromium usa **SwiftShader** (rasterização por
  software), que domina o tempo de quadro. `PERF_NULL_DRAW=1` transforma só as
  chamadas `draw*` em no-op para medir o custo de **CPU** (React, three.js,
  compilação de shaders). As chamadas continuam sendo contadas. Os valores
  absolutos de FPS **não** representam uma GPU real; compare execuções entre si.
- O `fakeDb` é em memória: a latência medida da API é só CPU do servidor, sem
  rede nem Firestore.
- O censo da cena acessa o store do react-three-fiber pelo gancho
  `__REACT_DEVTOOLS_GLOBAL_HOOK__`; se a extensão React DevTools estiver ativa
  num navegador comum, o gancho é dela.
