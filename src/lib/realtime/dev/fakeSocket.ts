/**
* Thin re-export of the canonical fake socket implementation.
 * In-process fake WebSocket for the dev inspector and local tooling.
 *
 * DEV/TEST ONLY. Nothing under src/lib/realtime/dev may be imported by
 * production code: ESLint blocks the import and
 * scripts/check-realtime-bundle.mjs fails the build if the marker below shows
 * up in `.next/static`.
 *
 * The canonical implementation lives in `src/lib/realtime/testing/fakeSocket.ts`.
 * This module exists only to preserve the historical `dev/fakeSocket` import
 * path and its `FakeWebSocket` export name.
 * For unit tests use `FakeSocket` / `fakeSocketFactory` from
 * `@/lib/realtime/testing/fakeSocket` instead.
 */

export {
  REALTIME_DEV_ONLY_MARKER,
  FakeSocket,
  FakeSocket as FakeWebSocket,
  fakeSocketFactory,
} from "../testing/fakeSocket";

export const REALTIME_DEV_ONLY_MARKER = "__REFRACT_REALTIME_DEV_ONLY__";

type Listener = (event: { data?: unknown }) => void;

/** Fake WebSocket for the dev inspector — use in the dev overlay only, not in unit tests. */
export class devFakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  /** Every socket constructed, newest last. */
  static instances: devFakeSocket[] = [];
  /** Extensions header the fake "server" will accept on the next `open()`. */
  static nextExtensions = "";

  readonly marker = REALTIME_DEV_ONLY_MARKER;
  readyState = devFakeSocket.CONNECTING;
  extensions = "";
  binaryType: "blob" | "arraybuffer" = "blob";
  /** Frames the client sent, parsed. */
  sent: unknown[] = [];
  private listeners = new Map<string, Set<Listener>>();

  constructor(
    readonly url: string,
    readonly protocols?: string | string[],
    readonly options?: unknown,
  ) {
    devFakeSocket.instances.push(this);
  }

  static latest(): devFakeSocket {
    const s = devFakeSocket.instances[devFakeSocket.instances.length - 1];
    if (!s) throw new Error("No devFakeSocket has been constructed");
    return s;
  }

  static reset(): void {
    devFakeSocket.instances = [];
    devFakeSocket.nextExtensions = "";
  }

  addEventListener(type: string, listener: Listener): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }

  close(): void {
    if (this.readyState === devFakeSocket.CLOSED) return;
    this.readyState = devFakeSocket.CLOSED;
    this.emit("close", {});
  }

  // --- "server" side --------------------------------------------------------

  /** Completes the handshake, optionally accepting extensions. */
  open(extensions = devFakeSocket.nextExtensions): void {
    this.extensions = extensions;
    this.readyState = devFakeSocket.OPEN;
    this.emit("open", {});
  }

  /** Delivers a raw frame (string or ArrayBuffer). */
  receiveRaw(data: unknown): void {
    this.emit("message", { data });
  }

  /** Delivers a `{ topic, payload, ts? }` envelope as a JSON text frame. */
  push(topic: string, payload: unknown, ts?: number): void {
    this.receiveRaw(JSON.stringify(ts === undefined ? { topic, payload } : { topic, payload, ts }));
  }

  private emit(type: string, event: { data?: unknown }): void {
    this.listeners.get(type)?.forEach((l) => l(event));
  }
}

/**
 * @deprecated Import `devFakeSocket` directly. This alias exists only for
 * backward-compat with tests that have not yet been updated.
 */
export { devFakeSocket as FakeWebSocket };
