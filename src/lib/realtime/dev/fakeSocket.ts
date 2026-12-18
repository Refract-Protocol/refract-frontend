/**
 * Thin re-export of the canonical fake socket implementation.
 *
 * DEV/TEST ONLY. Nothing under src/lib/realtime/dev may be imported by
 * production code: ESLint blocks the import and
 * scripts/check-realtime-bundle.mjs fails the build if the marker below shows
 * up in `.next/static`.
 *
 * The canonical implementation lives in `src/lib/realtime/testing/fakeSocket.ts`.
 * This module exists only to preserve the historical `dev/fakeSocket` import
 * path and its `FakeWebSocket` export name.
 */

export {
  REALTIME_DEV_ONLY_MARKER,
  FakeSocket,
  FakeSocket as FakeWebSocket,
  fakeSocketFactory,
} from "../testing/fakeSocket";
