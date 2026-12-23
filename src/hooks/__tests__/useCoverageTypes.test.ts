import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FIXTURE_COVERAGE_TYPES } from "@/lib/fixtures/coverageTypes";

const mockFetchCoverageTypes = vi.fn();

vi.mock("@/lib/api/client", () => ({}));

vi.mock("@/lib/api/policies", () => ({
  fetchCoverageTypes: (...args: unknown[]) => mockFetchCoverageTypes(...args),
}));

import { useCoverageTypes } from "../useCoverageTypes";

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client }, children);
  };
}

describe("useCoverageTypes", () => {
  beforeEach(() => {
    mockFetchCoverageTypes.mockResolvedValue({
      coverageTypes: FIXTURE_COVERAGE_TYPES,
    });
  });

  it("returns all coverage types when typeId is undefined or empty string", async () => {
    const { result: undefResult } = renderHook(() => useCoverageTypes(undefined), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(undefResult.current.loading).toBe(false));
    expect(undefResult.current.data).toHaveLength(FIXTURE_COVERAGE_TYPES.length);
    expect(undefResult.current.invalidTypeId).toBe(false);

    const { result: emptyResult } = renderHook(() => useCoverageTypes(""), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(emptyResult.current.loading).toBe(false));
    expect(emptyResult.current.data).toHaveLength(FIXTURE_COVERAGE_TYPES.length);
    expect(emptyResult.current.invalidTypeId).toBe(false);
  });

  it("filters to the matching coverage type for a valid id", async () => {
    const { result } = renderHook(() => useCoverageTypes(2), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.invalidTypeId).toBe(false);
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0]?.id).toBe(2);
    expect(result.current.data?.[0]?.name).toBe("Liquidation Shield");
  });

  it("rejects an unknown type id and falls back to the default instead of returning empty", async () => {
    const { result } = renderHook(() => useCoverageTypes(999), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.invalidTypeId).toBe(true);
    expect(result.current.data).not.toEqual([]);
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0]?.id).toBe(FIXTURE_COVERAGE_TYPES[0]?.id);
  });
});
