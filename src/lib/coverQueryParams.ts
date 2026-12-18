import type { ReadonlyURLSearchParams } from "next/navigation";

export const COVER_QUERY_KEYS = [
  "page",
  "type",
  "sort",
  "q",
] as const;

export type CoverQueryKey = (typeof COVER_QUERY_KEYS)[number];

export interface CoverQueryParams {
  page?: number;
  type?: string;
  sort?: string;
  q?: string;
}

export interface ParsedCoverQueryParams extends CoverQueryParams {
  rejectedKeys: CoverQueryKey[];
}

export interface ParseQueryParamsOptions {
  defaults?: CoverQueryParams;
}

export function parseCoverQueryParams(
  searchParams: ReadonlyURLSearchParams,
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

  const type = searchParams.get("type");
  if (type !== null) {
    if (type.trim() !== "") {
      params.type = type;
    } else {
      params.rejectedKeys.push("type");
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

  const q = searchParams.get("q");
  if (q !== null) {
    params.q = q;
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

  if (params.page !== undefined) {
    search.set("page", String(params.page));
  }
  if (params.type !== undefined) {
    search.set("type", params.type);
  }
  if (params.sort !== undefined) {
    search.set("sort", params.sort);
  }
  if (params.q !== undefined) {
    search.set("q", params.q);
  }

  return search.toString();
}
