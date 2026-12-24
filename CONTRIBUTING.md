# Contributing

Thanks for contributing to Refract!

## Development

Install dependencies, then create your local environment file from the
template before starting the dev server:

```sh
cp .env.example .env.local
```

`.env.local` is required: `npm run dev` fails fast with a non-zero exit and
prints the copy command above if the file is missing. The app talks to
`refract-backend` over `NEXT_PUBLIC_API_URL` for REST; the realtime layer is
optional and off by default.

### Environment variables

`src/lib/env.ts` validates the environment at boot and fails fast when a
required variable is missing or malformed. Copy `.env.example` to `.env.local`
and fill in the required values below.

| Variable | Required | Validation rule |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Required | Must be a valid URL; used for REST calls to `refract-backend`. |
| `NEXT_PUBLIC_REALTIME_TOPICS_OVERRIDE` | Optional | Comma-separated topic overrides; malformed entries fail closed. |
| `NEXT_PUBLIC_REALTIME_URL` | Optional | Must be a valid WebSocket URL when set; realtime is off by default. |

If the app exits at startup with an environment validation error, check that
every required variable is set to a non-empty, valid value.

## API drift check

`scripts/api-check-drift.mjs` compares the committed OpenAPI spec at
`openapi/refract-api.yaml` against the backend contract. The spec file is
required: if it is missing, the check exits non-zero and names the expected
path so a broken setup is never reported as a green run. A present but
malformed spec also fails the check.

## Developing against the realtime mock server

The realtime layer is documented in [`docs/realtime/architecture.md`](docs/realtime/architecture.md)
and operated per [`docs/realtime/runbook.md`](docs/realtime/runbook.md). Because
the backend contract is documented but not yet implemented upstream in
`refract-backend`, develop against the local mock server:

1. Start the canonical mock server:

   ```sh
   npx tsx scripts/mock-realtime-server.ts --port 4010
   ```

   The server listens on `ws://127.0.0.1:4010/ws` (WebSocket) and
   `GET /api/v1/realtime/poll` (long-poll) and prints its URL on startup.
   It supports scripted fault injection via `POST /__control`.

   > **Note on `scripts/mock-realtime-server.mjs`:** This is an older,
   > dependency-free reference implementation used by some unit tests that
   > need a minimal in-process server. It does not support the long-poll
   > transport or the `/__control` fault-injection endpoint. Use
   > `mock-realtime-server.ts` for local development.
2. Enable the flags you need in `public/flags.json` — `realtime.enabled: true`
   and the per-topic flag `realtime.topics.<topic>: true`. Both default to
   `false`.
3. Use `realtime.shadow: true` to observe realtime traffic without serving it
   while validating the pipeline.

- Create stores with `createAppStore<T>(initializer, name)` from
  `@/lib/store`. It wires `zustand/middleware` devtools in development only,
  so the middleware is tree-shaken from production builds.
- Module-scope stores are only allowed for state that is identical for every
  request. Anything derived from the session, wallet, cache or form state must
  be request-scoped and provided through `StoreProvider`.
- Components must select individual fields, never whole store objects:

```ts
import { useStoreSelector } from '@/lib/store';

// Good — only re-renders when `address` changes.
const address = useStoreSelector(walletStore, (s) => s.address);

// Bad — subscribes to the whole store and re-renders on any change.
const wallet = useStoreSelector(walletStore, (s) => s);
```

- Never read `localStorage` during render. Apply persisted state after mount
  to avoid hydration mismatches.
- Review checklist: reject any PR that subscribes to a whole store object.

## Pre-commit hook

The Husky pre-commit hook (`.husky/pre-commit`) keeps commits fast by only
checking what you are about to commit:

- `lint-staged` runs ESLint and Prettier on staged files.
- A TypeScript type-check (`npm run typecheck`) runs against the project.

Lint or type errors block the commit. The full Vitest suite is not run on
every commit — it runs in CI. Run `npm test` locally when you want the full
suite before pushing.

## Testing realtime hooks

Use the in-memory fake transport (`@/lib/realtime/testing`) instead of hand-rolled WebSocket mocks. See [docs/realtime.md](docs/realtime.md).

## Realtime conventions

- Subscribe only through `realtimeClient` from `@/lib/realtime`, inside a `useEffect`/`useLayoutEffect`; never `new WebSocket`/`new EventSource` or deep imports like `@/lib/realtime/client` (enforced by ESLint). Escape hatch: `// eslint-disable-next-line <rule> -- <justification>`.
- Per-topic flags live in `public/flags.json` under `realtime.topics.<topic>` (`{ "enabled": boolean, "kill"?: boolean }`). Precedence: kill > in-memory override > `NEXT_PUBLIC_REALTIME_TOPICS_OVERRIDE` > flags.json > disabled. Missing or malformed entries fail closed.
- When you change the topic/message contract, update the schema module and
  `docs/realtime/architecture.md` together — the contract section is authoritative
  and must stay cross-checked against the schema.
