import type { WebVitalsEvent } from "@/app/web-vitals";

const BATCH_DELAY_MS = 2_000;
const MAX_BATCH_SIZE = 32;
const events: WebVitalsEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | undefined;

function flush(): void {
  flushTimer = undefined;
  if (events.length === 0 || typeof window === "undefined" || process.env.NODE_ENV !== "production") return;

  const batch = events.splice(0, MAX_BATCH_SIZE);
  const body = JSON.stringify({ type: "web-vitals", events: batch });
  if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/analytics", body)) return;

  void fetch("/api/analytics", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);

  if (events.length > 0) scheduleFlush();
}

function scheduleFlush(): void {
  if (flushTimer === undefined) flushTimer = setTimeout(flush, BATCH_DELAY_MS);
}

export function reportWebVitals(event: WebVitalsEvent): void {
  if (process.env.NODE_ENV !== "production" || typeof window === "undefined") return;
  events.push(event);
  if (events.length >= MAX_BATCH_SIZE) {
    if (flushTimer !== undefined) clearTimeout(flushTimer);
    flush();
  } else {
    scheduleFlush();
  }
}
