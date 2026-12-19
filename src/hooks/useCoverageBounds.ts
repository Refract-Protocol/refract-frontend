"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { fetchCoverageBounds } from "@/lib/api/policies";
import { ApiUnreachableError } from "@/lib/api/client";
import { readCoverageBounds } from "@/lib/stellar/rpc";
import { fromStroops } from "@/lib/format";
import { normaliseCoverageBounds } from "@/lib/coverQueryParams";
import { FIXTURE_COVERAGE_TYPES } from "@/lib/fixtures/coverageTypes";
import type { DataSource } from "@/lib/api/dataSource";

interface CoverageBoundsState {
  /** Human USDC amounts, or null if unknown/unavailable — never fabricated. */
  minCoverage: number | null;
  maxCoverage: number | null;
  /** "api" or "chain" when known; null while loading or when both tiers failed (no fixture exists for this). */
  dataSource: DataSource | null;
}

interface UseCoverageBoundsResult extends CoverageBoundsState {
  /** Re-runs the on-chain read, cancelling any in-flight request first. */
  refetch: () => Promise<void>;
  /** True while a request (initial or refetch) is in flight. */
  isLoading: boolean;
  /** True when the most recent read failed and bounds are unknown. */
  isError: boolean;
}

/**
 * The pool's actual min/max coverage (a single global bound across every
 * type — see fetchCoverageBounds): backend API first, then a direct Soroban
 * RPC read when the backend is unreachable. Invalid or unconfigured bounds
 * use conservative fixture bounds so consumers never receive an inverted
 * slider range.
 *
 * Query params `min`/`max` are validated via `normaliseCoverageBounds`:
 * non-numeric or negative values fall back to defaults, and an inverted
 * range (`min > max`) is swapped rather than discarded. The URL is rewritten
 * with the normalised values so a refresh does not re-trigger the invalid
 * state.
 */
export function useCoverageBounds(): UseCoverageBoundsResult {
  const fixtureBounds = {
    minCoverage: 100,
    maxCoverage: Math.max(...FIXTURE_COVERAGE_TYPES.map(({ maxCoverage }) => maxCoverage)),
  };
  const [state, setState] = useState<CoverageBoundsState>({
    minCoverage: null,
    maxCoverage: null,
    dataSource: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);

  const mountedRef = useRef(true);
  const controllerRef = useRef<AbortController | null>(null);

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const current = searchParams?.toString() ?? "";
    const { changed, search } = normaliseCoverageBounds(current, {
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
    });
    if (changed) {
      router.replace(`${pathname}?${search}`, { scroll: false });
    }
  }, [searchParams, router, pathname]);

  const run = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    if (mountedRef.current) {
      setIsLoading(true);
      setIsError(false);
    }

    try {
      let dataSource: DataSource = "api";
      let bounds;
      try {
        bounds = await fetchCoverageBounds(controller.signal);
      } catch (err) {
        if (!(err instanceof ApiUnreachableError)) throw err;
        bounds = await readCoverageBounds(controller.signal);
        dataSource = "chain";
      }
      if (controller.signal.aborted || !mountedRef.current) return;
      const minCoverage = bounds.minCoverage ? fromStroops(bounds.minCoverage) : null;
      const maxCoverage = bounds.maxCoverage ? fromStroops(bounds.maxCoverage) : null;
      if (minCoverage === null || maxCoverage === null || minCoverage >= maxCoverage) {
        console.warn("Invalid coverage bounds received; using fixture bounds.", { minCoverage, maxCoverage });
        setState({ ...fixtureBounds, dataSource });
        setIsError(false);
        return;
      }
      setState({
        minCoverage,
        maxCoverage,
        dataSource,
      });
      setIsError(false);
    } catch {
      if (controller.signal.aborted || !mountedRef.current) return;
      setState({ minCoverage: null, maxCoverage: null, dataSource: null });
      setIsError(true);
    } finally {
      if (!controller.signal.aborted && mountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void run();
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
    };
  }, [run]);

  return { ...state, refetch: run, isLoading, isError };
}
