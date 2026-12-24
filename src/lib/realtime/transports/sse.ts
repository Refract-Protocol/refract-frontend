import type { ClientMessage, Cursors } from "../topics";
import type {
  ConnectContext,
  RealtimeTransport,
  TransportCallbacks,
  TransportCloseEvent,
  TransportStatus,
} from "./types";

export interface SseTransportOptions {
  url: string;
  EventSourceImpl?: EventSourceCtor;
  /**
   * Base reconnect delay (ms). SSE reconnect policy is managed by the client's
   * backoff config (`BackoffConfig.baseDelayMs`), not this transport.
   * Declaring the option here aligns the interface with the transport contract;
   * the client reads it from `TransportFactory.reconnectDelay`.
   */
  reconnectDelay?: number;
}

export class SseTransport implements RealtimeTransport {
  readonly kind = "sse" as const;
  private source: EventSource | null = null;
  private callbacks: TransportCallbacks | null = null;
  private status: TransportStatus = "idle";
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly maxReconnectAttempts: number;

  constructor(private readonly opts: SseTransportOptions) {
    this.maxReconnectAttempts = opts.maxReconnectAttempts ?? 5;
  }

  connect(_ctx: ConnectContext, callbacks: TransportCallbacks): void {
    this.callbacks = callbacks;
    this.clearReconnectTimer();
    this.reconnectAttempts = 0;
    this.openSource();
  }

  disconnect(): void {
    this.clearReconnectTimer();
    const source = this.source;
    this.source = null;
    this.callbacks = null;
    this.setStatus("closed");
    source?.close();
  }

  send(_message: ClientMessage): void {
    // SSE is server-to-client only; outbound messages go over HTTP.
  }

  subscribe(_topics: string[], _cursors: Cursors): void {
    // Subscriptions are encoded in the SSE URL.
  }

  unsubscribe(_topics: string[]): void {
    // Subscriptions are encoded in the SSE URL.
  }

  private openSource(): void {
    const Impl = this.opts.EventSourceImpl ?? EventSource;
    let source: EventSource;
    try {
      source = new Impl(this.opts.url);
    } catch (err) {
      this.handleFailure({ code: 1006, reason: `connect failed: ${String(err)}`, source: "sse" });
      return;
    }
    this.source = source;

    source.addEventListener("open", () => {
      if (this.source !== source) return;
      this.reconnectAttempts = 0;
      this.setStatus("open");
      this.callbacks?.onOpen();
    });
    source.addEventListener("message", (event) => {
      if (this.source !== source) return;
      try {
        this.callbacks?.onFrame(JSON.parse((event as MessageEvent).data));
      } catch {
        // Ignore malformed frames; the server is expected to send JSON.
      }
    });
    source.addEventListener("error", () => {
      if (this.source !== source) return;
      this.handleFailure({ code: 1006, reason: "sse error" });
    });
  }

  private handleFailure(info: TransportCloseEvent): void {
    const source = this.source;
    this.source = null;
    source?.close();

    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      // Reconnect budget is spent: surface a terminal state and stop retrying.
      this.setStatus("disconnected");
      const callbacks = this.callbacks;
      this.callbacks = null;
      callbacks?.onClose(info);
      return;
    }

    this.reconnectAttempts += 1;
    this.setStatus("reconnecting");
    // Backoff schedule is owned by the client's BackoffConfig; the transport
    // only schedules the next attempt and does not alter the delay policy.
    const delay = this.opts.reconnectDelay ?? 0;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.callbacks) this.openSource();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setStatus(status: TransportStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.callbacks?.onStatus?.(status);
  }
}
