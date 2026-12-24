/**
 * Test-only kit: an in-memory realtime transport. Import from
 * `@/lib/realtime/testing` in tests only — nothing in `src/` outside tests may
 * import it, so it never reaches the production bundle.
 */
import {
  __setTransportFactory,
  realtimeClient,
} from "../client";
import { FakeTransport } from "./fakeSocket";

export { FakeTransport } from "./fakeSocket";

export interface FakeRealtime {
  /** Every transport the client opened, in order. */
  transports: FakeTransport[];
  /** The most recent transport. */
  readonly current: FakeTransport;
  /** Resolves once the client has opened `n` transports (default 1). */
  waitForConnection(n?: number): Promise<FakeTransport>;
  /** Tear down: disconnect, reset the client and restore the real transport. */
  teardown(): void;
}

/** Install the fake transport into the realtime client. Call `teardown()` in afterEach. */
export function installFakeRealtime(): FakeRealtime {
  realtimeClient.__reset();
  const transports: FakeTransport[] = [];
  __setTransportFactory(() => {
    const t = new FakeTransport();
    transports.push(t);
    return t;
  });
  return {
    transports,
    get current() {
      return transports[transports.length - 1];
    },
    async waitForConnection(n = 1) {
      for (let i = 0; i < 100 && transports.length < n; i += 1) await Promise.resolve();
      if (transports.length < n) throw new Error(`Expected ${n} transport(s), got ${transports.length}`);
      return transports[n - 1];
    },
    teardown() {
      realtimeClient.__reset();
      __setTransportFactory(null);
    },
  };
}
