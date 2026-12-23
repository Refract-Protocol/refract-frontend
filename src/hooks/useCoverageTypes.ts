"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchCoverageTypes, type CoverageTypeInfo } from "@/lib/api/policies";
import { FIXTURE_COVERAGE_TYPES, findCoverageTypeById } from "@/lib/fixtures/coverageTypes";
import { queryFnWithFixtureFallback } from "@/lib/query/fixtureFallback";

interface CoverageTypesState {
  data: CoverageTypeInfo[] | null;
  loading: boolean;
  error: string | null;
  /** True when we fell back to the local fixture because the API was unreachable. */
  isFixture: boolean;
  /** True when a non-empty typeId was requested that is not in the known catalogue. */
  invalidTypeId: boolean;
}

/**
 * Loads the coverage catalogue from GET /api/v1/policies/types, falling back
 * to the bundled fixture (src/lib/fixtures/coverageTypes.ts) when the
 * backend isn't reachable so the page still works end-to-end offline.
 *
 * When an optional `typeId` is supplied, it is validated against the known
 * coverage types; an unknown or stale id falls back to the default type
 * instead of returning an empty list and flags `invalidTypeId: true`.
 */
export function useCoverageTypes(typeId?: number | string | null): CoverageTypesState {
  const { data: result, isLoading } = useQuery({
    queryKey: ["coverageTypes"],
    queryFn: ({ signal }) =>
      queryFnWithFixtureFallback(
        async () => (await fetchCoverageTypes(signal)).coverageTypes,
        () => FIXTURE_COVERAGE_TYPES,
        { signal, errorMessage: "Failed to load coverage types" }
      ),
  });

  const rawData = result?.data ?? null;
  const hasFilter =
    typeId !== undefined &&
    typeId !== null &&
    !(typeof typeId === "string" && typeId.trim() === "");

  let data = rawData;
  let invalidTypeId = false;

  if (hasFilter) {
    const catalogue = rawData ?? FIXTURE_COVERAGE_TYPES;
    const matched = findCoverageTypeById(typeId, catalogue);
    if (matched) {
      data = rawData ? [matched] : null;
    } else {
      invalidTypeId = true;
      const fallback = catalogue[0] ?? FIXTURE_COVERAGE_TYPES[0];
      data = rawData ? (fallback ? [fallback] : []) : null;
    }
  }

  return {
    data,
    loading: isLoading,
    error: result?.error ?? null,
    isFixture: result?.isFixture ?? false,
    invalidTypeId,
  };
}
