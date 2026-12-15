import { describe, expect, it } from "vitest"

import { COMMANDS, COMMAND_BY_ID, ENTITY_INSPECTORS, EVENTS, MODULES, MODULE_BY_ID, PARAMETERS } from "@/lib/debug/registry"
import {
  ENTITY_BINDINGS,
  EQUIVALENT_COMMANDS,
  EVENT_EQUIVALENTS,
  commandPlacement,
  commandTarget,
  entityKindOf,
  eventTarget,
  formCommandsOf,
  parameterTarget,
  placementMatrix,
  triggerableEventIds,
} from "@/components/debug/organization"

// Matriz: DebugTools (DBG-30..36) — Sprint 02.1, auditoria de redundâncias.
// Cada funcionalidade tem UM local na interface; atalhos só navegam.

const active = MODULES.filter((m) => m.status !== "LOCKED")

describe("DebugTools — local único de cada funcionalidade", () => {
  it("DBG-30: cada comando é listado por um único módulo, e esse módulo é o dono do comando", () => {
    for (const c of COMMANDS) {
      const listedIn = MODULES.filter((m) => m.commands.includes(c.id)).map((m) => m.id)
      expect(listedIn, c.id).toEqual([c.moduleId])
    }
    // O caso relatado: construir/demolir/fechar só em Construções (nunca em Recursos).
    expect(MODULE_BY_ID.get("utilities.resources")?.commands).toEqual([])
    for (const id of ["buildings.build", "buildings.demolish", "buildings.setClosed"]) expect(COMMAND_BY_ID.get(id)?.moduleId).toBe("buildings.core")
  })

  it("DBG-31: cada comando tem exatamente um local (formulário, painel, rodapé, equivalente ou interno); formulários só no módulo dono", () => {
    const formOwners = new Map<string, string[]>()
    for (const m of MODULES) for (const c of formCommandsOf(m.id)) formOwners.set(c.id, [...(formOwners.get(c.id) ?? []), m.id])
    for (const c of COMMANDS) {
      const placement = commandPlacement(c.id)
      expect(placement.moduleId, c.id).toBe(c.moduleId)
      if (placement.kind === "form") expect(formOwners.get(c.id), c.id).toEqual([c.moduleId])
      else expect(formOwners.has(c.id), `${c.id} (${placement.kind}) não pode virar formulário`).toBe(false)
    }
    // Internos do jogo nunca viram controle nem destino de atalho.
    expect(commandPlacement("game.action").kind).toBe("internal")
    expect(commandPlacement("traffic.completeTrips").kind).toBe("internal")
    expect(commandTarget("game.action")).toBeNull()
    expect(commandTarget("traffic.completeTrips")).toBeNull()
    // Desfazer/refazer: só no rodapé; presets: só na lista.
    expect(commandPlacement("history.undo").kind).toBe("footer")
    expect(commandPlacement("history.redo").kind).toBe("footer")
    expect(commandPlacement("scenario.applyPreset").kind).toBe("panel")
  })

  it("DBG-32: comandos equivalentes não têm controle próprio e levam ao equivalente (mesmo handler do motor)", () => {
    expect(EQUIVALENT_COMMANDS["time.step"]?.target).toBe("time.advance")
    for (const [id, eq] of Object.entries(EQUIVALENT_COMMANDS)) {
      expect(COMMAND_BY_ID.has(id), id).toBe(true)
      expect(commandPlacement(eq.target).kind, eq.target).toBe("form")
      expect(commandTarget(id), id).toEqual({ moduleId: COMMAND_BY_ID.get(eq.target)!.moduleId, commandId: eq.target })
      // O servidor continua aceitando o comando oculto (replay/presets): continua no registro.
      expect(COMMAND_BY_ID.get(id)?.executor).toBe("server")
    }
  })

  it("DBG-33: cada parâmetro é exibido só no módulo dono", () => {
    for (const p of PARAMETERS) {
      const listedIn = MODULES.filter((m) => m.parameters.includes(p.id)).map((m) => m.id)
      expect(listedIn, p.id).toEqual([p.moduleId])
      expect(parameterTarget(p.id)).toEqual({ moduleId: p.moduleId })
    }
  })

  it("DBG-34: seletores de entidade fora de contexto não existem — um tipo por módulo, chunks bloqueados sem seletor ativo", () => {
    const kinds = active.map((m) => [m.id, entityKindOf(m.id)] as const).filter(([, k]) => k !== null)
    expect(Object.fromEntries(kinds)).toEqual({ "population.core": "citizen", "buildings.core": "building", "roads.maintenance": "road", "regions.neighborhoods": "region" })
    for (const m of active) expect(m.entities.length, m.id).toBeLessThanOrEqual(1)
    expect(ENTITY_INSPECTORS.find((e) => e.id === "chunk")?.status).toBe("LOCKED")
    expect(kinds.some(([, k]) => k === "chunk")).toBe(false)
    // Comandos ligados à entidade: pertencem ao módulo que seleciona aquela entidade.
    for (const [command, binding] of Object.entries(ENTITY_BINDINGS)) {
      const owner = kinds.find(([, k]) => k === binding.kind)?.[0]
      expect(COMMAND_BY_ID.get(command)?.moduleId, command).toBe(owner)
      expect(ENTITY_INSPECTORS.find((e) => e.id === binding.kind)?.commands, command).toContain(command)
      for (const name of binding.argNames) expect(COMMAND_BY_ID.get(command)?.args.some((a) => a.name === name), `${command}.${name}`).toBe(true)
    }
    for (const e of ENTITY_INSPECTORS) for (const c of e.commands) expect(ENTITY_BINDINGS[c]?.kind, `${e.id}:${c}`).toBe(e.id)
  })

  it("DBG-35: eventos com o mesmo efeito de um comando de domínio só aparecem no domínio; nenhum evento bloqueado é disparável", () => {
    expect(Object.keys(EVENT_EQUIVALENTS).sort()).toEqual(["budgetShock", "exodus", "migrationWave"])
    for (const [id, eq] of Object.entries(EVENT_EQUIVALENTS)) {
      expect(EVENTS.find((e) => e.id === id)?.status, id).toBe("IMPLEMENTED")
      expect(commandPlacement(eq.command).kind, eq.command).toBe("form")
      expect(eventTarget(id), id).toEqual({ moduleId: COMMAND_BY_ID.get(eq.command)!.moduleId, commandId: eq.command })
    }
    expect(triggerableEventIds()).toEqual(["roadDamage"])
    for (const e of EVENTS.filter((x) => x.status === "LOCKED")) expect(triggerableEventIds()).not.toContain(e.id)
    // O registro (contrato) não mudou: o servidor continua aceitando os 4 eventos.
    expect(COMMAND_BY_ID.get("event.trigger")?.args.find((a) => a.name === "eventId")?.options?.map((o) => o.value)).toEqual(["budgetShock", "roadDamage", "migrationWave", "exodus"])
  })

  it("DBG-36: controles bloqueados não se repetem entre módulos nem repetem um módulo bloqueado", () => {
    const names = MODULES.flatMap((m) => (m.lockedControls ?? []).map((c) => c.name.toLowerCase()))
    expect(new Set(names).size).toBe(names.length)
    const owners = (needle: RegExp) => MODULES.filter((m) => (m.lockedControls ?? []).some((c) => needle.test(c.name))).map((m) => m.id)
    expect(owners(/replay|retroceder|rebobinar/i)).toEqual(["debug.snapshots"])
    expect(owners(/KD-06/)).toEqual(["roads.maintenance"])
    expect(owners(/imigra|emigra/i)).toEqual([]) // módulo bloqueado population.migration
    expect(owners(/reparo/i)).toEqual([]) // módulo bloqueado services.operations
    expect(owners(/falhas/i)).toEqual([])
    expect(MODULE_BY_ID.get("population.migration")?.status).toBe("LOCKED")
    expect(MODULE_BY_ID.get("services.operations")?.description).toMatch(/falhas das redes.*reparo de vias/)
  })

  it("DBG-37: a matriz de localização cobre cada comando, parâmetro, evento e entidade exatamente uma vez", () => {
    const rows = placementMatrix()
    const key = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`
    expect(new Set(rows.map(key)).size).toBe(rows.length)
    expect(rows.filter((r) => r.kind === "comando")).toHaveLength(COMMANDS.length)
    expect(rows.filter((r) => r.kind === "parâmetro")).toHaveLength(PARAMETERS.length)
    expect(rows.filter((r) => r.kind === "evento")).toHaveLength(EVENTS.length)
    expect(rows.filter((r) => r.kind === "entidade")).toHaveLength(ENTITY_INSPECTORS.length)
    for (const r of rows) expect(MODULE_BY_ID.has(r.moduleId), `${key(r)} → ${r.moduleId}`).toBe(true)
  })
})
