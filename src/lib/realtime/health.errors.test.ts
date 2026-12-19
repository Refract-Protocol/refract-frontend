import { describe, expect, it, vi } from "vitest";
import { RealtimeHealthStore, RealtimeStatus } from "./health";

describe("realtime health transport errors", () => {
  it("retains a sanitized failure reason and emits the error snapshot", () => {
    const health = new RealtimeHealthStore();
    const listener = vi.fn();
    health.subscribe(listener);

    health.recordError(new Error("socket failed for wss://user:secret@example.test?token=abc"));

    expect(health.getSnapshot()).toMatchObject({
      status: RealtimeStatus.Error,
      lastError: "socket failed for wss://user:[REDACTED]@example.test?token=[REDACTED]",
      errorCount: 1,
    });
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        error: health.getSnapshot().lastError,
      })
    );
  });
});
