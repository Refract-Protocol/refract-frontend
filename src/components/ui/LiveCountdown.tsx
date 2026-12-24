"use client";

import { useEffect, useRef } from "react";
import { useCountdown, DEFAULT_TICK_MS } from "@/hooks/useCountdown";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { formatDuration, formatFullDateTime } from "@/lib/format";

interface LiveCountdownProps {
  /** Target moment, ms since epoch. */
  target: number;
  /** Re-render cadence; defaults to once a minute. */
  tickIntervalMs?: number;
  /** Shown instead of a negative countdown once the target has passed, e.g. "Unlocked". */
  expiredLabel?: string;
  /**
   * @deprecated Kept for backwards compatibility. The countdown is never a
   * live region; remaining time is exposed via a coarse `aria-label` that is
   * readable on demand instead of announced on every tick.
   */
  announce?: boolean;
  /** Fired exactly once when the countdown reaches zero. */
  onComplete?: () => void;
  className?: string;
}

/**
 * Ticking "3 days, 4 hours remaining" display. The ticking state lives in
 * this leaf so parents don't re-render each tick. The full-precision date is
 * always available via `title` and visually-hidden text.
 */
export function LiveCountdown({
  target,
  tickIntervalMs = DEFAULT_TICK_MS,
  expiredLabel = "Expired",
  announce = false,
  onComplete,
  className,
}: LiveCountdownProps) {
  const { remainingMs, expired, hasElapsed } = useCountdown(target, tickIntervalMs);
  const full = formatFullDateTime(target);
  const firedRef = useRef(false);
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (!hasElapsed || firedRef.current) return;
    firedRef.current = true;
    onComplete?.();
  }, [hasElapsed, onComplete]);

  // Coarse, on-demand description: whole minutes remaining, so the label
  // changes at most once a minute rather than on every tick.
  const minutesRemaining = Math.max(0, Math.ceil(remainingMs / 60_000));
  const coarseLabel = expired
    ? expiredLabel
    : `${minutesRemaining} ${minutesRemaining === 1 ? "minute" : "minutes"} remaining`;

  return (
    <time
      dateTime={new Date(target).toISOString()}
      title={full}
      aria-label={coarseLabel}
      tabIndex={undefined}
      className={className}
      data-reduced-motion={prefersReducedMotion ? "true" : undefined}
    >
      {expired ? expiredLabel : `${formatDuration(remainingMs)} remaining`}
      <span className="sr-only"> ({full})</span>
    </time>
  );
}
