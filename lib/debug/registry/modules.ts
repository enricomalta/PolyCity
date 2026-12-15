import type { DebugPermission, EntityInspectorDef, EventDef, ModuleDef, ScenarioPresetDef } from "../types"

// ---------------------------------------------------------------------------
// Registro de MÓDULOS (Sprint 02.1).
//
// Todas as categorias do roadmap aparecem desde a v1. Categorias ainda não
// implementadas ficam BLOQUEADAS e não têm comandos: mostram nome, descrição,
// versão planejada, sprint responsável, dependências e estado. Nenhum controle
// falso. Regra permanente (PROMPT_MESTRE, "Integração com DebugTools"): cada
// sprint atualiza este arquivo e desbloqueia o que implementar.
// ---------------------------------------------------------------------------

const SANDBOX_SECURITY = [
  "Executa somente no backend após autorização (DEBUGTOOLS_ENABLED + DEBUGTOOLS_ALLOWED_UIDS)",
  "Somente cenários experimentais (coleção debugSandboxes); nunca cidades reais",
  "Argumentos validados pela allowlist de comandos",
]

const LOCAL_SECURITY = [
  "Executa somente neste navegador; não envia nada ao servidor",
  "Disponível apenas com o painel autorizado pelo servidor",
]

function locked(
  id: string,
  category: string,
  name: string,
  description: string,
  responsibleSprint: string,
  plannedVersion: string,
  dependencies: readonly string[],
  unlockCriteria: string,
): ModuleDef {
  return {
    id,
    category,
    name,
    description,
    originSprint: responsibleSprint,
    plannedVersion,
    responsibleSprint,
    dependencies,
    status: "LOCKED",
    implementationState: "Não implementado no jogo. Nenhum controle disponível.",
    unlockCriteria,
    permissions: [],
    parameters: [],
    commands: [],
    events: [],
    entities: [],
    securityRequirements: ["Bloqueado: o servidor recusa qualquer comando deste módulo"],
  }
}

function active(def: Omit<ModuleDef, "permissions"> & { permissions?: readonly DebugPermission[] }): ModuleDef {
  return { permissions: ["debug:read", "debug:sandbox"], ...def }
}

export const MODULES: readonly ModuleDef[] = [
  // ======================= DebugTools (fundação 02.1) =======================
  active({
    id: "debug.sandboxes", category: "DebugTools", name: "Cenários experimentais",
    description: "Cidades isoladas para testes: em branco ou cópia (somente leitura) da sua cidade.",
    originSprint: "02.1", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01", "02"],
    status: "IMPLEMENTED", implementationState: "Criar, renomear, recalcular, excluir; até 5 cenários por usuário. O cenário selecionado é a fonte ativa do jogo (ações normais via game.action).",
    unlockCriteria: "—", parameters: [], commands: ["sandbox.create", "sandbox.rename", "sandbox.recalculate", "sandbox.delete", "game.action", "traffic.completeTrips"],
    events: [], entities: [], securityRequirements: SANDBOX_SECURITY,
  }),
  active({
    id: "debug.godmode", category: "DebugTools", name: "God Mode",
    description: "Suspensões de regra com escopo e término explícitos, só em cenários.",
    originSprint: "02.1", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["debug.sandboxes"],
    status: "IMPLEMENTED", implementationState: "Construção gratuita, dinheiro ilimitado, congelar desgaste e rotina dos cidadãos.",
    unlockCriteria: "—", permissions: ["debug:godmode"], parameters: [], commands: ["godMode.set"],
    events: [], entities: [], securityRequirements: [...SANDBOX_SECURITY, "Cada opção lista as regras suspensas antes de ligar"],
  }),
  active({
    id: "debug.events", category: "DebugTools", name: "Eventos experimentais",
    description: "Eventos fictícios com efeito real no cenário e registro no histórico.",
    originSprint: "02.1", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["debug.sandboxes"],
    status: "PARTIAL", implementationState: "Choque orçamentário, dano às vias, imigração e êxodo. Eventos de mecânicas futuras bloqueados.",
    unlockCriteria: "Cada sprint desbloqueia os eventos da sua mecânica.", permissions: ["debug:godmode"], parameters: [], commands: ["event.trigger"],
    events: ["budgetShock", "roadDamage", "migrationWave", "exodus", "crimeWave", "corruptionScandal", "protest", "epidemic", "fire", "bankCrisis", "election", "coup"],
    entities: [], securityRequirements: SANDBOX_SECURITY,
  }),
  active({
    id: "debug.snapshots", category: "DebugTools", name: "Snapshots, desfazer e refazer",
    description: "Versões completas do cenário; desfazer/refazer por snapshot automático.",
    originSprint: "02.1", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["debug.sandboxes"],
    status: "PARTIAL", implementationState: "Snapshots manuais (10), desfazer/refazer (10 níveis). Rebobinar para instante arbitrário por replay: bloqueado.",
    unlockCriteria: "Rebobinar por replay exige o log de eventos e os contratos temporais da 00.4.",
    parameters: [], commands: ["snapshot.create", "snapshot.restore", "snapshot.delete", "history.undo", "history.redo"],
    events: [], entities: [], securityRequirements: SANDBOX_SECURITY,
    lockedControls: [{ name: "Rebobinar para instante simulado arbitrário (replay)", reason: "Depende do log de eventos versionado e dos checkpoints temporais", sprint: "00.4" }],
  }),
  active({
    id: "debug.scenarios", category: "DebugTools", name: "Cenários (JSON B) e presets",
    description: "Exportar/importar cenários completos e aplicar presets do registro.",
    originSprint: "02.1", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["debug.sandboxes"],
    status: "IMPLEMENTED", implementationState: "Exportação, validação com prévia, importação com replay e comparação do estado final esperado.",
    unlockCriteria: "—", parameters: [], commands: ["scenario.import", "scenario.applyPreset"],
    events: [], entities: [], securityRequirements: [...SANDBOX_SECURITY, "JSON nunca executa código; ids, tipos, faixas e versões validados"],
  }),
  active({
    id: "debug.regression", category: "DebugTools", name: "Perfis de regressão (JSON C)",
    description: "Reexecuta comandos a partir de um cenário e avalia resultados, invariantes e tolerâncias.",
    originSprint: "02.1", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["debug.scenarios"],
    status: "IMPLEMENTED", implementationState: "Exportação e execução no servidor com relatório por invariante/resultado.",
    unlockCriteria: "—", parameters: [], commands: ["regression.run"],
    events: [], entities: [], securityRequirements: SANDBOX_SECURITY,
  }),

  // ============================ Simulação e tempo ============================
  active({
    id: "simulation.time", category: "Simulação", name: "Controle de tempo",
    description: "Relógio virtual do cenário: pausa, velocidade, ticks, saltos e horário.",
    originSprint: "02.1", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01", "02"],
    status: "PARTIAL", implementationState: "Pausar/retomar, velocidade, ticks, avançar de minutos a anos, ir para horário/dia, escolher consequências processadas.",
    unlockCriteria: "Retroceder por replay, limites offline (D-03/D-10) e relógio autoritativo sincronizado: 00.4.",
    parameters: ["time.tickMs", "time.ticksPerGameDay", "time.realMinutesPerGameDay"],
    commands: ["time.pause", "time.resume", "time.setSpeed", "time.advance", "time.step", "time.setTimeOfDay", "time.advanceToDay"],
    events: [], entities: [], securityRequirements: [...SANDBOX_SECURITY, "Nunca subtrai timestamps; retroceder = restaurar snapshot"],
    lockedControls: [
      { name: "Retroceder o relógio por replay", reason: "Sem log de eventos versionado", sprint: "00.4" },
      { name: "Testes do KD-06 sob salto de tempo", reason: "Contrato do KD-06 só muda na 00.4 (D-13)", sprint: "00.4" },
      { name: "Limite offline de 24 h (D-03/D-10)", reason: "Implementação prevista", sprint: "00.4" },
    ],
  }),
  locked("simulation.engine", "Simulação", "Motor de simulação e persistência inteligente", "LOD de simulação, checkpoints temporais, AR-01, KD-06.", "00.4", "técnica", ["00.3"], "Motor da 00.4 aprovado com contratos de tempo autoritativo."),
  locked("platform.persistence", "Plataforma", "Persistência PostgreSQL (Supabase)", "PERSISTENCE_BACKEND = firebase | postgresql (D-16).", "00.3", "técnica", ["01", "02"], "Paridade total Firebase ↔ PostgreSQL aprovada."),
  locked("platform.observability", "Plataforma", "Escalabilidade e observabilidade", "Orçamentos de desempenho, P2/P3/P7.", "00.5", "técnica", ["00.4"], "Relatório de benchmarks aprovado."),

  // ================================ Economia ================================
  active({
    id: "economy.treasury", category: "Economia", name: "Tesouro e política fiscal",
    description: "Saldo, insolvência, impostos, verbas e ciclos manuais (estado do cenário).",
    originSprint: "01", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01"],
    status: "IMPLEMENTED", implementationState: "Ajustar/zerar/definir saldo, ciclos manuais, congelar receitas ou despesas, alíquotas e verbas pela ação real SET_POLICY.",
    unlockCriteria: "—", parameters: ["economy.taxLimitMax", "economy.defaultIncomeTaxMiddle"],
    commands: ["economy.adjustBalance", "economy.runBudgetCycles", "economy.setFlowFreeze", "economy.setTaxRate", "economy.setServiceFunding"],
    events: ["budgetShock"], entities: [], securityRequirements: SANDBOX_SECURITY,
  }),
  active({
    id: "economy.balancing", category: "Economia", name: "Balanceamento",
    description: "Coeficientes de balance.ts substituíveis por cenário; patch de configuração exportável.",
    originSprint: "01", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01"],
    status: "IMPLEMENTED", implementationState: "7 coeficientes com efeito real no cenário; demais itens só em patch (requiresRestart).",
    unlockCriteria: "—", permissions: ["debug:balance"],
    parameters: ["balance.serviceAdminCostPerLevel", "balance.serviceOperationCostPerResidentPerLevel", "balance.municipalUpkeepRatePerDay", "balance.energyImportPrice", "balance.waterImportPrice", "balance.energyExportPrice", "balance.waterExportPrice", "balance.startingMoney", "balance.taxDiscontentReference"],
    commands: ["balance.setParameter", "balance.resetParameter", "balance.resetAll", "balance.applyPatch"],
    events: [], entities: [], securityRequirements: [...SANDBOX_SECURITY, "Balanceamento ≠ estado: o caixa nunca é alterado por estes comandos"],
  }),
  locked("economy.industry", "Economia", "Indústria, comércio e importações", "Cadeias produtivas e construção civil.", "11", "0.7.0", ["10"], "Sprint 11 aprovada."),
  locked("economy.banks", "Economia", "Bancos e empréstimos", "Contratos, juros e idempotência.", "14", "0.7.0", ["13"], "Sprint 14 aprovada."),
  locked("economy.private", "Economia", "Economia pessoal e familiar", "Contas e patrimônio individuais.", "25", "0.9.0", ["22", "11", "14"], "Sprint 25 aprovada."),

  // =============================== População ===============================
  active({
    id: "population.core", category: "População", name: "População",
    description: "Famílias e cidadãos do cenário com integridade referencial.",
    originSprint: "baseline", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01"],
    status: "PARTIAL", implementationState: "População sintética (até o limite do documento) e remoção de famílias inteiras pelo motor real.",
    unlockCriteria: "10 mil–100 mil cidadãos exigem a 00.3 (PostgreSQL) e chunks; imigração/emigração reais na 03.",
    parameters: ["population.maxSandboxCitizens"], commands: ["population.fill", "population.evictHouseholds", "population.evictBuilding"],
    events: ["migrationWave", "exodus"], entities: ["citizen"], securityRequirements: SANDBOX_SECURITY,
    lockedControls: [
      { name: "População sintética de 10 mil a 100 mil", reason: "Documento único do Firestore (1 MiB)", sprint: "00.3" },
      { name: "Imigração/emigração animadas", reason: "Mecânica da Sprint 03 (KD-03/12/19)", sprint: "03" },
    ],
  }),
  active({
    id: "population.happiness", category: "População", name: "Felicidade",
    description: "Felicidade derivada pelo motor vs. override explícito do cenário.",
    originSprint: "baseline", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01"],
    status: "IMPLEMENTED", implementationState: "Mostra o valor derivado e permite override explícito e marcado. Hoje nenhuma mecânica consome a felicidade além da exibição.",
    unlockCriteria: "—", permissions: ["debug:godmode"], parameters: [], commands: ["happiness.setOverride", "happiness.clearOverride"],
    events: [], entities: [], securityRequirements: SANDBOX_SECURITY,
  }),
  locked("population.migration", "População", "Imigração e emigração", "Ocupação decidida no servidor; KD-03/12/19.", "03", "0.7.0", ["01", "02", "00.3", "00.4", "00.5"], "Sprint 03 aprovada com KDs promovidos."),
  locked("social.identity", "Sociedade", "Identidade, opinião e rede social", "Opinião individual persistente; KD-04.", "13", "0.7.0", ["12"], "Sprint 13 aprovada."),
  locked("citizen.needs", "Cidadão", "Necessidades e rotinas", "Necessidades individuais reconciliadas.", "24", "0.9.0", ["23"], "Sprint 24 aprovada."),
  locked("citizen.families", "Cidadão", "Famílias e relações", "Relações sociais com integridade referencial.", "26", "0.9.0", ["24", "25"], "Sprint 26 aprovada."),
  locked("citizen.mode", "Cidadão", "Modo cidadão", "Jogar como cidadão.", "21", "0.9.0", ["20", "00.4", "13"], "Sprint 21 aprovada."),
  locked("citizen.interiors", "Cidadão", "Interiores procedurais e mobília", "Interiores (22) e mobília (23).", "22–23", "0.9.0", ["21", "19.1", "25"], "Sprints 22 e 23 aprovadas."),

  // ============================ Recursos e cidade ============================
  active({
    id: "utilities.resources", category: "Recursos", name: "Energia, água e esgoto",
    description: "Balanço real das redes do cenário; cenários por construção/demolição de produtores e redes.",
    originSprint: "baseline", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01"],
    status: "PARTIAL", implementationState: "Inspeção do balanço real (produção, consumo, exportação) e cenários via construir/demolir/fechar pelo motor.",
    unlockCriteria: "Falhas de rede e operação de serviços: Sprint 07.", parameters: [], commands: ["buildings.build", "buildings.demolish", "buildings.setClosed"],
    events: [], entities: ["building"], securityRequirements: SANDBOX_SECURITY,
    lockedControls: [{ name: "Falhas aleatórias e capacidade operacional das redes", reason: "Fundação operacional dos serviços", sprint: "07" }],
  }),
  active({
    id: "buildings.core", category: "Cidade", name: "Construções",
    description: "Inspeção e edição por ações reais do jogo, com God Mode opcional.",
    originSprint: "baseline", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01"],
    status: "IMPLEMENTED", implementationState: "Construir, demolir, fechar/abrir e inspecionar; construção gratuita via God Mode.",
    unlockCriteria: "—", parameters: ["world.gridSize"], commands: ["buildings.build", "buildings.demolish", "buildings.setClosed"],
    events: [], entities: ["building"], securityRequirements: SANDBOX_SECURITY,
  }),
  active({
    id: "roads.maintenance", category: "Cidade", name: "Vias e manutenção",
    description: "Desgaste e estado das vias com os limites do motor.",
    originSprint: "baseline", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01"],
    status: "PARTIAL", implementationState: "Definir desgaste por via; congelar desgaste (God Mode).",
    unlockCriteria: "Reparo e testes do KD-06: Sprints 00.4 (KD-06) e 07 (reparo).", parameters: [], commands: ["roads.setWear"],
    events: ["roadDamage"], entities: ["road"], securityRequirements: SANDBOX_SECURITY,
    lockedControls: [
      { name: "Reparo de vias", reason: "Mecânica da Sprint 07", sprint: "07" },
      { name: "Testes do KD-06", reason: "Contrato só muda na 00.4 (D-13)", sprint: "00.4" },
    ],
  }),
  active({
    id: "regions.neighborhoods", category: "Cidade", name: "Bairros (regiões)",
    description: "Inspeção das regiões demarcadas do cenário.",
    originSprint: "01", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["01"],
    status: "PARTIAL", implementationState: "Inspeção somente leitura. Edição pelo jogo; correção do primeiro clique na Sprint 04.",
    unlockCriteria: "Sprint 04.", permissions: ["debug:read"], parameters: [], commands: [], events: [], entities: ["region"],
    securityRequirements: SANDBOX_SECURITY,
  }),
  locked("traffic.core", "Cidade", "Tráfego e transporte", "Tráfego é visual no cliente (métricas no F3); linhas de ônibus na 12.", "12", "0.7.0", ["11", "00.4"], "Sprint 12 aprovada; densidade nunca reduzida para mascarar FPS."),
  locked("bridges", "Cidade", "Pontes contínuas", "Altura dos veículos sobre pontes.", "06", "0.7.0", ["05"], "Sprint 06 aprovada."),
  locked("services.operations", "Serviços", "Operação de serviços e verbas", "Fundação operacional; reparo de vias.", "07", "0.7.0", ["06", "00.4"], "Sprint 07 aprovada."),
  locked("services.waste", "Serviços", "Resíduos", "Aterro, incineração e reciclagem.", "08", "0.7.0", ["07"], "Sprint 08 aprovada."),
  locked("services.health", "Serviços", "Saúde", "Doenças, poluição e cemitérios.", "09", "0.7.0", ["08"], "Sprint 09 aprovada."),
  locked("services.education", "Serviços", "Educação, segurança e prevenção", "Serviços comunitários.", "10", "0.7.0", ["09"], "Sprint 10 aprovada."),

  // ================================ Território ================================
  locked("territory.relief", "Território", "Relevo e contrato territorial", "Coordenadas globais e continuidade.", "17", "0.8.0", ["16"], "Sprint 17 aprovada."),
  locked("territory.chunks", "Território", "Chunks: compra e streaming", "Compra (17.1) e streaming (17.2).", "17.1–17.2", "0.8.0", ["17", "00.3", "00.4", "00.5"], "Sprints 17.1 e 17.2 aprovadas."),
  locked("rendering.lod", "Visual", "LOD e otimização gráfica", "Sem reduzir qualidade sem aprovação.", "17.3", "0.8.0", ["17.2", "00.5"], "Sprint 17.3 aprovada."),
  locked("assets.pipeline", "Visual", "Pipeline de assets", "Tripo AI → Blender → GLB.", "19.1", "0.8.0", ["19", "17.3", "00.5"], "Sprint 19.1 aprovada."),

  // ================================== Visual ==================================
  active({
    id: "visual.daynight", category: "Visual", name: "Relógio visual e dia/noite",
    description: "Céu, luzes e janelas num horário escolhido, só neste navegador (validação da Sprint 02).",
    originSprint: "02", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["02"],
    status: "IMPLEMENTED", implementationState: "Horário fixo, acelerado ou real; o servidor e o caixa não mudam. Atalho para aplicar ao céu o horário simulado do cenário ativo.",
    unlockCriteria: "—", permissions: ["debug:visual"], parameters: [], commands: ["visual.setClock"],
    events: [], entities: [], securityRequirements: LOCAL_SECURITY,
  }),
  active({
    id: "visual.rendering", category: "Visual", name: "Renderização (métricas reais)",
    description: "Métricas reais do F3 (FPS, frame time, heap); exportadas no perfil de regressão.",
    originSprint: "00.2", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: ["00.2"],
    status: "PARTIAL", implementationState: "Leitura das métricas reais do F3. Nenhum controle reduz qualidade.",
    unlockCriteria: "Orçamento gráfico: 00.5; LOD: 17.3.", permissions: ["debug:read"], parameters: [], commands: [],
    events: [], entities: [], securityRequirements: LOCAL_SECURITY,
  }),
  active({
    id: "visual.camera", category: "Visual", name: "Câmera",
    description: "Focar um tile ou recentralizar (somente visual).",
    originSprint: "baseline", plannedVersion: "0.7.0", responsibleSprint: "02.1", dependencies: [],
    status: "IMPLEMENTED", implementationState: "Focar tile e recentralizar.",
    unlockCriteria: "—", permissions: ["debug:visual"], parameters: [], commands: ["camera.focus", "camera.reset"],
    events: [], entities: [], securityRequirements: LOCAL_SECURITY,
  }),

  // ============================ Política e ordem ============================
  locked("politics.elections", "Política", "Eleições", "Eleições semanais (15) e regras partidárias (34–39).", "13/15/34–39", "0.7.0–0.11.0", ["14"], "Sprint 15 aprovada (relógio injetável)."),
  locked("politics.institutions", "Política", "Instituições e legislação", "Permissões por lei.", "34", "0.11.0", ["33"], "Sprint 34 aprovada."),
  locked("politics.parties", "Política", "Partidos e oposição", "Regras da 15 preservadas.", "35", "0.11.0", ["34", "15"], "Sprint 35 aprovada."),
  locked("politics.regimes", "Política", "Regimes políticos", "Transições de regime (simulação abstrata).", "36", "0.11.0", ["35"], "Sprint 36 aprovada."),
  locked("politics.military", "Política", "Instituições militares", "Eventos abstratos; golpes só como simulação.", "37", "0.11.0", ["36"], "Sprint 37 aprovada."),
  locked("politics.protests", "Política", "Protestos e crises sociais", "Cenário de 100% de imposto coerente.", "38", "0.11.0", ["37", "13", "25"], "Sprint 38 aprovada."),
  locked("order.crime", "Ordem", "Criminalidade", "Criminalidade individual multifatorial (abstrata).", "28", "0.10.0", ["27", "25", "10"], "Sprint 28 aprovada."),
  locked("order.police", "Ordem", "Polícia e investigações", "Ocorrências (29) e investigações (30).", "29–30", "0.10.0", ["28"], "Sprints 29 e 30 aprovadas."),
  locked("order.justice", "Ordem", "Justiça e sistema prisional", "Devido processo.", "31", "0.10.0", ["30"], "Sprint 31 aprovada."),
  locked("order.corruption", "Ordem", "Corrupção e abuso de poder", "Rastreabilidade e consequências (abstrata).", "32", "0.10.0", ["31", "25", "23"], "Sprint 32 aprovada."),
]

export const MODULE_BY_ID: ReadonlyMap<string, ModuleDef> = new Map(MODULES.map((m) => [m.id, m]))

export const EVENTS: readonly EventDef[] = [
  { id: "budgetShock", moduleId: "debug.events", name: "Choque orçamentário", description: "Receita ou despesa extraordinária única.", status: "IMPLEMENTED", effect: "Soma a intensidade (±$) ao caixa do cenário." },
  { id: "roadDamage", moduleId: "debug.events", name: "Dano às vias", description: "Desgaste súbito em todas as vias e pontes.", status: "IMPLEMENTED", effect: "Soma a intensidade (pontos) ao desgaste; estado pelos limites do motor." },
  { id: "migrationWave", moduleId: "debug.events", name: "Onda de imigração", description: "Famílias se mudam para residências vazias elegíveis.", status: "IMPLEMENTED", effect: "Até N famílias pelo motor (regra do OCCUPY)." },
  { id: "exodus", moduleId: "debug.events", name: "Êxodo", description: "Famílias deixam a cidade.", status: "IMPLEMENTED", effect: "Remove N famílias inteiras e desocupa as casas." },
  { id: "crimeWave", moduleId: "order.crime", name: "Onda de crimes", description: "Simulação abstrata.", status: "LOCKED", plannedSprint: "28" },
  { id: "corruptionScandal", moduleId: "order.corruption", name: "Escândalo de corrupção", description: "Simulação abstrata.", status: "LOCKED", plannedSprint: "32" },
  { id: "protest", moduleId: "politics.protests", name: "Protesto", description: "Crise social.", status: "LOCKED", plannedSprint: "38" },
  { id: "epidemic", moduleId: "services.health", name: "Epidemia", description: "Doenças.", status: "LOCKED", plannedSprint: "09" },
  { id: "fire", moduleId: "services.education", name: "Incêndio", description: "Prevenção.", status: "LOCKED", plannedSprint: "10" },
  { id: "bankCrisis", moduleId: "economy.banks", name: "Crise bancária", description: "Empréstimos.", status: "LOCKED", plannedSprint: "14" },
  { id: "election", moduleId: "politics.elections", name: "Eleição antecipada", description: "Eleições.", status: "LOCKED", plannedSprint: "15" },
  { id: "coup", moduleId: "politics.military", name: "Tentativa de golpe", description: "Simulação abstrata.", status: "LOCKED", plannedSprint: "37" },
]

export const ENTITY_INSPECTORS: readonly EntityInspectorDef[] = [
  { id: "citizen", name: "Cidadãos", description: "Idade, classe, emprego, moradia, custo de vida e opinião.", status: "IMPLEMENTED", commands: ["population.evictBuilding"], fields: ["id", "name", "age", "citizenClass", "employed", "workState", "homeBuildingId", "workplaceBuildingId", "salary", "monthlyExpenses", "opinion.score"] },
  { id: "building", name: "Construções", description: "Tipo, posição, ocupação, estado.", status: "IMPLEMENTED", commands: ["buildings.demolish", "buildings.setClosed", "population.evictBuilding", "camera.focus"], fields: ["id", "type", "x", "z", "rotation", "occupied", "closed"] },
  { id: "road", name: "Vias", description: "Desgaste e estado de manutenção.", status: "IMPLEMENTED", commands: ["roads.setWear"], fields: ["id", "type", "x", "z", "maintenance.wear", "maintenance.status"] },
  { id: "region", name: "Bairros", description: "Regiões demarcadas (somente leitura).", status: "PARTIAL", plannedSprint: "04", commands: [], fields: ["id", "name", "zone", "citizenClass", "tiles"] },
  { id: "chunk", name: "Chunks", description: "Território em chunks.", status: "LOCKED", plannedSprint: "17.1", commands: [], fields: [] },
]

export const SCENARIO_PRESETS: readonly ScenarioPresetDef[] = [
  { id: "insolvency", name: "Insolvência", description: "Caixa negativo: construções bloqueadas pela regra da Sprint 01.", origin: "blank", steps: [{ command: "economy.adjustBalance", args: { mode: "set", amount: -500 } }] },
  { id: "night1800", name: "Entardecer (18:00)", description: "Leva o relógio virtual às 18:00 sem processar economia (validação da Sprint 02).", origin: "blank", steps: [{ command: "time.setTimeOfDay", args: { hour: 18, minute: 0, granularity: "single", processEconomy: false, processWear: false, processCitizens: true } }] },
  { id: "wornRoads", name: "Vias desgastadas", description: "Aplica 60 pontos de desgaste a todas as vias.", origin: "blank", steps: [{ command: "event.trigger", args: { eventId: "roadDamage", magnitude: 60 } }] },
  { id: "frozenRevenue", name: "Receitas congeladas", description: "Somente despesas entram no caixa.", origin: "blank", steps: [{ command: "economy.setFlowFreeze", args: { freezeRevenue: true, freezeExpenses: false } }] },
]

export const PRESET_BY_ID: ReadonlyMap<string, ScenarioPresetDef> = new Map(SCENARIO_PRESETS.map((p) => [p.id, p]))
