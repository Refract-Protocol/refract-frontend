import type { ClientMessage, Cursors } from "../topics";

export interface ConnectContext {
  /** Abort signal that fires when the transport should stop reconnecting. */
  signal?: AbortSignal;
}

export interface TransportCloseEvent {
  code: number;
  reason: string;
  /**
   * True when the transport has exhausted its reconnect budget and will not
   * attempt to reconnect on its own. The connection is now in the terminal
   * `disconnected` status until a manual `connect()`/retry is issued.
   */
  exhausted?: boolean;
}

/**
 * Lifecycle status reported by a realtime transport.
 *
 * - `connecting`: initial connection attempt in progress.
 * - `open`: connected and streaming.
 * - `reconnecting`: a reconnect attempt is in progress (or scheduled).
 * - `disconnected`: terminal state — the reconnect budget is spent and the
 *   transport will not retry on its own. Remains `disconnected` until a
 *   manual `connect()`/retry is issued.
 */
export type TransportStatus =
  | "connecting"
  | "open"
  | "reconnecting"
  | "disconnected";

export interface TransportCloseInfo extends TransportCloseEvent {
  /** The server rejected our credentials; reconnecting will not help. */
  auth?: boolean;
  /** The server does not offer this transport at all (e.g. 404); try the next tier. */
  unsupported?: boolean;
  /** The server is rate limiting us (HTTP 429); back off harder before retrying. */
  rateLimited?: boolean;
  /** Milliseconds the server asked us to wait (from `Retry-After`), when provided. */
  retryAfterMs?: number;
}

export interface TransportCallbacks {
  onOpen(): void;
  /** A raw frame: a string (WS/SSE) or an already-parsed object (long-poll batch entries). */
  onFrame(frame: unknown): void;
  /**
   * A frame could not be decoded. Transports report the failure here (with the
   * raw payload, truncated) and then close so the client's reconnect path runs.
   */
  onError?(error: TransportError): void;
  /** Called once when the transport stops on its own. Not called after `disconnect()`. */
  onClose(event: TransportCloseEvent): void;
  /**
   * Called whenever the transport's lifecycle status changes. Transports that
   * implement a reconnect loop MUST emit `disconnected` (with
   * `TransportCloseEvent.exhausted` set on the accompanying `onClose`) once
   * the retry budget is spent, so consumers can surface a manual retry.
   */
  onStatus?(status: TransportStatus): void;
}

export interface TransportError {
  /** Human-readable description of what went wrong. */
  message: string;
  /** The raw payload that failed to decode, truncated for debugging. */
  raw?: string;
  /** The underlying thrown value, when available. */
  cause?: unknown;
}

export interface ConnectContext {
  topics: string[];
  /** Live view of the client's resume cursors; read at request time. */
  getCursors(): Cursors;
  /**
   * Optional hint for the initial delay (in ms) the transport should wait
   * before its first reconnect attempt.  Corresponds to the SSE `retry:`
   * field and to the documented `reconnectDelay` client option.  Transports
   * that implement their own backoff loop SHOULD honour this value as the
   * base delay for the first attempt; they MAY ignore it if the server
   * supplies a more specific backoff via protocol-level metadata (e.g. a
   * `Retry-After` header or an SSE `retry:` event).  Defaults to 1 000 ms
   * when absent (issue #546).
   */
  reconnectDelay?: number;
}

/**
 * The narrow, duck-typed contract every realtime transport implements.
 * Transports only move frames: decoding, de-duplication, cursors, reconnect
 * policy and fan-out all live in the client so they behave identically
 * regardless of which transport won negotiation.
 */
export interface RealtimeTransport {
  readonly kind: "websocket" | "sse" | "long-poll";
  connect(ctx: ConnectContext, callbacks: TransportCallbacks): void;
  disconnect(): void;
  send(message: ClientMessage): void;
  subscribe(topics: string[], cursors: Cursors): void;
  unsubscribe(topics: string[]): void;
}

export interface TransportFactory {
  kind: TransportKind;
  /**
   * Base delay (ms) before the first reconnect attempt. The transport uses
   * exponential backoff starting from this value, capped at a fixed maximum.
   * For WebSocket and SSE the client's backoff policy applies this value;
   * for long-poll the transport itself reads it as `backoffBaseMs`.
   * Defaults to 1 000 ms when unset.
   */
  reconnectDelay?: number;
  isSupported(): boolean;
  /**
   * Creates the transport. May be async so transports that are not statically
   * imported (e.g. long-poll) can be loaded on demand via dynamic `import()`.
   */
  create(): RealtimeTransport | Promise<RealtimeTransport>;
}

/**
 * Type-only re-exports of the concrete transport factories.
 *
 * These are declared with `export type` so they are erased at compile time and
 * never emit a runtime import of `sse.ts`, `websocket.ts` or `longPoll.ts`.
 * Consumers that need a transport at runtime must import the specific module
 * directly (e.g. `import { createSseTransport } from "./sse"`) rather than
 * going through a barrel, so bundlers can tree-shake unused transports.
 */
export type { SseTransportFactory } from "./sse";
export type { WebSocketTransportFactory } from "./websocket";
export type { LongPollTransportFactory } from "./longPoll";
