# Realtime QA controls

On local development hosts, add `?realtime=off`, `?realtime=ws`, `?realtime=sse`, or `?realtime=mock` to select a realtime mode. Add `&realtimeEndpoint=https%3A%2F%2F...` to point the client at a mock or staging endpoint. The query selection is held in `sessionStorage` for the current tab and never written to shared local storage. The amber QA status badge identifies an active override and its reset action clears it.

In production builds, the override surface is active only for hosts named by the comma-separated `NEXT_PUBLIC_REALTIME_OVERRIDE_HOSTS` build variable (empty by default). The production remote `public/flags.json` value `flags.realtime-oracle` is checked first; false, missing, or unreachable values disable realtime even if a query override requests it. Set the remote flag true only in an environment meant to exercise realtime.

`ws` selects WebSocket, `sse` selects EventSource, `mock` uses the WebSocket protocol at the supplied endpoint, and `off` disables realtime. REST polling is used when a streaming API is unavailable or environment configuration selects REST. The expected frame shape is `{ "topic": "oracle_update", "payload": {}, "sequence": 1 }`. Frames larger than 256 KiB or nested more than 32 levels are dropped before application handlers run.

To run the mock realtime server locally, start it directly with `node scripts/mock-realtime-server.mjs` (there is no `npm run dev:mock` script; `package.json` is the source of truth for available scripts). Point the client at it with `?realtime=mock&realtimeEndpoint=...`.

Lifecycle analytics are emitted through `setRealtimeAnalyticsSink` in `src/lib/analytics/realtime.ts`. They are batched into a microtask, deduplicated for one minute, bounded to 64 queued events, and suppressed for Do Not Track or Save-Data. Payloads contain only lifecycle name, coarse transport/topic/network dimensions, a flag bucket, and timestamp. Applications can attach a vendor-neutral sink without adding an SDK to the realtime client.

## Testing helpers

Import realtime test helpers from their current modules under `src/lib/realtime/testing/`:

```ts
import { FakeSocket, fakeSocketFactory } from "@/lib/realtime/testing/fakeSocket";
import { MockRealtimeServer, createFakeWebSocket } from "@/lib/realtime/testing/mockServer";
import { MOCK_PRODUCERS } from "@/lib/realtime/testing/producers";
import { FakeRegistryTransport, flushMicrotasks } from "@/lib/realtime/testing/leakHelpers";
import {
  mockRealtimeClient,
  pushMockFrame,
  setMockHealth,
  withMockRealtime,
} from "@/lib/realtime/testing/mockRealtimeDecorator";
```

To check a local QA session, open the app with `?realtime=sse`, confirm the amber badge reads “QA realtime: sse”, then use the reset action and confirm the badge disappears. The deterministic hostile-frame corpus is run with `npm test -- src/lib/realtime/decode.fuzz.test.ts`.

## Reproducing transport bugs with the mock server

`scripts/mock-realtime-server.mjs` is the mock used by `e2e/realtime-network.e2e.ts` and local dev. Start it with the `--verbose` flag to log each connection, received message, and disconnect with an ISO timestamp:

```bash
node scripts/mock-realtime-server.mjs --verbose
```

Then open `/dev/realtime` with `?realtime=mock` (and `&realtimeEndpoint=ws%3A%2F%2Flocalhost%3A8787` if the default port differs) to see exactly what the client sends. Without `--verbose` the server stays quiet.

## Fake socket for realtime tests

When writing realtime tests, import the fake socket from `src/lib/realtime/testing/fakeSocket` (also re-exported from `src/lib/realtime/testing/index.ts`). The legacy path `src/lib/realtime/dev/fakeSocket` is a thin re-export of the testing module and should not be used for new tests.
