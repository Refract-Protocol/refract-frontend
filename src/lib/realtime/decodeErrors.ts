/**
 * Lightweight event channel for realtime decode failures.
 *
 * The client publishes here whenever a frame cannot be decoded; the
 * RealtimeInspector (dev-only) subscribes to surface the failure.
 *
 * The raw payload is never included in the event — only the topic name and
 * sequence number from the frame envelope (see docs/realtime-protocol.md).
 * Payloads can contain wallet addresses; keeping them out of the inspector
 * log is consistent with the scrubbing policy in src/lib/monitoring/scrub.ts.
 */

export interface DecodeErrorEvent {
  /** Topic from the frame envelope, or 'unknown' when the envelope itself was malformed. */
  topic: string;
  /** Sequence number (`seq` field) from the frame envelope, or null when unavailable. */
  seq: number | null;
  /** Human-readable failure reason. Never includes the raw payload. */
  reason: string;
}

type DecodeErrorHandler = (event: DecodeErrorEvent) => void;

const handlers = new Set<DecodeErrorHandler>();

/** Emit a decode failure. Called by the realtime client; never includes raw payload data. */
export function emitDecodeError(event: DecodeErrorEvent): void {
  for (const handler of handlers) {
    try {
      handler(event);
    } catch {
      // Inspector bugs must not affect the connection.
    }
  }
}

/** Subscribe to decode failure events. Returns an unsubscribe function. */
export function onDecodeError(handler: DecodeErrorHandler): () => void {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}
