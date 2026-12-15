"use client"

import {
  useEffect,
  useMemo,
  useState,
} from "react"

import {
  createGameClock,
  DEFAULT_GAME_CLOCK_CONFIG,
  type GameClock,
} from "@/lib/game/clock"
import { sourceNow } from "@/lib/debug/activeScenario"

export function useGameClock(
  clockStartedAt: number | null,
): GameClock | null {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!clockStartedAt) {
      return
    }

    const interval =
      window.setInterval(
        () => setNow(Date.now()),
        1000,
      )

    return () => {
      window.clearInterval(interval)
    }
  }, [clockStartedAt])

  return useMemo(
    () =>
      clockStartedAt
        ? createGameClock(
            clockStartedAt,
            sourceNow(now), // fonte ativa (02.1): cenário usa o instante virtual
            DEFAULT_GAME_CLOCK_CONFIG,
          )
        : null,
    [clockStartedAt, now],
  )
}
