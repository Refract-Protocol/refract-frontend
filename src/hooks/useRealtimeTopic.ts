"use client";

import { useEffect, useRef, useState } from "react";
import { realtimeClient, type FrameMeta, type RealtimeClient } from "@/lib/realtime/client";
import type { Interest, Topic, TopicName, TopicPayloads } from "@/lib/realtime/contract";
import type { RealtimeError } from "@/lib/realtime/errors";
import { validateRealtimePreferenceTopic } from "@/hooks/useRealtimePreference";

export interface UseRealtimeTopicOptions<T = unknown> {
  /** Skip subscribing (e.g. no wallet connected for an account-scoped topic). */
  enabled?: boolean;
  /** For account-scoped consumers: only accept frames for this account. */
  account?: string | null;
  client?: RealtimeClient;
  select?: (payload: unknown) => T | null;
  onEvent?: (value: T, meta?: FrameMeta) => void;
  /** Notified with the normalized error whenever the topic degrades. */
  onError?: (error: RealtimeError) => void;
}

export interface RealtimeTopicState<T> {
  value: T | undefined;
  latest: T | null;
  stale: boolean;
  receivedAt: number | undefined;
  source: string | undefined;
  sequence: number | undefined;
  status: string;
  degraded: boolean;
  /** Normalized error for the current degraded state, if any. */
  error: RealtimeError | null;
}

/**
 * SSR-safe guard: realtime is only available in the browser. Returns false
 * during server rendering / static generation so callers never touch browser
 * globals (WebSocket, EventSource, window, sessionStorage) on the server.
 */
export function isRealtimeAvailable(): boolean {
  return typeof window !== "undefined";
}

export function useRealtimeTopic<T extends TopicName>(
  topic: T,
  onFrame: (payload: TopicPayloads[T], meta: FrameMeta) => void,
  options?: UseRealtimeTopicOptions<TopicPayloads[T]>
): void;
export function useRealtimeTopic<T = unknown>(
  topic: TopicName,
  options?: UseRealtimeTopicOptions<T>
): RealtimeTopicState<T>;
export function useRealtimeTopic<T = unknown>(
  topic: TopicName,
  arg2?: ((payload: any, meta: FrameMeta) => void) | UseRealtimeTopicOptions<T>,
  arg3?: UseRealtimeTopicOptions<any>
): RealtimeTopicState<T> | void {
  const isCallbackOverload = typeof arg2 === "function";
  const onFrame = isCallbackOverload ? arg2 : undefined;
  const options: UseRealtimeTopicOptions<T> = (isCallbackOverload ? arg3 : arg2) ?? {};
  const { enabled = true, account, client = realtimeClient } = options;

  validateRealtimePreferenceTopic(topic);

  const handlerRef = useRef(onFrame);
  handlerRef.current = onFrame;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // Stable default until effects run: never read browser-backed caches during
  // SSR or the initial render, avoiding hydration mismatches.
  const [state, setState] = useState<RealtimeTopicState<T>>(() => ({
    value: undefined,
    latest: null,
    stale: false,
    receivedAt: undefined,
    source: undefined,
    sequence: undefined,
    status: "idle",
    degraded: false,
    error: null,
  }));

  // Track the circuit breaker so the hook can fall back to REST-only while open.
  const [circuitOpen, setCircuitOpen] = useState(
    () => client.isCircuitOpen?.() ?? false,
  );
  useEffect(() => {
    if (typeof client.onCircuitStateChange !== "function") return;
    return client.onCircuitStateChange((state) => {
      setCircuitOpen(state === "open");
    });
  }, [client]);

  useEffect(() => {
    if (!enabled || circuitOpen) return;
    return client.subscribe(topic as TopicName, (payload, meta) => {
      if (meta && (meta.epoch !== client.getEpoch() || client.isScopeChanging())) return;
      if (meta && account !== undefined && meta.scope.account !== account) return;
      if (handlerRef.current) {
        handlerRef.current(payload, meta);
        return;
      }
      const { select, onEvent } = optionsRef.current;
      const value = select ? select(payload) : (payload as T);
      if (value === null || value === undefined) return;
      const latest = client.getLastValue?.<T>(topic);
      setState({
        value,
        latest: value,
        stale: false,
        receivedAt: latest?.receivedAt ?? Date.now(),
        source: latest?.source,
        sequence: latest?.sequence,
        status: "connected",
        degraded: false,
        error: null,
      });
      onEvent?.(value, meta);
    });
  }, [client, topic, enabled, account, circuitOpen]);

  // Surface normalized errors emitted by the transport boundary. Non-retryable
  // errors stop auto-reconnect (handled by the client) and are exposed here so
  // the UI can render the matching degraded state.
  useEffect(() => {
    if (!enabled || !isRealtimeAvailable()) return;
    const subscribeErrors = client.onError;
    if (typeof subscribeErrors !== "function") return;
    return subscribeErrors.call(client, (error: RealtimeError) => {
      setState((prev) => ({
        ...prev,
        stale: true,
        status: error.retryable ? "reconnecting" : "degraded",
        degraded: true,
        error,
      }));
      optionsRef.current.onError?.(error);
    });
  }, [client, enabled]);

  if (!isCallbackOverload) return state;
}

/** Fixed refresh window: continuous traffic cannot postpone REST refresh forever. */
export function useRealtimeRevision(topic: Topic, _interest: Interest | null) {
  const [revision, setRevision] = useState(0);
  const pending = useRef<ReturnType<typeof setTimeout>>();
  useRealtimeTopic(topic, {
    onEvent: () => {
      if (pending.current !== undefined) return;
      pending.current = setTimeout(() => {
        pending.current = undefined;
        setRevision((n) => n + 1);
      }, 100);
    },
  });
  useEffect(() => () => clearTimeout(pending.current), []);
  return revision;
}
