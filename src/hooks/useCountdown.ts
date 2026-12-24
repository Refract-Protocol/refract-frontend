"use client";

import { useEffect, useRef, useState } from "react";

export const DEFAULT_TICK_MS = 60_000;

/**
 * Counts down to `target` (ms epoch). `remainingMs` is clamped at zero;
 * `expired` and `hasElapsed` both flip to true once the target has passed.
 * The interval is cleared as soon as the countdown reaches zero so it never
 * ticks past zero or reports negative values.
 *
 * The initial remaining value is computed synchronously so server-rendered
 * markup matches the first client render; the real clock is only read inside
 * effects.
 */
export function useCountdown(
  target: number,
  tickIntervalMs: number = DEFAULT_TICK_MS,
): { remainingMs: number; expired: boolean; hasElapsed: boolean } {
  const [remainingMs, setRemainingMs] = useState(() => Math.max(0, target - Date.now()));
  const [hasElapsed, setHasElapsed] = useState(() => target - Date.now() <= 0);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    // If the target is already in the past, skip setting up an interval.
    if (target - Date.now() <= 0) {
      setRemainingMs(0);
      setHasElapsed(true);
      return;
    }

    const tick = () => {
      const next = Math.max(0, target - Date.now());
      setRemainingMs(next);
      if (next <= 0) {
        setHasElapsed(true);
        if (intervalRef.current !== null) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      }
    };

    tick();

    // Don't start an interval if the first tick already expired the countdown.
    if (target - Date.now() > 0) {
      intervalRef.current = setInterval(tick, tickIntervalMs);
    }

    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [target, tickIntervalMs]);

  return { remainingMs, expired: hasElapsed, hasElapsed };
}
