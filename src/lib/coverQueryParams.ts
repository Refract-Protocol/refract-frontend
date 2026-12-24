import type { ReadonlyURLSearchParams } from "next/navigation";

export const COVER_QUERY_KEYS = ["type", "amount", "duration", "flight", "pageSize"] as const;

export type CoverQueryKey = (typeof COVER_QUERY_KEYS)[number];

export interface CoverQueryParams {
  type?: number;
  amount?: string;
  duration?: number;
  flight?: string;
  pageSize?: number;
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface ParsedCoverQueryParams extends CoverQueryParams {
  rejectedKeys: CoverQueryKey[];
}

export interface ParseQueryParamsOptions {
  defaults?: CoverQueryParams;
  validTypeIds?: number[];
  minAmount?: number;
  maxAmount?: number;
  minDuration?: number;
  maxDuration?: number;
}

export function parseCoverQueryParams(
  searchParams: ReadonlyURLSearchParams | URLSearchParams,
  options: ParseQueryParamsOptions = {}
): ParsedCoverQueryParams {
  const params: ParsedCoverQueryParams = {
    ...options.defaults,
    rejectedKeys: [],
  };

const page = searchParams.get("page");
  if (page !== null) {
    const trimmed = page.trim();
    const parsed = Number(trimmed);
    if (trimmed !== "" && Number.isInteger(parsed) && parsed > 0) {
      params.page = parsed;
    } else {
      params.rejectedKeys.push("page");
    }
  }

  const typeRaw = searchParams.get("type");
  if (typeRaw !== null) {
    const parsed = Number.parseInt(typeRaw, 10);
    if (!Number.isNaN(parsed)) {
      if (!options.validTypeIds || options.validTypeIds.includes(parsed)) {
        params.type = parsed;
      }
    }
  }

  const amountRaw = searchParams.get("amount");
  if (amountRaw !== null) {
    const parsed = parseFloat(amountRaw);
    if (!Number.isNaN(parsed)) {
      const min = options.minAmount ?? -Infinity;
      const max = options.maxAmount ?? Infinity;
      params.amount = String(Math.min(Math.max(parsed, min), max));
    }
  }
    }
  }

const type = searchParams.get("type");
  if (type !== null) {
    if (type.trim() !== "") {
      params.type = type;
    } else {
      params.rejectedKeys.push("type");
    }
  }

  const durationRaw = searchParams.get("duration");
  if (durationRaw !== null) {
    const parsed = Number.parseInt(durationRaw, 10);
    if (!Number.isNaN(parsed)) {
      const min = options.minDuration ?? 1;
      const max = options.maxDuration ?? 365;
      params.duration = Math.min(Math.max(parsed, min), max);
    }
  }
  }

const sort = searchParams.get("sort");
  if (sort !== null) {
    if (sort.trim() !== "") {
      params.sort = sort;
    } else {
      params.rejectedKeys.push("sort");
    }
  }

  const flightRaw = searchParams.get("flight");
  if (flightRaw !== null) {
    params.flight = flightRaw;
  }
  }

  const pageSizeRaw = searchParams.get("pageSize");
  if (pageSizeRaw !== null) {
    const parsed = Number.parseInt(pageSizeRaw, 10);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= MAX_PAGE_SIZE) {
      params.pageSize = parsed;
    } else {
      params.pageSize = DEFAULT_PAGE_SIZE;
    }
  }

  return params;
}

export function getUnknownCoverQueryKeys(
  searchParams: { keys: () => Iterable<string> } | URLSearchParams
): string[] {
  const known = new Set<string>(COVER_QUERY_KEYS);
  const unknown: string[] = [];
  for (const key of searchParams.keys()) {
    if (!known.has(key) && !unknown.includes(key)) {
      unknown.push(key);
    }
  }
  return unknown;
}

export function serializeCoverQueryParams(
  params: CoverQueryParams | ParsedCoverQueryParams
): string {
  const search = new URLSearchParams();

  if (params.type !== undefined) {
    search.set("type", String(params.type));
  }
  if (params.amount !== undefined) {
    search.set("amount", params.amount);
  }
  if (params.duration !== undefined) {
    search.set("duration", String(params.duration));
  }
  if (params.flight !== undefined) {
    search.set("flight", params.flight);
  }
  if (params.pageSize !== undefined) {
    search.set("pageSize", String(params.pageSize));
  }

  return search.toString();
}
