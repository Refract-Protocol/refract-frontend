/**
 * RealtimeConnectionStatus — connection status indicator for the Navbar.
 *
 * Shows a coloured dot + label reflecting the current realtime health.
 * While the circuit breaker is open, it shows a "REST only" pill.
 * Reduced-motion environments fall back to a static indicator.
 */
"use client";

import { useEffect, useState } from "react";
import { realtimeClient } from "@/lib/realtime/client";
import type { RealtimeHealth } from "@/lib/realtime/health";
import type { CircuitState } from "@/lib/realtime/circuitBreaker";

export interface RealtimeConnectionStatusProps {
  /** Override the client for stories and tests. */
  client?: typeof realtimeClient;
}

type DisplayState =
  | "connected"
  | "connecting"
  | "reconnecting"
  | "degraded"
  | "error"
  | "disconnected"
  | "rest-only";

function toDisplayState(health: RealtimeHealth, circuit: CircuitState): DisplayState {
  if (circuit === "open") return "rest-only";
  if (health === "healthy") return "connected";
  if (health === "degraded") return "degraded";
  if (health === "disconnected") return "disconnected";
  return "error";
}

const LABEL: Record<DisplayState, string> = {
  connected: "Connected",
  connecting: "Connecting",
  reconnecting: "Reconnecting",
  degraded: "Degraded",
  error: "Disconnected",
  disconnected: "Stream stopped",
  "rest-only": "REST only",
};

const DOT_CLASS: Record<DisplayState, string> = {
  connected: "bg-pm-green",
  connecting: "bg-pm-amber animate-pulse",
  reconnecting: "bg-pm-amber animate-pulse",
  degraded: "bg-pm-amber",
  error: "bg-pm-red",
  disconnected: "bg-pm-red",
  "rest-only": "bg-pm-violet",
};

const TEXT_CLASS: Record<DisplayState, string> = {
  connected: "text-pm-green",
  connecting: "text-pm-amber",
  reconnecting: "text-pm-amber",
  degraded: "text-pm-amber",
  error: "text-pm-red",
  disconnected: "text-pm-red",
  "rest-only": "text-pm-violet",
};

export function RealtimeConnectionStatus({
  client = realtimeClient,
}: RealtimeConnectionStatusProps) {
  const [health, setHealth] = useState<RealtimeHealth>(() => client.health.get());
  const [circuit, setCircuit] = useState<CircuitState>(() => client.getCircuitState?.() ?? "closed");

  useEffect(() => {
    const offHealth = client.health.subscribe(() => {
      setHealth(client.health.get());
    });
    const offCircuit =
      typeof client.onCircuitStateChange === "function"
        ? client.onCircuitStateChange(setCircuit)
        : undefined;

    return () => {
      offHealth();
      offCircuit?.();
    };
  }, [client]);

  const display = toDisplayState(health, circuit);
  const dot = DOT_CLASS[display];
  const text = TEXT_CLASS[display];
  const canRetry = display === "disconnected";

  const handleRetry = () => {
    client.connect?.();
  };

  return (
    <div
      role="status"
      aria-label={`Realtime connection: ${LABEL[display]}`}
      className="flex items-center gap-1.5 select-none"
    >
      <span
        className={`inline-block h-2 w-2 rounded-full ${dot}`}
        aria-hidden="true"
      />
      <span className={`text-xs font-medium ${text}`}>{LABEL[display]}</span>
      {canRetry && (
        <button
          type="button"
          onClick={handleRetry}
          className="ml-1 rounded border border-pm-red/40 px-1.5 py-0.5 text-xs font-medium text-pm-red hover:bg-pm-red/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-pm-red"
          aria-label="Retry realtime connection"
        >
          Retry
        </button>
      )}
    </div>
  );
}
