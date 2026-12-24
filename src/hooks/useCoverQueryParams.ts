import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  COVER_QUERY_KEYS,
  parseCoverQueryParams,
  DEFAULT_PAGE_SIZE,
  type CoverQueryParams,
} from '@/lib/coverQueryParams';

const acceptedKeys = new Set<string>(COVER_QUERY_KEYS);

function warnUnknownKeys(searchParams: URLSearchParams): void {
  if (process.env.NODE_ENV === 'production') {
    return;
  }

  const warned = new Set<string>();

  for (const key of searchParams.keys()) {
    if (acceptedKeys.has(key) || warned.has(key)) {
      continue;
    }

    warned.add(key);
    console.warn(
      `[useCoverQueryParams] Unknown query key "${key}". Accepted keys: ${COVER_QUERY_KEYS.join(', ')}.`,
    );
  }
}

export type CoverQueryParamsResult = CoverQueryParams & {
  rejectedKeys: string[];
};

export function useCoverQueryParams(): CoverQueryParamsResult {
  const searchParams = useSearchParams();

  return useMemo(() => {
    warnUnknownKeys(searchParams);
const parsed = parseCoverQueryParams(searchParams) as CoverQueryParams & {
      rejectedKeys?: string[];
    };

    // Ensure pageSize always has a defined value: use the parsed value when
    // present (parseCoverQueryParams already rejects non-positive values and
    // falls back to DEFAULT_PAGE_SIZE for them), or fall back to the default
    // when the parameter is absent entirely.
    return {
      ...parsed,
      rejectedKeys: parsed.rejectedKeys ?? [],
      pageSize: parsed.pageSize ?? DEFAULT_PAGE_SIZE,
    };
  }, [searchParams]);
}