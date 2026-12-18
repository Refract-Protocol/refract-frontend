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

const DEFAULT_DEGRADED_AFTER_MS = 15_000;
const DEFAULT_OFFLINE_AFTER_MS = 45_000;

/**
 * Tracks realtime connection health based on the last observed frame or heartbeat.
 *
 * The hook reports `connecting` until the first frame/heartbeat is observed, then
 * transitions to `healthy`, `degraded`, or `offline` based on elapsed time.
 */
export function useRealtimeHealth(
  options: UseRealtimeHealthOptions = {},
): RealtimeHealth {
  const {
    degradedAfterMs = DEFAULT_DEGRADED_AFTER_MS,
    offlineAfterMs = DEFAULT_OFFLINE_AFTER_MS,
    transportStatus,
  } = options;

  const [health, setHealth] = useState<RealtimeHealth>('connecting');
  const lastSeenRef = useRef<number | null>(null);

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

  return { ...snapshot, lastMessageAgeMs };
}
