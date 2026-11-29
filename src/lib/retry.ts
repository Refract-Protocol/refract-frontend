import { ApiError } from './api/client';

export interface RetryOptions {
  /** Extra attempts after the first one. */
  retries: number;
  /** Delay before the first retry; doubles on each subsequent one. */
  baseDelayMs: number;
  /** Only errors this returns true for are retried; anything else is rethrown immediately. */
  isRetryable: (err: unknown) => boolean;
  /** Injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Called once when retries are exhausted (or a non-retryable error is thrown). */
  onExhausted?: (err: unknown) => void;
}

const DEFAULT_RETRIES = 3;
const DEFAULT_BASE_DELAY_MS = 300;
const DEFAULT_MAX_DELAY_MS = 5_000;

const RETRYABLE_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);

const RETRYABLE_NAMES = new Set([
  'TimeoutError',
  'AbortError',
  'NetworkError',
  'FetchError',
]);

function readStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const record = error as Record<string, unknown>;
  const candidates = [record.status, record.statusCode, record.response];
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
    if (typeof candidate === 'object' && candidate !== null) {
      const nested = (candidate as Record<string, unknown>).status;
      if (typeof nested === 'number' && Number.isFinite(nested)) return nested;
    }
  }
  return undefined;
}

/**
 * Returns true when the thrown value represents a transient failure that is
 * worth retrying. Non-retryable 4xx responses (400, 401, 403, 404, ...) return
 * false so callers fail fast.
 */
export function isRetryableError(error: unknown): boolean {
  const status = readStatus(error);
  if (status !== undefined) {
    if (status === 429) return true;
    if (status >= 500 && status <= 599) return true;
    if (status >= 400 && status <= 499) return false;
  }

  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>;
    if (typeof record.code === 'string' && RETRYABLE_CODES.has(record.code)) return true;
    if (typeof record.name === 'string' && RETRYABLE_NAMES.has(record.name)) return true;
  }

  // Unknown failures (e.g. a bare network rejection) are treated as transient.
  return true;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffDelay(attempt: number, baseDelayMs: number, maxDelayMs: number): number {
  const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
  return Math.round(exponential * (0.5 + Math.random() * 0.5));
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  { retries, baseDelayMs, isRetryable, sleep = defaultSleep, onExhausted }: RetryOptions
): Promise<T> {
  const retries = options.retries ?? DEFAULT_RETRIES;
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const maxDelayMs = options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const shouldRetry = options.shouldRetry ?? isRetryableError;

  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || !isRetryable(err)) throw err;
      if (err instanceof ApiError && typeof err.status === 'number' && err.status < 500) throw err;
      await sleep(baseDelayMs * 2 ** attempt);
    }
  }
}
