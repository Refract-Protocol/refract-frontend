import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { buildPolicyHistoryCsv, exportPolicyHistoryCsv } from "./exportPolicyHistory";
import type { Policy } from "@/lib/api/policies";

const samplePolicy: Policy = {
  id: "pol-1",
  holder: "GABC123",
  coverageType: 0,
  coverageTypeName: "Stablecoin Depeg",
  coverageAmount: "10000000000",
  premium: "300000000",
  durationDays: 30,
  expiresAt: 1_700_000_000,
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("exportPolicyHistoryCsv", () => {
  const createObjectURL = vi.fn(() => "blob:mock");
  const revokeObjectURL = vi.fn();
  const click = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.spyOn(document, "createElement").mockReturnValue({
      href: "",
      download: "",
      click,
    } as unknown as HTMLAnchorElement);
    vi.spyOn(document.body, "appendChild").mockImplementation((node) => node);
    vi.spyOn(document.body, "removeChild").mockImplementation((node) => node);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
    click.mockClear();
  });

  it("does not trigger a download when history arrays are empty", () => {
    const res = exportPolicyHistoryCsv({
      address: "GABC123",
      policies: [],
      claims: [],
    });
    expect(res).toEqual({ exported: false, reason: "empty" });
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it("does not throw when input is undefined", () => {
    const res = exportPolicyHistoryCsv(undefined);
    expect(res).toEqual({ exported: false, reason: "empty" });
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it("triggers a download and preserves CSV header and column order for non-empty history", () => {
    const dataset = {
      address: "GABC123",
      policies: [samplePolicy],
      claims: [],
    };
    const res = exportPolicyHistoryCsv(dataset, "test.csv");
    expect(res).toEqual({ exported: true });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);

    const csv = buildPolicyHistoryCsv(dataset);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("Policies");
    expect(lines[1]).toBe(
      "Policy ID,Policyholder,Coverage Amount (USD),Coverage Type,Premium (USD),Active,Created At,Expires At"
    );
    expect(lines[2]).toContain("pol-1,GABC123");
  });
});
