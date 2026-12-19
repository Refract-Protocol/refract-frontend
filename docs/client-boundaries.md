# Client/server boundary decisions

`scripts/audit-client-boundaries.ts` enforces client/server boundaries for TypeScript
and TSX modules under `src`. It scans every `.ts` and `.tsx` file recursively.

| Page | Decision |
| --- | --- |
| `/` (`src/app/page.tsx`) | Intentional full-page client: live oracle status, pool/claim stats hooks, refresh handlers. |
| `/cover` | Intentional: multi-step quote form driven by hooks and query params. |
| `/provide` | Intentional: wallet-connected deposit/withdraw flow and pool hooks. |
| `/dashboard` | Intentional: wallet-dependent portfolio data. |

## Realtime UI boundaries

Pages that render live data should keep the realtime-dependent part of the tree inside
[`src/components/realtime/RealtimeBoundary.ts`](../src/components/realtime/RealtimeBoundary.ts). Wrap the
smallest subtree that consumes a realtime topic (for example the oracle quote panel on `/`) rather than the
whole page, so a decode or subscription failure for that topic degrades only that live region and the rest of
the page — including REST-rendered content — stays usable.

The boundary is a client component with these props:

- `topic`: the realtime topic whose failures should trigger the fallback.
- `route`: the page route recorded in diagnostics (topic, route, transport and error type only; no payloads or
  wallet addresses).
- `fallback(retry)`: the UI shown while the topic is degraded. It receives a `retry` callback that clears that
  topic's degraded state and calls `onRetry` when supplied (use it to refresh a REST snapshot).
- `children`: the live subtree.
- `onRetry` (optional): a side effect to run after `retry`.

```tsx
import { RealtimeBoundary } from "@/components/realtime/RealtimeBoundary";

export function LiveOracleSection() {
  return (
    <RealtimeBoundary
      topic="oracle_update"
      route="/"
      fallback={(retry) => (
        <button type="button" onClick={retry}>
          Show cached oracle data
        </button>
      )}
    >
      <p>Live oracle status</p>
    </RealtimeBoundary>
  );
}
```

Use one boundary per live topic/region, and keep the fallback independent of the realtime data it replaces. This
component stays a client boundary: adding it does not make the rest of the file server-renderable.

No low-risk narrowing was applied: every page sources its data from client-only hooks (wallet, TanStack Query), so
extracting static sections would be cosmetic and is out of scope. Re-run the audit when adding components; a client
file reported as `candidate-for-server` should drop its directive.

## What the audit script checks

The script searches each `src/**/*.ts` and `src/**/*.tsx` file for references to
`window`, `document`, `WebSocket`, `EventSource`, `sessionStorage`, `localStorage`,
and `navigator`. A file that references any of these browser globals must begin
with the `"use client"` directive (leading whitespace and comments are allowed).
This applies across `src`, not only to app pages or components.

The script treats `src/lib/realtime`, `src/hooks/useRealtimeTopic`, and files
whose paths start with either of those paths plus a filename suffix as realtime
modules. A realtime module that references a browser global must also contain a
`typeof <global> !== "undefined"` or `typeof <global> != "undefined"` guard for
at least one of the listed globals. The audit reports an SSR-safety violation
when no such guard appears in the module. Keep browser access in realtime
modules behind SSR-safe guards or defer it to client-only entry points.

On success the script prints the number of scanned files and exits 0. Missing
`src` or detected boundary violations cause it to exit 1 with the affected file
and reason. It does not count hooks, event handlers, or other interactivity
signals, and it does not generate an artifact.

## RealtimeBoundary

Every component that consumes a realtime topic must be wrapped in
`src/components/realtime/RealtimeBoundary.ts`. `RealtimeBoundary` is a React error boundary that:

- Subscribes to `realtimeClient.onError(topic)` and calls `realtimeClient.markDegraded(topic)` on
  transport errors, so the client's health store reflects per-topic failures.
- Renders the caller-supplied `fallback` render-prop while `failed` is true, keeping the rest of the
  page intact.
- Exposes a `retry` callback that calls `realtimeClient.retry(topic)` and resets the failed state,
  giving users a path back to live data without a full page reload.

Because `RealtimeBoundary` calls browser APIs and subscribes to `realtimeClient` in
`componentDidMount`, it carries `"use client"` and will appear in the audit report as an interactive
client file. That is expected and correct — the boundary is intentionally a client component.

### Usage pattern

```tsx
<RealtimeBoundary
  topic="oracle_update"
  route="/cover"
  fallback={(retry) => <ErrorFallback onRetry={retry} />}
>
  <OracleReadings />
</RealtimeBoundary>
```

New contributors adding a realtime consumer should wrap it in `RealtimeBoundary` before wiring up
the topic subscription. Omitting the boundary means transport errors will propagate as unhandled
React exceptions and the client's health store will not reflect the failure.
