import type { ClientMessage, Cursors } from "../topics";
import type {
  ConnectContext,
  RealtimeTransport,
  TransportCallbacks,
  TransportCloseEvent,
  TransportStatus,
} from "./types";

type WebSocketCtor = new (url: string) => WebSocket;

export interface WebSocketTransportOptions {
  url: string;
  /** Injectable for tests and the chaos harness. Defaults to the global WebSocket. */
  WebSocketImpl?: WebSocketCtor;
  /**
   * Base reconnect delay (ms). WebSocket reconnect policy is managed by the
   * client's backoff config (`BackoffConfig.baseDelayMs`), not this transport.
   * Declaring the option here aligns the interface with the transport contract;
   * the client reads it from `TransportFactory.reconnectDelay`.
   */
  reconnectDelay?: number;
  /** Maximum number of reconnect attempts before emitting `disconnected`. */
  maxReconnectAttempts?: number;
}

/** Close codes that indicate a transient failure worth retrying. */
const RETRYABLE_CLOSE_CODES = new Set([1006, 1011, 1012, 1013]);

/** Error raised when the socket closes with a code we should not retry. */
export class WebSocketTerminalCloseError extends Error {
  constructor(public readonly code: number, reason: string) {
    super(`WebSocket closed with non-retryable code ${code}${reason ? `: ${reason}` : ""}`);
    this.name = "WebSocketTerminalCloseError";
  }
}

export class WebSocketTransport {
  private socket: WebSocket | null = null;
  private closedByClient = false;
  private callbacks: TransportCallbacks | null = null;
  private opts: WebSocketTransportOptions;
  private status: TransportStatus = "idle";
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly maxReconnectAttempts: number;

  constructor(options: WebSocketTransportOptions) {
    this.options = options;
    this.opts = options;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 5;
  }

  connect(_ctx: ConnectContext, callbacks: TransportCallbacks): void {
    this.callbacks = callbacks;
    this.closedByClient = false;
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
    this.setStatus("connecting");
    this.openSocket();
  }

  private openSocket(): void {
    const Impl = this.opts.WebSocketImpl ?? WebSocket;
    let socket: WebSocket;
    try {
      socket = new Impl(this.opts.url);
    } catch (err) {
      queueMicrotask(() =>
        this.finish({ code: 1006, reason: `connect failed: ${String(err)}`, source: "websocket" })
      );
      return;
    }
    this.socket = socket;

    socket.addEventListener("open", () => {
      if (this.socket !== socket) return;
      this.reconnectAttempts = 0;
      this.setStatus("connected");
      this.callbacks?.onOpen();
    });
    socket.addEventListener("message", (event) => {
      if (this.socket === socket) this.callbacks?.onFrame(event.data);
    });
    socket.addEventListener("close", (event) => {
      if (this.socket !== socket) return;
      this.finish({
        code: event.code,
        reason: event.reason || "socket closed",
        source: "websocket",
      });
    });
    socket.addEventListener("error", () => {
      // A close event always follows; let it carry the code.
      if (this.socket === socket) socket.close();
    });
  }

  close(): void {
    this.closedByClient = true;
    this.clearReconnectTimer();
    this.socket?.close(1000, "client shutdown");
    this.socket = null;
    this.setStatus("idle");
  }

  private openOnce(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const socket = new WebSocket(this.options.url);
      this.socket = socket;
    });
  }

  subscribe(topics: string[], cursors: Cursors): void {
    const relevant = Object.fromEntries(
      Object.entries(cursors).filter(([topic]) => topics.includes(topic))
    );
    this.send({ type: "subscribe", topics, cursors: relevant });
  }

  unsubscribe(topics: string[]): void {
    this.send({ type: "unsubscribe", topics });
  }

  private send(message: ClientMessage): void {
    if (this.socket && this.socket.readyState === 1) {
      this.socket.send(JSON.stringify(message));
    }
  }

  private setStatus(status: TransportStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.callbacks?.onStatus?.(status);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private finish(info: TransportCloseEvent): void {
    const callbacks = this.callbacks;
    this.socket = null;

    if (this.closedByClient) {
      this.callbacks = null;
      this.setStatus("idle");
      callbacks?.onClose(info);
      return;
    }

    const retryable = RETRYABLE_CLOSE_CODES.has(info.code);
    if (retryable && this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts += 1;
      this.setStatus("reconnecting");
      const delay = this.options.reconnectDelay ?? 0;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        if (this.closedByClient) return;
        this.openSocket();
      }, delay);
      return;
    }

    // Retry budget spent (or non-retryable close): stop retrying and surface
    // the terminal disconnected state so the UI can offer a manual retry.
    this.callbacks = null;
    this.setStatus("disconnected");
    callbacks?.onClose(info);
  }
}
