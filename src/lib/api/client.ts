import { env } from "@/lib/env";
import { getDataSource } from "@/lib/api/dataSource";
/**
 * Thin fetch wrapper for the Refract backend (see refract-backend/src/routes/*.ts
 * for the source of truth on these shapes). Defaults to a local dev server;
 * override with NEXT_PUBLIC_API_URL in production.
 *
 * The backend is not always running in this environment, so every call site
 * that uses this client is expected to catch `ApiUnreachableError` and fall
 * back to a clearly-labeled fixture — see src/lib/fixtures/.
 */
export const API_BASE_URL = env.NEXT_PUBLIC_API_URL;

/** Active data source mode, resolved via the shared helper in dataSource.ts. */
export const DATA_SOURCE = getDataSource();

/** Sentinel status used when the request never reached the server. */
export const NETWORK_ERROR_STATUS = 0;

export interface ApiErrorOptions {
  status: number;
  code?: string;
  cause?: unknown;
}

/**
 * Error thrown by the API client. Always carries an HTTP status, or
 * `NETWORK_ERROR_STATUS` (0) when the request failed before a response
 * was received.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly cause?: unknown;

  constructor(message: string, options: ApiErrorOptions) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.cause = options.cause;
  }
}

/** Alias kept for callers that specifically catch unreachable-backend errors. */
export class ApiUnreachableError extends ApiError {
  constructor(message: string, options: Omit<ApiErrorOptions, 'status'> = {}) {
    super(message, { ...options, status: NETWORK_ERROR_STATUS });
    this.name = 'ApiUnreachableError';
  }
}

/** Narrow an unknown thrown value to an ApiError. */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Construct an ApiError for a failed HTTP response. */
export function createApiError(
  message: string,
  options: ApiErrorOptions,
): ApiError {
  return new ApiError(message, options);
}

/** Construct an ApiUnreachableError for a network-level failure. */
export function createApiUnreachableError(
  message: string,
  options: Omit<ApiErrorOptions, 'status'> = {},
): ApiUnreachableError {
  return new ApiUnreachableError(message, options);
}

export interface RequestOptions extends RequestInit {
  baseUrl?: string;
}

const DEFAULT_BASE_URL = '/api';

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { baseUrl = DEFAULT_BASE_URL, headers, ...rest } = options;
  const url = `${baseUrl}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    });
  } catch (cause) {
const detail = cause instanceof Error ? cause.message : String(cause);
    throw createApiUnreachableError(
      `Network request to ${url} failed: ${detail}`,
      { code: 'NETWORK_ERROR', cause },
    );
  }

  if (!response.ok) {
    let message = `Request to ${url} failed with status ${response.status}`;
    let code: string | undefined;
    let bodySnippet: string | undefined;
    let bodyData: unknown;
    try {
const rawBody = await response.text();
      if (rawBody) {
        bodySnippet = rawBody.slice(0, 200);
      }
      let bodyData: unknown;
      try {
        const body = JSON.parse(rawBody);
        bodyData = body;
        if (body && typeof body === 'object') {
          if (typeof body.message === 'string') message = body.message;
          if (typeof body.code === 'string') code = body.code;
        }
      } catch {
        // Body is not JSON; fall back to the raw snippet below.
      }
    } catch {
      // Ignore body read failures; keep the human-readable default message.
    }
    if (bodySnippet && !message.includes(bodySnippet)) {
      message = `${message} (body: ${bodySnippet})`;
    } else if (!bodySnippet && response.statusText) {
      message = `${message} (${response.statusText})`;
    }
throw new ApiError(message, { status: response.status, code, cause: bodyData });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  try {
    return (await response.json()) as T;
  } catch (cause) {
    throw createApiError(
      `Failed to parse response from ${url}`,
      { status: response.status, code: 'PARSE_ERROR', cause },
    );
  }
}

export const apiClient = {
  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>(path, { ...options, method: 'GET' });
  },
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>(path, {
      ...options,
      method: 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  },
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>(path, {
      ...options,
      method: 'PUT',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  },
  delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>(path, { ...options, method: 'DELETE' });
  },
};
