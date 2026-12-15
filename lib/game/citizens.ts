import type {
  Citizen,
  CitizenEducation,
  CitizenLifeStage,
} from "@/types/city"
import { DEFAULT_PRICES } from "./economy"

export function getCitizenLifeStage(
  age: number,
): CitizenLifeStage {
  if (age < 4) return "BABY"
  if (age < 12) return "CHILD"
  if (age < 18) return "TEEN"
  if (age < 65) return "ADULT"
  return "ELDERLY"
}

export function getCitizenEducation(
  age: number,
): CitizenEducation {
  if (age < 6) return "NONE"
  if (age < 12) return "ELEMENTARY"
  if (age < 18) return "HIGH_SCHOOL"
  return "NONE"
}

export function canCitizenWork(
  citizen: Citizen,
): boolean {
  return citizen.lifeStage === "ADULT"
}

export function canCitizenStudy(
  citizen: Citizen,
): boolean {
  return (
    citizen.lifeStage === "CHILD" ||
    citizen.lifeStage === "TEEN" ||
    citizen.lifeStage === "ADULT"
  )
}

export function isCitizenRetired(
  citizen: Citizen,
): boolean {
  return citizen.lifeStage === "ELDERLY"
}
export function createCitizen(
  id: string,
  name: string,
  age: number,
  homeBuildingId: string,
): Citizen {
  const lifeStage = getCitizenLifeStage(age)

  const citizenClass = age < 18 ? "LOW" : age % 5 === 0 ? "HIGH" : "MIDDLE"
  const salary = DEFAULT_PRICES.salary[citizenClass]
  const monthlyExpenses = DEFAULT_PRICES.rent[citizenClass] + DEFAULT_PRICES.consumption.market

  return {
    id,
    name,
    age,
    lifeStage,
    education: getCitizenEducation(age),
    homeBuildingId,
    employed: false,
    workState: "HOME",
    citizenClass,
    salary,
    monthlyExpenses,
    opinion: { score: 60, government: 60, economy: 60, services: 60, taxes: 60, housing: 60, education: 60, health: 60, security: 60, prevention: 60, waste: 60, transit: 60 },
  }
}

/**
 * Rota casa↔trabalho disponível agora? Implementada em lib/game/traffic.ts
 * (createCommuteRoutes) com a MESMA regra que o cliente usa para gerar o
 * veículo — assim o servidor nunca deixa alguém "em trânsito" sem que exista
 * um deslocamento possível.
 */
export interface CommuteRoutes {
  canCommute(citizen: Citizen, direction: "TO_WORK" | "TO_HOME"): boolean
}

/**
 * Transição de estágio (06:00 / 18:00). Sem `routes`: regra original. Com
 * `routes` (servidor, prompt 18): a mesma regra seguida de
 * resolveCommuteStates — uma viagem sem rota não começa.
 */
export function updateCitizenWorkStates(
  citizens: Citizen[],
  timeStage: number,
  routes?: CommuteRoutes,
): Citizen[] {
  const next = applyStageTransition(citizens, timeStage)
  return routes ? resolveCommuteStates(next, timeStage, routes, { retry: false }) : next
}

// ---------------------------------------------------------------------------
// Cidadãos sem rota (Sprint 02.1, prompt 18).
//
// Antes: quem entrava em TO_WORK / TO_HOME sem caminho viário entre casa e
// trabalho ficava em trânsito PARA SEMPRE (nenhum veículo podia nascer, logo
// nenhuma chegada; a transição de estágio mantém quem está em trânsito
// "terminando a viagem").
//
// Agora o deslocamento só existe se houver rota:
//  - TO_WORK sem rota → HOME  (a viagem não começa; ele continua em casa);
//  - TO_HOME sem rota → WORK  (continua no trabalho até haver caminho);
//  - nova tentativa (`retry`, quando a infraestrutura muda e a cada
//    transição de estágio): de DIA, quem está em casa vai ao trabalho; à
//    NOITE, quem está no trabalho volta — se agora houver rota.
// Nada de chegada fictícia (ninguém vai para o DESTINO sem viajar), ninguém é
// removido, o emprego (employed / workplaceBuildingId) não muda e nenhum
// veículo é criado aqui. Devolve o MESMO array se nada mudou.
// ---------------------------------------------------------------------------
export function resolveCommuteStates(
  citizens: Citizen[],
  timeStage: number,
  routes: CommuteRoutes,
  options: { retry: boolean },
): Citizen[] {
  let changed = false
  const next = citizens.map((citizen) => {
    if (citizen.lifeStage !== "ADULT" || !citizen.employed || !citizen.workplaceBuildingId) return citizen
    let workState = citizen.workState
    if (workState === "TO_WORK" && !routes.canCommute(citizen, "TO_WORK")) workState = "HOME"
    else if (workState === "TO_HOME" && !routes.canCommute(citizen, "TO_HOME")) workState = "WORK"
    else if (options.retry && timeStage === 1 && workState === "HOME" && routes.canCommute(citizen, "TO_WORK")) workState = "TO_WORK"
    else if (options.retry && timeStage !== 1 && workState === "WORK" && routes.canCommute(citizen, "TO_HOME")) workState = "TO_HOME"
    if (workState === citizen.workState) return citizen
    changed = true
    return { ...citizen, workState }
  })
  return changed ? next : citizens
}

function applyStageTransition(
  citizens: Citizen[],
  timeStage: number,
): Citizen[] {
  return citizens.map((citizen) => {
    if (
      citizen.lifeStage !== "ADULT" ||
      !citizen.employed ||
      !citizen.workplaceBuildingId
    ) {
      return {
        ...citizen,
        workState: "HOME",
      }
    }

    // DIA:
    // Só quem está realmente em casa começa uma nova ida ao trabalho.
    // Quem já está TO_HOME continua terminando a viagem.
    if (timeStage === 1) {
      if (citizen.workState === "HOME") {
        return {
          ...citizen,
          workState: "TO_WORK",
        }
      }

      return citizen
    }

    // NOITE:
    // Só quem já chegou ao trabalho começa o retorno.
    // Quem ainda está TO_WORK termina a viagem atual.
    if (citizen.workState === "WORK") {
      return {
        ...citizen,
        workState: "TO_HOME",
      }
    }

    return citizen
  })
}
