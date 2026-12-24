# Error monitoring (Sentry)

Runtime errors are reported with `@sentry/nextjs` in the browser, Node.js and edge runtimes.
`src/instrumentation.ts` dynamically imports the server config when `NEXT_RUNTIME` is `nodejs`
and the edge config when it is `edge`. Next.js loads the client config in the browser. The
instrumentation does not explicitly initialize Sentry for the app error boundary files. Each
config enables reporting only when `NEXT_PUBLIC_SENTRY_DSN` is set and the selected environment
is not `development`.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | Vercel | Enables reporting. Unset = disabled. |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | Vercel / CI | Environment tag. Falls back to `NODE_ENV`. |
| `NEXT_PUBLIC_SENTRY_RELEASE` | set automatically | Release name (git SHA). |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | GitHub secrets / Vercel | Source map upload. |

Source maps are uploaded during `next build` only when `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and
`SENTRY_PROJECT` are all set; otherwise the build runs normally without uploading.

## Required GitHub secrets

`SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` (read by the Build step in
`.github/workflows/ci.yml`). Add `NEXT_PUBLIC_SENTRY_DSN` to the Vercel project.

## Environment tagging

`environment` = `NEXT_PUBLIC_SENTRY_ENVIRONMENT`, else `NODE_ENV`. Reporting is disabled when the
environment is `development`. All three configs set `tracesSampleRate` to `0.1`; they do not
configure an environment-specific sampling rate. CI environment tagging depends on the values
provided to the build and runtime; the configs do not set `production` on `main` or `ci` on other
branches themselves.

## Releases

`release` = `NEXT_PUBLIC_SENTRY_RELEASE`, which `next.config.js` fills from
`VERCEL_GIT_COMMIT_SHA` or `GITHUB_SHA` (CI sets it to `github.sha`). Uploaded source maps are
attached to that release, so each error maps to an exact commit with a readable stack trace.

## Sentry configuration files

Three files at the repo root initialise Sentry for each Next.js runtime:

| File | Runtime | When loaded |
|---|---|---|
| `sentry.client.config.ts` | Browser | On every page load in the browser bundle |
| `sentry.server.config.ts` | Node.js (server components, API routes) | At server start |
| `sentry.edge.config.ts` | Edge (middleware, edge API routes) | At edge-worker start |

All three call `Sentry.init` with the same options: DSN, environment, release, enabled condition,
`tracesSampleRate: 0.1`, `sendDefaultPii: false`, and `beforeSend` imported from
`src/lib/monitoring/scrub.ts`. Release uses `NEXT_PUBLIC_SENTRY_RELEASE` when present; fallback
release values are configured by `next.config.js`.

When adding a new error path, check which runtime it runs in and confirm that the
corresponding config file already passes `beforeSend`. Because all three files
share the same `beforeSend` import, any change to `scrub.ts` applies
simultaneously across browser, server, and edge.

## Data scrubbing

A single `beforeSend` (`src/lib/monitoring/scrub.ts`) runs in all three runtimes. `sendDefaultPii`
is off. These configs do not configure session replay.

**Kept:** Stellar public keys (`G` + 55 characters; public on-chain data), error messages and
stack traces.

**Redacted / removed:**
- Stellar secret seeds (`S` + 55 base32 characters) in recursively traversed string values, replaced with `[Filtered]` (object traversal stops beyond depth 8)
- `Authorization`, `Cookie` and `Set-Cookie` request headers, replaced with `[Filtered]`; request cookies and request body (`data`) are removed
- Request `query_string` and query/fragment portions of request URLs
- Query/fragment portions of breadcrumb `url`, `from` and `to` values
- User email and IP address

The scrubber does not remove query strings from arbitrary event strings or every breadcrumb field.
If malformed input or an unexpected scrubber error occurs, the original event is returned; a
warning is emitted or attached as a production breadcrumb when possible.

## Sentry initialisation entry points

Sentry is initialised once per runtime from three files at the repo root:

| File | Runtime |
|---|---|
| `sentry.client.config.ts` | Browser (Next.js client bundle) |
| `sentry.server.config.ts` | Node.js server (API routes, SSR) |
| `sentry.edge.config.ts` | Edge runtime (middleware) |

Each entry point calls `Sentry.init()` and wires the `beforeSend` hook to the
scrubber in `src/lib/monitoring/scrub.ts`. **When adding a new field to a Sentry
event**, check whether it contains PII or secrets — if it does, add a scrub rule
to `src/lib/monitoring/scrub.ts` before shipping, then update the "Kept" /
"Redacted" lists in the Data scrubbing section above.
