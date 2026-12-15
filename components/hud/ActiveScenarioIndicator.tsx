"use client"

import { useEffect, useState } from "react"
import { FlaskConical, Pause } from "lucide-react"

import { useGame } from "@/hooks/useGame"
import { sourceNow } from "@/lib/debug/activeScenario"
import { createGameClock } from "@/lib/game/clock"

// Indicador discreto de "cenário experimental ativo" (02.1 — integração).
// Visível com o F4 aberto ou fechado: enquanto ele aparece, TUDO o que o jogo
// mostra e todas as ações vão para o cenário; a cidade oficial está intacta.
// "Sair" volta à cidade oficial (o cenário continua salvo no servidor).
export function ActiveScenarioIndicator() {
  const { source, city, exitScenario } = useGame()
  const [now, setNow] = useState(() => Date.now())
  const running = source.kind === "scenario" && !source.paused

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(id)
  }, [running])

  if (source.kind !== "scenario") return null
  const clock = city?.clockStartedAt ? createGameClock(city.clockStartedAt, sourceNow(now)) : null
  const label = clock ? `Dia ${clock.day} ${String(clock.hour).padStart(2, "0")}:${String(clock.minute).padStart(2, "0")}` : source.label

  return (
    <div
      className="pointer-events-auto fixed bottom-28 right-4 z-[100] flex max-w-[min(92vw,360px)] items-center gap-1.5 rounded-full border border-amber-500/40 bg-card/95 py-0.5 pl-2.5 pr-1 text-[10px] font-medium text-amber-200 shadow-xl backdrop-blur"
      data-testid="active-scenario-indicator"
      data-scenario-id={source.id}
      data-paused={source.paused ? "true" : "false"}
      title={`Cenário experimental ativo (rev ${source.revision}). Tudo o que você vê e faz vai para o cenário; a cidade oficial não é alterada.`}
    >
      <FlaskConical className="size-3 shrink-0 text-amber-400" aria-hidden />
      <span className="shrink-0 uppercase tracking-wide text-amber-300/90">Cenário</span>
      <span className="min-w-0 truncate text-foreground">{source.name}</span>
      <span className="shrink-0 font-mono text-sky-300/90" data-testid="active-scenario-clock">{label}</span>
      <span className="flex shrink-0 items-center font-mono text-muted-foreground" data-testid="active-scenario-speed">
        {source.paused ? <><Pause className="size-3" aria-hidden />pausado</> : `${source.speed}×`}
      </span>
      <button
        type="button"
        onClick={exitScenario}
        aria-label="Sair do cenário experimental"
        className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[9px] text-foreground hover:bg-white/20"
      >
        Sair
      </button>
    </div>
  )
}
