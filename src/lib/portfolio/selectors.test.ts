import { describe, it, expect } from "vitest";
import { selectPortfolioRisk, type RiskPosition } from "./selectors";

describe("selectPortfolioRisk", () => {
  it("excludes zero-balance and missing-balance positions from the weighted average without mutating input", () => {
    const positions: RiskPosition[] = [
      { balance: 1000, riskScore: 80 },
      { balance: 0, riskScore: 100 },
      { balance: null, riskScore: 90 },
      { balance: undefined, riskScore: 50 },
      { balance: 3000, riskScore: 40 },
    ];
    const snapshot = positions.map((p) => ({ ...p }));

    const result = selectPortfolioRisk(positions);
    // Weighted average of (1000 * 80 + 3000 * 40) / 4000 = 200000 / 4000 = 50
    expect(result.weightedRiskScore).toBe(50);
    expect(result.totalBalance).toBe(4000);
    expect(result.nonZeroPositions).toBe(2);
    expect(positions).toEqual(snapshot);
  });

  it("returns a defined zeroed result for an all-zero portfolio instead of NaN", () => {
    const result = selectPortfolioRisk([
      { balance: 0, riskScore: 70 },
      { balance: 0, riskScore: 30 },
    ]);
    expect(result).toEqual({
      weightedRiskScore: 0,
      totalBalance: 0,
      nonZeroPositions: 0,
    });
    expect(Number.isNaN(result.weightedRiskScore)).toBe(false);
  });

  it("returns a defined zeroed result for an empty portfolio", () => {
    expect(selectPortfolioRisk([])).toEqual({
      weightedRiskScore: 0,
      totalBalance: 0,
      nonZeroPositions: 0,
    });
  });
});
