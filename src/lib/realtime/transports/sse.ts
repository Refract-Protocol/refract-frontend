import type { ClientMessage, Cursors } from "../topics";
import type {
  ConnectContext,
  RealtimeTransport,
  TransportCallbacks,
  TransportCloseEvent,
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

  constructor(private readonly opts: SseTransportOptions) {}

  connect(_ctx: ConnectContext, callbacks: TransportCallbacks): void {
    this.callbacks = callbacks;
    const Impl = this.opts.EventSourceImpl ?? EventSource;
    let source: EventSource;
    try {
      source = new Impl(this.opts.url);
    } catch (err) {
      queueMicrotask(() =>
        this.finish({ code: 1006, reason: `connect failed: ${String(err)}`, source: "sse" }),
      );
      return;
    }
    this.source = source;

    source.addEventListener("open", () => {
      if (this.source === source) this.callbacks?.onOpen();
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
      this.finish({ code: 1006, reason: "sse error" });
    });
  }

  disconnect(): void {
    const source = this.source;
    this.source = null;
    this.callbacks = null;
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

  private finish(info: TransportCloseEvent): void {
    const callbacks = this.callbacks;
    this.source = null;
    this.callbacks = null;
    callbacks?.onClose(info);
  }
}
