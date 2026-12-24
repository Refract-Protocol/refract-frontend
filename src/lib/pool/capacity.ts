import type { PoolStats } from "@/lib/api/pool";

export interface CapacityInput {
  /** Catalogue maximum for the selected coverage type, in USDC. */
  catalogueMax: number;
  /** Global on-chain coverage bound, in USDC. */
  onChainMax: number;
  /** Pool stats, or null when they could not be loaded. */
  poolStats: PoolStats | null;
  /** True when pool stats came from the bundled fixture rather than the API. */
  isFixture?: boolean;
  /** Optional pool cap in USDC; 0, negative, or missing is treated as uncapped. */
  cap?: number | null;
}

export interface CapacityResult {
  /** The effective maximum coverage the buyer may request right now. */
  effectiveMax: number;
  /** Remaining capacity the pool can currently write, clamped to zero. */
  remainingCapacity: number;
  /** Which constraint is the binding one, or null when capacity is unknown. */
  bindingConstraint: "catalogue" | "onChain" | "pool" | null;
  /** True when pool stats were unavailable and capacity could not be verified. */
  capacityUnverified: boolean;
  /** True when the pool has no free capacity to write new coverage. */
  coverageUnavailable: boolean;
  /** Pool utilisation ratio against `cap` (0 when uncapped). Always finite. */
  utilization: number;
  /** True when the pool has no positive cap set (0, negative, or missing). */
  uncapped: boolean;
}

/**
 * Computes pool utilisation as a finite ratio against `cap`.
 * A zero, negative, or missing cap is treated as uncapped and yields `0`.
 */
export function computePoolUtilization(
  used: number,
  cap?: number | null
): { utilization: number; uncapped: boolean } {
  if (cap === undefined || cap === null || !Number.isFinite(cap) || cap <= 0) {
    return { utilization: 0, uncapped: true };
  }
  if (!Number.isFinite(used) || used <= 0) {
    return { utilization: 0, uncapped: false };
  }
  return { utilization: used / cap, uncapped: false };
}

/**
 * Computes the maximum coverage the pool can currently write, reconciling the
 * catalogue max, the global on-chain bound and the pool's free capacity
 * (respecting maxUtilizationBps).
 *
 * Utilization is expressed in basis points and can legitimately exceed the
 * maximum after payouts; negative remaining capacity clamps to zero and yields
 * a `coverageUnavailable` state rather than a negative maximum.
 */
export function computeCapacity(input: CapacityInput): CapacityResult {
  const { catalogueMax, onChainMax, poolStats, isFixture = false, cap } = input;

  const boundsMax = Math.min(catalogueMax, onChainMax);
  const boundsConstraint: "catalogue" | "onChain" =
    catalogueMax <= onChainMax ? "catalogue" : "onChain";

  // Fixture-derived stats must not be presented as a verified capacity limit.
  if (!poolStats || isFixture) {
    const { utilization, uncapped } = computePoolUtilization(0, cap);
    return {
      effectiveMax: boundsMax,
      remainingCapacity: 0,
      bindingConstraint: boundsConstraint,
      capacityUnverified: true,
      coverageUnavailable: false,
      utilization,
      uncapped,
    };
  }

  const maxUtilizationBps = Number.isFinite(poolStats.maxUtilizationBps)
    ? poolStats.maxUtilizationBps
    : 0;
  const rawLocked = Number(poolStats.lockedUsdc);
  const lockedUsdc = Number.isFinite(rawLocked) ? rawLocked : 0;
  const rawAvailable = Number(poolStats.availableUsdc);
  const availableUsdc = Number.isFinite(rawAvailable) ? rawAvailable : 0;

  const maxUtilizedUsdc = (availableUsdc + lockedUsdc) * (maxUtilizationBps / 10_000);
  const remainingCapacity = Math.max(0, Math.floor(maxUtilizedUsdc - lockedUsdc));

  const coverageUnavailable = remainingCapacity <= 0;
  const poolIsBinding = remainingCapacity < boundsMax;
  const { utilization, uncapped } = computePoolUtilization(lockedUsdc, cap);

  return {
    effectiveMax: poolIsBinding ? remainingCapacity : boundsMax,
    remainingCapacity,
    bindingConstraint: poolIsBinding ? "pool" : boundsConstraint,
    capacityUnverified: false,
    coverageUnavailable,
    utilization,
    uncapped,
  };
}

export function describeBindingConstraint(constraint: CapacityResult["bindingConstraint"]): string {
  switch (constraint) {
    case "catalogue":
      return "the maximum for this coverage type";
    case "onChain":
      return "the on-chain coverage limit";
    case "pool":
      return "the pool's available capacity";
    default:
      return "the available limits";
  }
}
