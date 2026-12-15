import type { Building, Citizen } from "@/types/city"
import { getBuilding } from "./buildings"
import { canCitizenWork } from "./citizens"

// ---------------------------------------------------------------------------
// Moradores e integridade referencial (KD-22, antecipado da Sprint 03 para a
// 02.1). Módulo PURO (sem Firestore, sem "server-only"): é a regra única usada
// pelas ações VACATE e DEMOLISH do motor (lib/game/server.ts), pelos cenários
// do DebugTools (que rodam o mesmo motor) e pela reconciliação administrativa
// de saves (lib/admin/orphanReconciliation.ts). Não depende de Firebase, para
// valer igual quando a persistência migrar para PostgreSQL (Sprint 00.3).
//
// Regra atual de desocupação residencial (VACATE): os moradores SAEM da
// cidade (são removidos da lista) e as vagas de emprego são redistribuídas
// entre quem fica. Não há realojamento (mecânica futura, Sprint 03).
// ---------------------------------------------------------------------------

/** Redistribui as vagas de emprego (regra inalterada; extraída de lib/game/server.ts). */
export function assignCitizensToWorkplaces(
  citizens: Citizen[],
  buildings: Building[],
): Citizen[] {
  const workplaces =
    buildings.filter(
      (building) => {
        const def =
          getBuilding(
            building.type,
          )

        return (
          !building.closed &&
          def.category !==
          "RESIDENTIAL" &&
          def.jobs > 0
        )
      },
    )

  const employedByWorkplace =
    new Map<
      string,
      number
    >()

  return citizens.map(
    (citizen) => {
      if (
        !canCitizenWork(
          citizen,
        )
      ) {
        const {
          workplaceBuildingId:
          _oldWorkplaceBuildingId,
          ...citizenWithoutWorkplace
        } = citizen

        return {
          ...citizenWithoutWorkplace,
          employed: false,
          workState: "HOME",
        }
      }

      let selectedWorkplace:
        | Building
        | undefined

      for (
        const workplace of workplaces
      ) {
        const current =
          employedByWorkplace.get(
            workplace.id,
          ) ?? 0

        const capacity =
          getBuilding(
            workplace.type,
          ).jobs

        if (
          current <
          capacity
        ) {
          selectedWorkplace =
            workplace

          break
        }
      }

      if (
        !selectedWorkplace
      ) {
        const {
          workplaceBuildingId:
          _oldWorkplaceBuildingId,
          ...citizenWithoutWorkplace
        } = citizen

        return {
          ...citizenWithoutWorkplace,
          employed: false,
          workState: "HOME",
        }
      }

      const current =
        employedByWorkplace.get(
          selectedWorkplace.id,
        ) ?? 0

      employedByWorkplace.set(
        selectedWorkplace.id,
        current + 1,
      )

      const workplaceChanged =
        citizen.workplaceBuildingId !==
        selectedWorkplace.id

      return {
        ...citizen,
        employed: true,
        workplaceBuildingId:
          selectedWorkplace.id,
        workState:
          workplaceChanged
            ? "HOME"
            : citizen.workState,
      }
    },
  )
}

/**
 * Remove os moradores das residências indicadas e redistribui as vagas que
 * eles ocupavam. Cidadãos de outras residências são preservados (apenas a
 * redistribuição de vagas os alcança, como em qualquer VACATE).
 */
export function removeResidentsOf(citizens: Citizen[], buildings: Building[], homeBuildingIds: ReadonlySet<string>): { citizens: Citizen[]; removed: Citizen[] } {
  // A redistribuição roda SEMPRE (como antes no VACATE e no DEMOLISH): demolir
  // um local de trabalho também precisa liberar/realocar as vagas.
  const removed = citizens.filter((citizen) => homeBuildingIds.has(citizen.homeBuildingId))
  const remaining = citizens.filter((citizen) => !homeBuildingIds.has(citizen.homeBuildingId))
  return { citizens: assignCitizensToWorkplaces(remaining, buildings), removed }
}

/**
 * Remove cidadãos ESPECÍFICOS (por id) e redistribui as vagas — usado pela
 * reconciliação administrativa, que só pode remover registros autorizados.
 */
export function removeCitizensById(citizens: Citizen[], buildings: Building[], citizenIds: ReadonlySet<string>): { citizens: Citizen[]; removed: Citizen[] } {
  const removed = citizens.filter((citizen) => citizenIds.has(citizen.id))
  const remaining = citizens.filter((citizen) => !citizenIds.has(citizen.id))
  return { citizens: assignCitizensToWorkplaces(remaining, buildings), removed }
}

/** Cidadãos cuja residência (homeBuildingId) não existe entre as construções. */
export function findOrphanCitizens(citizens: readonly Citizen[], buildings: readonly Building[]): Citizen[] {
  const ids = new Set(buildings.map((b) => b.id))
  return citizens.filter((citizen) => !ids.has(citizen.homeBuildingId))
}
