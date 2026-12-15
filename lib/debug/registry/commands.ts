import { BUILDING_LIST } from "@/lib/game/buildings"
import { GRID_SIZE } from "@/lib/game/constants"
import { PUBLIC_SERVICES, SERVICE_LABELS } from "@/lib/game/economy"
import type { ArgDef, CommandDef } from "../types"
import {
  PARAMETERS,
  SANDBOX_MAX_ADVANCE_MINUTES,
  SANDBOX_MAX_CITIZENS,
  SANDBOX_MAX_MANUAL_TICKS,
} from "./parameters"

// ---------------------------------------------------------------------------
// Registro de COMANDOS (Sprint 02.1) = ALLOWLIST do servidor.
//
// O servidor só executa ids deste registro que tenham handler implementado
// (lib/debug/server/engine.ts) e cujo módulo não esteja bloqueado. Os
// argumentos são validados pelo esquema abaixo (lib/debug/validation.ts) antes
// de qualquer leitura no banco. Não existe comando genérico de "editar campo".
// ---------------------------------------------------------------------------

const PROCESS_ARGS: readonly ArgDef[] = [
  { name: "processEconomy", label: "Processar economia (lançamentos do caixa)", type: "boolean", required: false, defaultValue: true },
  { name: "processWear", label: "Processar desgaste das vias", type: "boolean", required: false, defaultValue: true },
  { name: "processCitizens", label: "Processar rotina dos cidadãos (troca dia/noite)", type: "boolean", required: false, defaultValue: true },
]

const GRANULARITY: ArgDef = {
  name: "granularity",
  label: "Granularidade",
  type: "select",
  required: false,
  defaultValue: "single",
  options: [
    { value: "single", label: "Um único salto (reconciliação agregada)" },
    { value: "hour", label: "Passos de 1 hora de jogo" },
    { value: "day", label: "Passos de 1 dia de jogo" },
  ],
  help: "Passos reproduzem as trocas de dia/noite intermediárias; máximo de 4.000 passos por comando.",
}

const COORD = (name: "x" | "z"): ArgDef => ({ name, label: name.toUpperCase(), type: "integer", required: true, min: 0, max: GRID_SIZE - 1 })

const SPEED_OPTIONS = ["0.5", "1", "2", "5", "10", "30", "60"].map((value) => ({ value, label: `${value}×` }))

const TAX_KIND_OPTIONS = [
  { value: "income.LOW", label: "Renda — classe baixa" },
  { value: "income.MIDDLE", label: "Renda — classe média" },
  { value: "income.HIGH", label: "Renda — classe alta" },
  { value: "selective.consumption", label: "Seletivo — consumo" },
  { value: "selective.energy", label: "Seletivo — energia" },
  { value: "selective.water", label: "Seletivo — água" },
  { value: "selective.fuel", label: "Seletivo — combustível" },
]

const GOD_MODE_OPTIONS = [
  { value: "freeConstruction", label: "Construção gratuita" },
  { value: "unlimitedMoney", label: "Dinheiro ilimitado" },
  { value: "freezeWear", label: "Congelar desgaste das vias" },
  { value: "freezeCitizens", label: "Congelar rotina dos cidadãos" },
]

/** Regras suspensas por cada opção de God Mode (exibidas antes de ligar). */
export const GOD_MODE_RULES: Record<string, { rules: string[]; scope: string; end: string }> = {
  freeConstruction: {
    rules: ["Custo de construção não é cobrado", "Bloqueio de construção com caixa negativo é ignorado"],
    scope: "Somente comandos buildings.build deste cenário",
    end: "Desligar a opção, restaurar um snapshot anterior ou excluir o cenário",
  },
  unlimitedMoney: {
    rules: ["Caixa fixado em $1.000.000.000 após cada comando", "Insolvência e lançamentos não alteram o caixa"],
    scope: "Somente este cenário experimental",
    end: "Desligar a opção (o caixa anterior é restaurado) ou excluir o cenário",
  },
  freezeWear: {
    rules: ["Desgaste das vias não avança com o tempo"],
    scope: "Saltos e reconciliações deste cenário",
    end: "Desligar a opção",
  },
  freezeCitizens: {
    rules: ["Estados de trabalho dos cidadãos não mudam na troca dia/noite"],
    scope: "Saltos e reconciliações deste cenário",
    end: "Desligar a opção",
  },
}

export const UNLIMITED_MONEY_VALUE = 1_000_000_000

const balancingParamOptions = PARAMETERS.filter((p) => p.sandboxOverridable).map((p) => ({ value: p.id, label: p.name }))

const buildingOptions = BUILDING_LIST.map((b) => ({ value: b.type, label: `${b.name} ($${b.cost})` }))

export const COMMANDS: readonly CommandDef[] = [
  // ----- Cenários experimentais -----
  {
    id: "sandbox.create", moduleId: "debug.sandboxes", label: "Criar cenário experimental",
    description: "Cria uma cidade experimental isolada (coleção debugSandboxes). Nunca toca cities/ nem users/.",
    executor: "server", scope: "GLOBAL", permission: "debug:sandbox", mutates: true, undoable: false, createsSandbox: true,
    args: [
      { name: "name", label: "Nome", type: "string", required: true, maxLength: 40, defaultValue: "Cenário de teste" },
      { name: "origin", label: "Origem", type: "select", required: true, defaultValue: "blank", options: [
        { value: "blank", label: "Cidade nova (estado inicial real do jogo)" },
        { value: "cloneOwnCity", label: "Cópia da minha cidade (leitura; a original não muda)" },
      ] },
      { name: "seed", label: "Semente do mapa (cidade nova)", type: "integer", required: false, min: 1, max: 2_147_483_647 },
    ],
  },
  { id: "sandbox.rename", moduleId: "debug.sandboxes", label: "Renomear cenário", description: "Altera o nome do cenário experimental.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [{ name: "name", label: "Nome", type: "string", required: true, maxLength: 40 }] },
  { id: "sandbox.delete", moduleId: "debug.sandboxes", label: "Excluir cenário", description: "Remove o cenário, seus snapshots e o histórico. Não afeta nenhuma cidade real.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: false, args: [] },
  // Integração com o jogo (02.1, autorizado pelo dono): enquanto um cenário
  // está ativo, as ações NORMAIS do jogo (menu de construção, demolir, mover,
  // rotacionar, terreno, regiões, Gabinete, fechar/abrir/desocupar) chegam por
  // este comando. Executa a GameAction real (lib/game/validation.ts +
  // applyActionToCityDoc) somente no cenário; nunca toca a cidade oficial.
  // Não aparece como formulário no F4: é usado pelo próprio jogo.
  { id: "game.action", moduleId: "debug.sandboxes", label: "Ação normal do jogo no cenário", description: "Executa no cenário ativo a mesma ação do jogo (BUILD, DEMOLISH, MOVE, ROTATE, terreno, regiões, SET_POLICY, RENAME_CITY, CLOSE/OPEN, VACATE), com a validação e o motor reais. Ações automáticas (OCCUPY, ARRIVE_*, SYNC_TIME_STAGE) não são aceitas: o cenário evolui pelo relógio virtual.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [{ name: "action", label: "Ação do jogo (GameAction)", type: "json", required: true }] },
  // Prompt 17 — conclusão dos deslocamentos no cenário ativo, EM LOTE. O
  // TrafficSystem do jogo junta as chegadas dos veículos (mudança, chegada ao
  // trabalho, chegada em casa) e envia um único comando a cada poucos
  // segundos; cada item passa pela ação real (OCCUPY / ARRIVE_WORK /
  // ARRIVE_HOME) do motor, somente no cenário. Recusado com o relógio pausado.
  // Não aparece como formulário no F4: é usado pelo próprio jogo.
  { id: "traffic.completeTrips", moduleId: "debug.sandboxes", label: "Concluir deslocamentos (lote)", description: "Registra no cenário ativo as chegadas dos veículos (OCCUPY, ARRIVE_WORK, ARRIVE_HOME) em um único comando, com a validação e o motor reais. Usado automaticamente pelo tráfego do jogo; recusado enquanto o cenário está pausado.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: false,
    args: [{ name: "batch", label: "Lote de chegadas ({ \"trips\": [ações OCCUPY / ARRIVE_WORK / ARRIVE_HOME] })", type: "json", required: true }] },
  { id: "sandbox.recalculate", moduleId: "debug.sandboxes", label: "Recalcular estado derivado", description: "Reconcilia o cenário no instante simulado atual e verifica a integridade referencial.", executor: "server", scope: "SANDBOX", permission: "debug:read", mutates: false, undoable: false, args: [] },

  // ----- Tempo -----
  { id: "time.pause", moduleId: "simulation.time", label: "Pausar", description: "Congela o relógio virtual do cenário.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: false, args: [] },
  { id: "time.resume", moduleId: "simulation.time", label: "Retomar", description: "O relógio virtual volta a correr na velocidade escolhida.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: false, args: [] },
  { id: "time.setSpeed", moduleId: "simulation.time", label: "Velocidade", description: "Multiplicador do relógio virtual quando em execução.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: false,
    args: [{ name: "speed", label: "Velocidade", type: "select", required: true, defaultValue: "1", options: SPEED_OPTIONS }] },
  { id: "time.advance", moduleId: "simulation.time", label: "Avançar tempo", description: "Avança o relógio virtual e processa SOMENTE as consequências escolhidas.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [
      { name: "minutes", label: "Minutos de jogo", type: "integer", required: true, min: 1, max: SANDBOX_MAX_ADVANCE_MINUTES, defaultValue: 60, unit: "min", help: "60 = 1 h · 1440 = 1 dia · 10080 = 1 semana · 43200 = 30 dias · 525600 = 1 ano" },
      GRANULARITY,
      ...PROCESS_ARGS,
    ] },
  { id: "time.step", moduleId: "simulation.time", label: "Avançar ticks", description: "Avança N lançamentos de 30 s (1/48 de dia).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [{ name: "ticks", label: "Ticks", type: "integer", required: true, min: 1, max: SANDBOX_MAX_MANUAL_TICKS, defaultValue: 1 }, ...PROCESS_ARGS] },
  { id: "time.setTimeOfDay", moduleId: "simulation.time", label: "Ir para horário", description: "Avança até a PRÓXIMA ocorrência do horário (nunca retrocede).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [
      { name: "hour", label: "Hora", type: "integer", required: true, min: 0, max: 23, defaultValue: 18 },
      { name: "minute", label: "Minuto", type: "integer", required: true, min: 0, max: 59, defaultValue: 0 },
      GRANULARITY,
      ...PROCESS_ARGS,
    ] },
  { id: "time.advanceToDay", moduleId: "simulation.time", label: "Ir para o dia", description: "Avança até o dia indicado, mantendo o horário. Dias anteriores exigem snapshot.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [{ name: "day", label: "Dia", type: "integer", required: true, min: 1, max: 3651 }, GRANULARITY, ...PROCESS_ARGS] },

  // ----- Economia (estado) -----
  { id: "economy.adjustBalance", moduleId: "economy.treasury", label: "Ajustar saldo", description: "Mudança de ESTADO do caixa do cenário (não altera balanceamento).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [
      { name: "mode", label: "Operação", type: "select", required: true, defaultValue: "add", options: [
        { value: "add", label: "Adicionar" }, { value: "remove", label: "Remover" }, { value: "set", label: "Definir" }, { value: "zero", label: "Zerar" },
      ] },
      { name: "amount", label: "Valor", type: "number", required: false, min: -1_000_000_000, max: 1_000_000_000, defaultValue: 1000, unit: "$" },
    ] },
  { id: "economy.runBudgetCycles", moduleId: "economy.treasury", label: "Executar ciclos manuais", description: "Aplica N lançamentos do orçamento atual SEM mover o relógio (registrado como ciclo manual).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [{ name: "cycles", label: "Lançamentos", type: "integer", required: true, min: 1, max: SANDBOX_MAX_MANUAL_TICKS, defaultValue: 48, help: "48 = 1 dia de orçamento" }] },
  { id: "economy.setFlowFreeze", moduleId: "economy.treasury", label: "Congelar receitas/despesas", description: "Congela separadamente receitas ou despesas nos lançamentos deste cenário.", executor: "server", scope: "SANDBOX", permission: "debug:godmode", mutates: true, undoable: true,
    suspendsRules: ["Receitas e/ou despesas deixam de entrar no caixa"],
    args: [
      { name: "freezeRevenue", label: "Congelar receitas", type: "boolean", required: true, defaultValue: false },
      { name: "freezeExpenses", label: "Congelar despesas", type: "boolean", required: true, defaultValue: false },
    ] },
  { id: "economy.setTaxRate", moduleId: "economy.treasury", label: "Alíquota", description: "Altera uma alíquota pela ação real SET_POLICY (mesma validação do Gabinete).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [
      { name: "tax", label: "Imposto", type: "select", required: true, defaultValue: "income.MIDDLE", options: TAX_KIND_OPTIONS },
      { name: "rate", label: "Alíquota", type: "integer", required: true, min: 0, max: 100, defaultValue: 8, unit: "%" },
    ] },
  { id: "economy.setServiceFunding", moduleId: "economy.treasury", label: "Verba de serviço", description: "Altera o nível de verba de um serviço pela ação real SET_POLICY.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [
      { name: "service", label: "Serviço", type: "select", required: true, defaultValue: "education", options: PUBLIC_SERVICES.map((s) => ({ value: s, label: SERVICE_LABELS[s] })) },
      { name: "level", label: "Nível", type: "integer", required: true, min: 0, max: 3, defaultValue: 1 },
    ] },

  // ----- Balanceamento -----
  { id: "balance.setParameter", moduleId: "economy.balancing", label: "Substituir parâmetro", description: "Substitui um coeficiente de balanceamento SOMENTE neste cenário (valor efetivo real nos cálculos).", executor: "server", scope: "SANDBOX", permission: "debug:balance", mutates: true, undoable: true,
    args: [
      { name: "parameterId", label: "Parâmetro", type: "select", required: true, options: balancingParamOptions },
      { name: "value", label: "Valor", type: "number", required: true, min: 0, max: 1_000_000 },
    ] },
  { id: "balance.resetParameter", moduleId: "economy.balancing", label: "Restaurar parâmetro", description: "Volta o parâmetro ao valor original do código neste cenário.", executor: "server", scope: "SANDBOX", permission: "debug:balance", mutates: true, undoable: true,
    args: [{ name: "parameterId", label: "Parâmetro", type: "select", required: true, options: balancingParamOptions }] },
  { id: "balance.resetAll", moduleId: "economy.balancing", label: "Restaurar todos", description: "Remove todas as substituições de balanceamento do cenário.", executor: "server", scope: "SANDBOX", permission: "debug:balance", mutates: true, undoable: true, args: [] },
  { id: "balance.applyPatch", moduleId: "economy.balancing", label: "Aplicar patch de configuração", description: "Aplica um patch (formato A) validado ao cenário. Itens que exigem reinício são recusados.", executor: "server", scope: "SANDBOX", permission: "debug:balance", mutates: true, undoable: true,
    args: [{ name: "patch", label: "Patch (JSON)", type: "json", required: true }] },

  // ----- População -----
  { id: "population.fill", moduleId: "population.core", label: "População sintética", description: "Muda famílias para residências vazias pelo motor real (settleHousehold) até a meta.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [
      { name: "targetPopulation", label: "Meta de cidadãos", type: "integer", required: true, min: 1, max: SANDBOX_MAX_CITIZENS, defaultValue: 100 },
      { name: "respectInfrastructure", label: "Exigir via + energia + água (regra do OCCUPY)", type: "boolean", required: false, defaultValue: true, help: "Desligado = God Mode explícito: ocupa sem acesso viário/redes." },
    ] },
  { id: "population.evictHouseholds", moduleId: "population.core", label: "Remover famílias", description: "Remove famílias inteiras e desocupa as casas (integridade referencial preservada).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [{ name: "households", label: "Famílias", type: "integer", required: true, min: 1, max: 1_000, defaultValue: 1 }] },
  { id: "population.evictBuilding", moduleId: "population.core", label: "Desocupar residência", description: "Remove a família de uma residência específica.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [{ name: "buildingId", label: "Id da residência", type: "string", required: true, maxLength: 64 }] },

  // ----- Felicidade -----
  { id: "happiness.setOverride", moduleId: "population.happiness", label: "Override de felicidade", description: "Substitui EXPLICITAMENTE a felicidade derivada exibida pelo cenário (marcada como override).", executor: "server", scope: "SANDBOX", permission: "debug:godmode", mutates: true, undoable: true,
    suspendsRules: ["Felicidade derivada (prédios, serviços, impostos) deixa de ser usada no cenário"],
    args: [{ name: "value", label: "Felicidade", type: "integer", required: true, min: 0, max: 100, defaultValue: 50 }] },
  { id: "happiness.clearOverride", moduleId: "population.happiness", label: "Remover override", description: "Volta a usar a felicidade derivada pelo motor.", executor: "server", scope: "SANDBOX", permission: "debug:godmode", mutates: true, undoable: true, args: [] },

  // ----- Construções -----
  { id: "buildings.build", moduleId: "buildings.core", label: "Construir", description: "Executa a ação real BUILD no cenário (custo e regras do jogo, salvo God Mode).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [
      { name: "buildingType", label: "Tipo", type: "select", required: true, defaultValue: "ROAD", options: buildingOptions },
      COORD("x"), COORD("z"),
      { name: "rotation", label: "Rotação", type: "integer", required: false, min: 0, max: 3, defaultValue: 0 },
    ] },
  { id: "buildings.demolish", moduleId: "buildings.core", label: "Demolir", description: "Executa a ação real DEMOLISH no cenário (reembolso de 25%).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [COORD("x"), COORD("z")] },
  { id: "buildings.setClosed", moduleId: "buildings.core", label: "Fechar/abrir construção", description: "Executa as ações reais CLOSE/OPEN no cenário.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [COORD("x"), COORD("z"), { name: "closed", label: "Fechada", type: "boolean", required: true, defaultValue: true }] },
  { id: "roads.setWear", moduleId: "roads.maintenance", label: "Definir desgaste da via", description: "Define o desgaste (0–100) de uma via/ponte; o estado segue os limites do motor (55 irregular, 85 fechada).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [
      { name: "buildingId", label: "Id da via", type: "string", required: true, maxLength: 64 },
      { name: "wear", label: "Desgaste", type: "number", required: true, min: 0, max: 100, defaultValue: 60, unit: "%" },
    ] },

  // ----- God Mode -----
  { id: "godMode.set", moduleId: "debug.godmode", label: "God Mode", description: "Liga/desliga uma suspensão de regra com escopo e término explícitos.", executor: "server", scope: "SANDBOX", permission: "debug:godmode", mutates: true, undoable: true,
    args: [
      { name: "option", label: "Opção", type: "select", required: true, defaultValue: "freeConstruction", options: GOD_MODE_OPTIONS },
      { name: "enabled", label: "Ativo", type: "boolean", required: true, defaultValue: true },
    ] },

  // ----- Eventos experimentais -----
  { id: "event.trigger", moduleId: "debug.events", label: "Disparar evento fictício", description: "Dispara um evento experimental implementado (efeito real e registrado).", executor: "server", scope: "SANDBOX", permission: "debug:godmode", mutates: true, undoable: true,
    args: [
      { name: "eventId", label: "Evento", type: "select", required: true, defaultValue: "budgetShock", options: [
        { value: "budgetShock", label: "Choque orçamentário" },
        { value: "roadDamage", label: "Dano às vias" },
        { value: "migrationWave", label: "Onda de imigração" },
        { value: "exodus", label: "Êxodo" },
      ] },
      { name: "magnitude", label: "Intensidade", type: "number", required: true, min: -1_000_000, max: 1_000_000, defaultValue: 1000, help: "Choque: $ (±). Dano: pontos de desgaste. Imigração/êxodo: nº de famílias." },
    ] },

  // ----- Snapshots e histórico -----
  { id: "snapshot.create", moduleId: "debug.snapshots", label: "Criar snapshot", description: "Salva uma versão completa do cenário (máx. 10).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: false, undoable: false,
    args: [{ name: "label", label: "Rótulo", type: "string", required: true, maxLength: 60, defaultValue: "Antes do teste" }] },
  { id: "snapshot.restore", moduleId: "debug.snapshots", label: "Restaurar snapshot", description: "Volta o cenário a uma versão salva (substitui o estado inteiro; o relógio fica pausado).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [{ name: "snapshotId", label: "Snapshot", type: "string", required: true, maxLength: 64 }] },
  { id: "snapshot.delete", moduleId: "debug.snapshots", label: "Excluir snapshot", description: "Remove um snapshot manual.", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: false, undoable: false,
    args: [{ name: "snapshotId", label: "Snapshot", type: "string", required: true, maxLength: 64 }] },
  { id: "history.undo", moduleId: "debug.snapshots", label: "Desfazer", description: "Restaura o estado anterior ao último comando desfazível (snapshot automático).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: false, args: [] },
  { id: "history.redo", moduleId: "debug.snapshots", label: "Refazer", description: "Reaplica o estado desfeito (invalidado por qualquer comando novo).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: false, args: [] },

  // ----- Cenários e regressão (JSON) -----
  { id: "scenario.import", moduleId: "debug.scenarios", label: "Importar cenário", description: "Cria um cenário a partir de um arquivo (formato B) validado; opcionalmente reexecuta os comandos.", executor: "server", scope: "GLOBAL", permission: "debug:sandbox", mutates: true, undoable: false, createsSandbox: true,
    args: [
      { name: "scenario", label: "Cenário (JSON)", type: "json", required: true },
      { name: "replay", label: "Reexecutar comandos", type: "boolean", required: false, defaultValue: true },
    ] },
  { id: "scenario.applyPreset", moduleId: "debug.scenarios", label: "Aplicar preset", description: "Aplica ao cenário um preset do registro (sequência de comandos reais).", executor: "server", scope: "SANDBOX", permission: "debug:sandbox", mutates: true, undoable: true,
    args: [{ name: "presetId", label: "Preset", type: "select", required: true, defaultValue: "insolvency", options: [
      { value: "insolvency", label: "Insolvência" },
      { value: "night1800", label: "Entardecer (18:00)" },
      { value: "wornRoads", label: "Vias desgastadas" },
      { value: "frozenRevenue", label: "Receitas congeladas" },
    ] }] },
  { id: "regression.run", moduleId: "debug.regression", label: "Executar perfil de regressão", description: "Cria um cenário a partir do perfil (formato C), reexecuta os comandos e avalia resultados e invariantes.", executor: "server", scope: "GLOBAL", permission: "debug:sandbox", mutates: true, undoable: false, createsSandbox: true,
    args: [{ name: "profile", label: "Perfil (JSON)", type: "json", required: true }] },

  // ----- Visual local (cliente) -----
  { id: "visual.setClock", moduleId: "visual.daynight", label: "Relógio visual", description: "Altera SOMENTE o céu, a luz e as janelas neste navegador. Não muda servidor, caixa nem cidadãos.", executor: "client", scope: "LOCAL_VIEW", permission: "debug:visual", mutates: false, undoable: false,
    args: [
      { name: "mode", label: "Modo", type: "select", required: true, defaultValue: "fixed", options: [
        { value: "real", label: "Real (servidor)" }, { value: "fixed", label: "Horário fixo" }, { value: "accelerated", label: "Acelerado a partir de agora" },
      ] },
      { name: "hour", label: "Hora", type: "integer", required: false, min: 0, max: 23, defaultValue: 18 },
      { name: "minute", label: "Minuto", type: "integer", required: false, min: 0, max: 59, defaultValue: 0 },
      { name: "speed", label: "Velocidade (acelerado)", type: "select", required: false, defaultValue: "10", options: SPEED_OPTIONS },
    ] },
  { id: "camera.focus", moduleId: "visual.camera", label: "Focar tile", description: "Move a câmera para um tile (somente visual).", executor: "client", scope: "LOCAL_VIEW", permission: "debug:visual", mutates: false, undoable: false,
    args: [COORD("x"), COORD("z")] },
  { id: "camera.reset", moduleId: "visual.camera", label: "Recentralizar câmera", description: "Volta a câmera ao centro do mapa (somente visual).", executor: "client", scope: "LOCAL_VIEW", permission: "debug:visual", mutates: false, undoable: false, args: [] },
]

export const COMMAND_BY_ID: ReadonlyMap<string, CommandDef> = new Map(COMMANDS.map((c) => [c.id, c]))
