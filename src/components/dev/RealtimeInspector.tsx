'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { realtimeClient } from '@/lib/realtime/client';
import { onDecodeError } from '@/lib/realtime/decodeErrors';
import { useRealtimeHealth } from '@/hooks/useRealtimeHealth';
import { getCacheStats } from '@/lib/api/requestCache';

export type RealtimeDirection = 'in' | 'out';

export interface RealtimeInspectorMessage {
  id: string;
  topic: string;
  sequence: number | null;
  timestamp: number;
  direction: RealtimeDirection;
  payload: unknown;
  merged?: unknown;
}

export interface RealtimeStateTransition {
  state: string;
  at: number;
}

export interface RealtimeDecodeFailure {
  id: string;
  /** Topic named in the envelope, or 'unknown' when the envelope itself was malformed. */
  topic: string;
  /** Sequence number from the frame envelope (`seq` field per realtime-protocol.md). */
  sequence: number | null;
  timestamp: number;
  /** Human-readable decode failure reason. The raw payload is never included. */
  reason: string;
}

const MAX_LOG_LENGTH = 100;
const MAX_FRAME_BUFFER = 200;
const MAX_DECODE_FAILURES = 50;
const MAX_STATE_HISTORY = 20;
const MAX_PAYLOAD_CHARS = 500;
const STATS_POLL_MS = 1000;

function isDev(): boolean {
  return process.env.NODE_ENV !== 'production';
}

function safeStringify(value: unknown): string {
  if (value === undefined) return '';
  try {
    const seen = new WeakSet<object>();
    const json = JSON.stringify(
      value,
      (key, val) => {
        if (key === 'token' || key === 'auth' || key === 'authorization') return '[redacted]';
        if (typeof val === 'object' && val !== null) {
          if (seen.has(val)) return '[circular]';
          seen.add(val);
        }
        return val;
      },
      2,
    );
    if (json === undefined) return String(value);
    return json.length > MAX_PAYLOAD_CHARS ? `${json.slice(0, MAX_PAYLOAD_CHARS)}…` : json;
  } catch {
    return '[unserializable]';
  }
}

function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleTimeString()}.${String(d.getMilliseconds()).padStart(3, '0')}`;
}

function appendBounded(
  prev: RealtimeInspectorMessage[],
  next: RealtimeInspectorMessage,
): RealtimeInspectorMessage[] {
  const merged = [...prev, next];
  return merged.length > MAX_FRAME_BUFFER
    ? merged.slice(merged.length - MAX_FRAME_BUFFER)
    : merged;
}

function appendTransition(
  prev: RealtimeStateTransition[],
  next: RealtimeStateTransition,
): RealtimeStateTransition[] {
  const merged = [...prev, next];
  return merged.length > MAX_STATE_HISTORY
    ? merged.slice(merged.length - MAX_STATE_HISTORY)
    : merged;
}

function appendFailure(
  prev: RealtimeDecodeFailure[],
  next: RealtimeDecodeFailure,
): RealtimeDecodeFailure[] {
  const merged = [...prev, next];
  return merged.length > MAX_DECODE_FAILURES
    ? merged.slice(merged.length - MAX_DECODE_FAILURES)
    : merged;
}

export function RealtimeInspector() {
  const [messages, setMessages] = useState<RealtimeInspectorMessage[]>([]);
  const [stateHistory, setStateHistory] = useState<RealtimeStateTransition[]>([]);
  const [decodeFailures, setDecodeFailures] = useState<RealtimeDecodeFailure[]>([]);
  const [view, setView] = useState<'raw' | 'merged' | 'errors'>('raw');
  const [open, setOpen] = useState(false);
  const [cacheStats, setCacheStats] = useState(() => getCacheStats());
  const [stateHistory, setStateHistory] = useState<RealtimeStateTransition[]>([]);
  const [healthSnapshot, setHealthSnapshot] = useState(() => realtimeClient.health.getSnapshot());
  const counterRef = useRef(0);
  const health = useRealtimeHealth();
  const currentState = health.status;

  useEffect(() => {
    if (!isDev()) return;
    setStateHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.state === currentState) return prev;
      return appendTransition(prev, { state: currentState, at: Date.now() });
    });
  }, [currentState]);

  useEffect(() => {
    if (!isDev()) return;
    const client = realtimeClient as unknown as {
      on?: (event: string, handler: (payload: unknown) => void) => () => void;
      off?: (event: string, handler: (payload: unknown) => void) => void;
    };
    if (typeof client.on !== 'function') return;

    const handle = (direction: RealtimeDirection) => (payload: unknown) => {
      const record = (payload ?? {}) as Record<string, unknown>;
      const topic = typeof record.topic === 'string' ? record.topic : 'unknown';
      const sequence = typeof record.sequence === 'number' ? record.sequence : null;
      const timestamp = typeof record.timestamp === 'number' ? record.timestamp : Date.now();
      counterRef.current += 1;
      const entry: RealtimeInspectorMessage = {
        id: `${timestamp}-${counterRef.current}`,
        topic,
        sequence,
        timestamp,
        direction,
        payload: record.payload ?? record,
        merged: record.merged,
      };
      setMessages((prev) => appendBounded(prev, entry));
    };

    /**
     * Subscribe to decode failure events emitted by the realtime client.
     * Only topic + seq are reported — the raw payload is never forwarded
     * (may contain wallet addresses per src/lib/monitoring/scrub.ts).
     */
    const unsubErr = onDecodeError((event) => {
      counterRef.current += 1;
      const failure: RealtimeDecodeFailure = {
        id: `err-${Date.now()}-${counterRef.current}`,
        topic: event.topic,
        sequence: event.seq,
        timestamp: Date.now(),
        reason: event.reason,
      };
      setDecodeFailures((prev) => appendFailure(prev, failure));
      console.warn(
        `[RealtimeInspector] decode failure on topic "${event.topic}"${event.seq !== null ? ` seq=${event.seq}` : ''}: ${event.reason}`,
      );
    });

    const onIn = handle('in');
    const onOut = handle('out');
    const unsubIn = client.on('message', onIn);
    const unsubOut = client.on('send', onOut);

    return () => {
      if (typeof unsubIn === 'function') unsubIn();
      else client.off?.('message', onIn);
      if (typeof unsubOut === 'function') unsubOut();
      else client.off?.('send', onOut);
      unsubErr();
    };
  }, []);

  useEffect(() => {
    if (!isDev()) return;
    const id = setInterval(() => setCacheStats(getCacheStats()), STATS_POLL_MS);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!isDev()) return;
    return realtimeClient.health.subscribe(() => {
      setHealthSnapshot(realtimeClient.health.getSnapshot());
    });
  }, []);

  const snapshot = useMemo(() => messages.slice(), [messages]);
  const decodedPayloads = useMemo(
    () => messages.map((message) => ({
      ...message,
      displayPayload: safeStringify(view === 'merged' ? message.merged ?? message.payload : message.payload),
    })),
    [messages, view],
  );

  if (!isDev()) return null;

  return (
    <div
      data-testid="realtime-inspector"
      style={{
        position: 'fixed',
        right: 12,
        bottom: 12,
        width: 420,
        maxHeight: '60vh',
        display: 'flex',
        flexDirection: 'column',
        background: '#111',
        color: '#eee',
        fontFamily: 'monospace',
        fontSize: 11,
        border: '1px solid #333',
        borderRadius: 6,
        zIndex: 9999,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 8px',
          borderBottom: '1px solid #333',
        }}
      >
        <span>
          Realtime Inspector · {currentState}
        </span>
        <span style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={() => setView('raw')} disabled={view === 'raw'}>
            Raw
          </button>
          <button type="button" onClick={() => setView('merged')} disabled={view === 'merged'}>
            Merged
          </button>
          <button
            type="button"
            onClick={() => setView('errors')}
            disabled={view === 'errors'}
            style={decodeFailures.length > 0 ? { color: '#f87171' } : undefined}
          >
            Errors{decodeFailures.length > 0 ? ` (${decodeFailures.length})` : ''}
          </button>
          <button type="button" onClick={() => setOpen((v) => !v)}>
            {open ? 'Hide' : 'Show'}
          </button>
        </span>
      </div>
      <div
        data-testid="realtime-inspector-cache-stats"
        style={{
          display: 'flex',
          gap: 12,
          padding: '4px 8px',
          borderBottom: '1px solid #333',
          opacity: 0.85,
        }}
      >
        <span>Cache hits: {cacheStats.hits}</span>
        <span>misses: {cacheStats.misses}</span>
        <span>size: {cacheStats.size}</span>
      </div>
      <div
        data-testid="realtime-inspector-connection-stats"
        style={{
          display: 'flex',
          gap: 12,
          padding: '4px 8px',
          borderBottom: '1px solid #333',
          opacity: 0.85,
        }}
      >
        <span>attempts: {healthSnapshot.attemptCount}</span>
        <span>
          uptime:{' '}
          {healthSnapshot.connectedAt !== null
            ? `${Math.round((Date.now() - healthSnapshot.connectedAt) / 1000)}s`
            : healthSnapshot.sessionUptimeMs !== null
              ? `last ${Math.round(healthSnapshot.sessionUptimeMs / 1000)}s`
              : '—'}
        </span>
        <span>transport: {healthSnapshot.transport}</span>
      </div>
      {open && (
        <div style={{ overflowY: 'auto', padding: 6 }}>
          <div
            data-testid="realtime-inspector-state-history"
            style={{ borderBottom: '1px solid #333', paddingBottom: 6, marginBottom: 6 }}
          >
            <div style={{ opacity: 0.6, marginBottom: 4 }}>State history</div>
            {stateHistory.length === 0 ? (
              <div style={{ opacity: 0.6 }}>No state transitions yet.</div>
            ) : (
              stateHistory.map((entry, index) => (
                <div key={`${entry.at}-${index}`} style={{ display: 'flex', gap: 6 }}>
                  <span style={{ opacity: 0.6 }}>{formatTimestamp(entry.at)}</span>
                  <span>{entry.state}</span>
                </div>
              ))
            )}
          </div>
          {view === 'errors' ? (
            <div data-testid="realtime-inspector-decode-failures">
              <div style={{ opacity: 0.6, marginBottom: 4 }}>Decode failures</div>
              {decodeFailures.length === 0 ? (
                <div style={{ opacity: 0.6 }}>No decode failures.</div>
              ) : (
                decodeFailures.map((f) => (
                  <div
                    key={f.id}
                    style={{ borderBottom: '1px solid #222', padding: '4px 0', color: '#f87171' }}
                  >
                    <div>
                      <strong>✗</strong> {f.topic}
                      {f.sequence !== null ? ` seq=${f.sequence}` : ''}{' '}
                      <span style={{ opacity: 0.6 }}>{formatTimestamp(f.timestamp)}</span>
                    </div>
                    <div style={{ opacity: 0.8 }}>{f.reason}</div>
                  </div>
                ))
              )}
            </div>
          ) : snapshot.length === 0 ? (
            <div style={{ opacity: 0.6 }}>No messages yet.</div>
          ) : (
            decodedPayloads.map((msg) => (
              <div key={msg.id} style={{ borderBottom: '1px solid #222', padding: '4px 0' }}>
                <div>
                  <strong>{msg.direction === 'in' ? '←' : '→'}</strong> {msg.topic}
                  {msg.sequence !== null ? ` #${msg.sequence}` : ''}{' '}
                  <span style={{ opacity: 0.6 }}>{formatTimestamp(msg.timestamp)}</span>
                </div>
                <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {msg.displayPayload}
                </pre>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default RealtimeInspector;