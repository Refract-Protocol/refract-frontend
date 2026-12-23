import { describe, it, expect } from "vitest";
import { computeCapacity, computePoolUtilization } from "./capacity";
import type { PoolStats } from "@/lib/api/pool";

const basePoolStats: PoolStats = {
  totalLiquidity: "1000000",
  availableUsdc: "600000",
  lockedUsdc: "400000",
  totalPremiums: "25000",
  totalClaimsPaid: "5000",
  activePolicies: 12,
  utilizationBps: 4000,
  maxUtilizationBps: 8000,
};

describe("computePoolUtilization", () => {
  it("returns finite 0 and uncapped=true when cap is 0", () => {
    const res = computePoolUtilization(400_000, 0);
    expect(res.utilization).toBe(0);
    expect(Number.isFinite(res.utilization)).toBe(true);
    expect(res.uncapped).toBe(true);
  });

  it("returns finite 0 and uncapped=true when cap is undefined", () => {
    const res = computePoolUtilization(400_000, undefined);
    expect(res.utilization).toBe(0);
    expect(Number.isFinite(res.utilization)).toBe(true);
    expect(res.uncapped).toBe(true);
  });

  it("treats negative caps the same as zero", () => {
    const res = computePoolUtilization(400_000, -500);
    expect(res.utilization).toBe(0);
    expect(Number.isFinite(res.utilization)).toBe(true);
    expect(res.uncapped).toBe(true);
  });

  it("computes the finite utilisation ratio for a positive cap", () => {
    const res = computePoolUtilization(250_000, 1_000_000);
    expect(res.utilization).toBe(0.25);
    expect(res.uncapped).toBe(false);
  });
});

describe("computeCapacity", () => {
  it("returns finite utilisation and uncapped=true when cap is 0, undefined, or negative", () => {
    for (const cap of [0, undefined, -100]) {
      const res = computeCapacity({
        catalogueMax: 100_000,
        onChainMax: 500_000,
        poolStats: basePoolStats,
        cap,
      });
      expect(res.utilization).toBe(0);
      expect(Number.isFinite(res.utilization)).toBe(true);
      expect(res.uncapped).toBe(true);
    }
  });

  it("computes utilisation against a normal positive cap without breaking existing fields", () => {
    const res = computeCapacity({
      catalogueMax: 100_000,
      onChainMax: 500_000,
      poolStats: basePoolStats,
      cap: 800_000,
    });
    expect(res.utilization).toBe(0.5);
    expect(res.uncapped).toBe(false);
    expect(res.effectiveMax).toBe(100_000);
    expect(res.remainingCapacity).toBe(400_000);
  });
});
