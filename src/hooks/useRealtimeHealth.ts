import { useEffect, useRef, useState } from 'react';

export type RealtimeHealth =
  | 'connecting'
  | 'healthy'
  | 'degraded'
  | 'offline'
  | 'disconnected';

export interface UseRealtimeHealthOptions {
  /** Milliseconds without a frame/heartbeat before the connection is considered degraded. */
  degradedAfterMs?: number;
  /** Milliseconds without a frame/heartbeat before the connection is considered offline. */
  offlineAfterMs?: number;
  /**
   * Terminal transport status. When the transport reports `disconnected` (its
   * reconnect budget is spent), health is reported as `disconnected` instead of
   * a perpetual connecting/reconnecting state.
   */
  transportStatus?: string;
}

export interface RealtimeHealthState {
  /** Current health status. `connecting` means no frame has been observed yet. */
  status: RealtimeHealth;
  /** Age of the last observed frame/heartbeat in milliseconds, or null if none yet. */
  lastMessageAgeMs: number | null;
  /**
   * Records a received frame or heartbeat, resetting the staleness clock.
   * Call this from the transport event handler (e.g. inside an `onmessage` listener).
   */
  recordFrame: () => void;
}

const DEFAULT_DEGRADED_AFTER_MS = 15_000;
const DEFAULT_OFFLINE_AFTER_MS = 45_000;
/** How often the hook re-evaluates staleness. */
const EVAL_INTERVAL_MS = 5_000;

/**
 * Tracks realtime connection health based on the last observed frame or heartbeat.
 *
 * Returns `connecting` until the first frame/heartbeat is observed (fixing the
 * previous bug where a socket that had never connected reported `healthy`), then
 * transitions to `healthy`, `degraded`, or `offline` based on elapsed time.
 *
 * @example
 * const { status, recordFrame } = useRealtimeHealth();
 * // Call recordFrame() each time a message or heartbeat arrives.
 */
export function useRealtimeHealth(
  options: UseRealtimeHealthOptions = {},
): RealtimeHealthState {
  const {
    degradedAfterMs = DEFAULT_DEGRADED_AFTER_MS,
    offlineAfterMs = DEFAULT_OFFLINE_AFTER_MS,
    transportStatus,
  } = options;

  const [status, setStatus] = useState<RealtimeHealth>('connecting');
  const [lastMessageAgeMs, setLastMessageAgeMs] = useState<number | null>(null);
  const lastSeenRef = useRef<number | null>(null);

  const evaluate = () => {
    const lastSeen = lastSeenRef.current;
    if (lastSeen === null) {
      // No frame has ever arrived — the socket has never successfully connected.
      setStatus('connecting');
      setLastMessageAgeMs(null);
      return;
    }

    const elapsed = Date.now() - lastSeen;
    setLastMessageAgeMs(elapsed);

    if (elapsed >= offlineAfterMs) {
      setStatus('offline');
    } else if (elapsed >= degradedAfterMs) {
      setStatus('degraded');
    } else {
      setStatus('healthy');
    }
  };

  useEffect(() => {
const evaluate = () => {
      if (transportStatus === 'disconnected') {
        setHealth('disconnected');
        return;
      }

      const lastSeen = lastSeenRef.current;
      if (lastSeen === null) {
        setHealth('connecting');
        return;
      }

      const elapsed = Date.now() - lastSeen;
      if (elapsed >= offlineAfterMs) {
        setHealth('offline');
      } else if (elapsed >= degradedAfterMs) {
        setHealth('degraded');
      } else {
        setHealth('healthy');
      }
    };

    // Run immediately so callers see a fresh value on mount, then poll.
    evaluate();
    const id = setInterval(evaluate, EVAL_INTERVAL_MS);
    return () => clearInterval(id);
    // evaluate is defined in render scope; re-creating it on threshold changes
    // is intentional so stale closures never apply old thresholds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [degradedAfterMs, offlineAfterMs]);

  const recordFrame = () => {
    lastSeenRef.current = Date.now();
    // Evaluate immediately so the status badge updates on the next render
    // rather than waiting up to EVAL_INTERVAL_MS.
    evaluate();
  };

  return { ...snapshot, status, lastMessageAgeMs, recordFrame };
}
