import * as Sentry from "@sentry/nextjs";
import { ApiUnreachableError } from "@/lib/api/client";
import { getCached } from "@/lib/api/requestCache";
import { env } from "@/lib/env";
import { scrub } from "@/lib/monitoring/scrub";

/** What every fixture-backed read hook's query resolves to. */
export interface FixtureResult<T> {
  data: T | null;
  /** True when `data` is the labeled local fixture rather than a real API response. */
  isFixture: boolean;
  error: string | null;
  /** Scrubbed description of the failure that caused the fixture fallback, if any. */
  fallbackError?: string | null;
}

/** Report a fallback-triggering failure to Sentry with payloads scrubbed. */
function reportFallbackError(err: unknown, context: string): string {
  const scrubbed = scrub(err);
  Sentry.captureException(scrubbed);
  const message =
    scrubbed instanceof Error
      ? scrubbed.message
      : typeof scrubbed === "string"
        ? scrubbed
        : JSON.stringify(scrubbed);
  console.error(`[fixture-fallback] ${context}:`, scrubbed);
  return message;
}

interface FallbackOptions<T> {
  /** Request cancellation signal from TanStack Query's queryFn context. */
  signal?: AbortSignal;
  /** Fall back on any failure (informational cards) instead of only when the API is unreachable. */
  fallbackOnAnyError?: boolean;
  /** Also use the fixture for a successful-but-empty response (e.g. zero policies after a backend restart). */
  isEmpty?: (data: T) => boolean;
  /** Message surfaced when a non-fallback error has no message of its own. */
  errorMessage?: string;
}

/**
 * The single fetch → fixture-fallback rule every read hook used to hand-roll:
 * resolve to real data, fall back to the labeled fixture when the API is
 * unreachable (or on any error / empty result, when asked to), otherwise
 * surface the error as a message. Never rejects except on cancellation, so
 * TanStack Query can still discard aborted requests.
 *
 * Fixture fallback is opt-in via `NEXT_PUBLIC_USE_FIXTURE_FALLBACK` and is
 * disabled in production builds, so a broken backend is never masked by stale
 * mock data. Whenever a fixture is substituted the original error is logged.
 */
export async function queryFnWithFixtureFallback<T>(
  fetcher: () => Promise<T>,
  fixture: () => T | Promise<T>,
  { signal, fallbackOnAnyError = false, isEmpty, errorMessage = "Failed to load data" }: FallbackOptions<T> = {}
): Promise<FixtureResult<T>> {
  const fallbackEnabled = env.useFixtureFallback && env.isProduction === false;

  const cached = getCached<T>(fetcher);
  if (cached !== undefined) {
    return { data: cached, isFixture: false, error: null };
  }

  try {
    const data = await fetcher();
    if (isEmpty?.(data)) {
      if (!fallbackEnabled) return { data, isFixture: false, error: null };
const fallbackError = reportFallbackError(
        new Error("Empty response, substituting fixture data"),
        "Empty response, substituting fixture data"
      );
      console.error("[fixture-fallback] Empty response, substituting fixture data");
      return { data: await fixture(), isFixture: true, error: null, fallbackError };
    }
    return { data, isFixture: false, error: null };
  } catch (err) {
    if (signal?.aborted) throw err;
    if (fallbackEnabled && (fallbackOnAnyError || err instanceof ApiUnreachableError)) {
const fallbackError = reportFallbackError(err, "Query failed, substituting fixture data");
      console.error("[fixture-fallback] Query failed, substituting fixture data:", err);
      return { data: await fixture(), isFixture: true, error: null, fallbackError };
    }
    return { data: null, isFixture: false, error: err instanceof Error ? err.message : errorMessage };
  }
}
