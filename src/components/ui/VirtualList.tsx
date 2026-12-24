"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { computeWindow, computeOffsets } from "@/lib/virtualWindow";

interface VirtualListProps<T> {
  items: T[];
  rowHeight: number;
  height: number;
  getKey: (item: T) => string;
  renderRow: (item: T, index: number) => ReactNode;
  overscan?: number;
  className?: string;
  /** Fired when the user is scrolled to the bottom, for reveal-on-scroll logic. */
  onAtBottomChange?: (atBottom: boolean) => void;
  label?: string;
}

/**
 * Fixed-row-height windowed list. Renders only the visible slice plus overscan,
 * keeps rows in a `list`/`listitem` structure with aria-setsize/posinset so
 * screen readers still know the full length, and preserves scroll position when
 * items are appended (the container owns scrollTop).
 */
export function VirtualList<T>({
  items,
  rowHeight,
  height,
  getKey,
  renderRow,
  overscan = 4,
  className,
  onAtBottomChange,
  label,
}: VirtualListProps<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const [scrollTop, setScrollTop] = useState(0);
  const [measuredRowHeight, setMeasuredRowHeight] = useState(rowHeight);

  // Measure the rendered row height once per rowHeight change instead of on
  // every scroll frame.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const firstRow = el.querySelector<HTMLElement>("[data-virtual-index]");
    const measured = firstRow?.getBoundingClientRect().height;
    if (measured && Math.abs(measured - measuredRowHeight) > 0.5) {
      setMeasuredRowHeight(measured);
    }
  }, [rowHeight, measuredRowHeight, items.length]);

  // Cumulative row offsets, memoised against item count and measured height so
  // scrolling only slices the cached array.
  const offsets = useMemo(
    () => computeOffsets(items.length, measuredRowHeight),
    [items.length, measuredRowHeight],
  );

  const onScroll = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setScrollTop(el.scrollTop);
    const now = el.scrollHeight - el.scrollTop - el.clientHeight < 2;
    if (now !== atBottom.current) {
      atBottom.current = now;
      onAtBottomChange?.(now);
    }
  }, [onAtBottomChange]);

  useEffect(() => {
    const el = ref.current;
    if (el && el.scrollTop > el.scrollHeight) el.scrollTop = 0;
  }, [items.length]);

  const w = computeWindow(items.length, measuredRowHeight, scrollTop, height, overscan);
  const offsetTop = offsets[Math.min(w.start, offsets.length - 1)] ?? 0;

  // Keep keyboard focus reachable across virtualized rows: when focus moves to a
  // row that is outside the rendered window (e.g. via Tab from a sibling or a
  // programmatic focus), scroll it into view so it gets rendered.
  const onFocus = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      const el = ref.current;
      if (!el) return;
      const row = (e.target as HTMLElement).closest<HTMLElement>("[data-virtual-index]");
      if (!row) return;
      const index = Number(row.dataset.virtualIndex);
      if (Number.isNaN(index)) return;
      const top = offsets[index] ?? index * measuredRowHeight;
      const bottom = top + measuredRowHeight;
      if (top < el.scrollTop) {
        el.scrollTop = top;
      } else if (bottom > el.scrollTop + el.clientHeight) {
        el.scrollTop = bottom - el.clientHeight;
      }
    },
    [offsets, measuredRowHeight],
  );

  return (
    <div
      ref={ref}
      onScroll={onScroll}
      onFocus={onFocus}
      style={{ height, overflowY: "auto" }}
      className={className}
      role="list"
      aria-label={label}
    >
      <div style={{ height: w.totalHeight, position: "relative" }}>
        <div style={{ transform: `translateY(${offsetTop}px)` }}>
          {items.slice(w.start, w.end).map((item, i) => (
            <div
              key={getKey(item)}
              role="listitem"
              aria-setsize={items.length}
              aria-posinset={w.start + i + 1}
              aria-rowcount={items.length}
              aria-rowindex={w.start + i + 1}
              data-virtual-index={w.start + i}
              style={{ height: measuredRowHeight }}
            >
              {renderRow(item, w.start + i)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
