import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePagination } from './usePagination';

describe('usePagination', () => {
  it('clamps the page index when the item count shrinks', () => {
    const { result, rerender } = renderHook(
      ({ totalItems }: { totalItems: number }) =>
        usePagination({ totalItems, pageSize: 2, initialPageIndex: 2 }),
      { initialProps: { totalItems: 10 } },
    );

    expect(result.current.pageIndex).toBe(2);

    act(() => {
      rerender({ totalItems: 5 });
    });

    expect(result.current.pageIndex).toBe(1);
    expect(result.current.canNextPage).toBe(false);
  });

  it('moves back when the total shrinks while on the last page', () => {
    const { result, rerender } = renderHook(
      ({ totalItems }: { totalItems: number }) =>
        usePagination({ totalItems, pageSize: 3, initialPageIndex: 0 }),
      { initialProps: { totalItems: 9 } },
    );

    // Navigate to the last page (index 2 of 3 pages).
    act(() => {
      result.current.goToNextPage();
      result.current.goToNextPage();
    });

    expect(result.current.pageIndex).toBe(2);
    expect(result.current.canNextPage).toBe(false);

    // Data shrinks to 4 items -> 2 pages, last valid index is 1.
    act(() => {
      rerender({ totalItems: 4 });
    });

    expect(result.current.pageIndex).toBe(1);
    expect(result.current.canNextPage).toBe(false);
  });

  it('preserves the current page when the total is unchanged', () => {
    const { result, rerender } = renderHook(
      ({ totalItems }: { totalItems: number }) =>
        usePagination({ totalItems, pageSize: 2, initialPageIndex: 0 }),
      { initialProps: { totalItems: 10 } },
    );

    act(() => {
      result.current.goToNextPage();
    });

    expect(result.current.pageIndex).toBe(1);

    act(() => {
      rerender({ totalItems: 10 });
    });

    expect(result.current.pageIndex).toBe(1);
  });

  it('does not clamp while totalItems is still loading', () => {
    const { result } = renderHook(() =>
      usePagination({ totalItems: 0, pageSize: 2, initialPageIndex: 2 }),
    );

    expect(result.current.pageIndex).toBe(2);
  });
});