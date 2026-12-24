/**
 * Pure, memoizable selectors for the holder dashboard.
 *
 * These functions derive policy status and portfolio aggregates from raw
 * `Policy[]` and `ClaimRecord[]` inputs. They are intentionally free of React
 * and side effects so they can be unit tested and memoized at the call site.
 */

import type { Policy } from "@/lib/api/policies";
import type { ClaimRecord } from "@/lib/domain/realtime";
import { fromStroops } from "@/lib/format";

export type PolicyStatus = "active" | "expired" | "paid";

export type Provenance = "live" | "fixture" | "mixed";

/**
 * Builds an index of claims keyed by policy id so status resolution is O(1)
 * per policy instead of a linear `claims.find` scan.
 */
export function claimsByPolicyId(claims: ClaimRecord[]): Map<string, ClaimRecord[]> {
  const index = new Map<string, ClaimRecord[]>();
  for (const claim of claims) {
    const existing = index.get(claim.policyId);
    if (existing) {
      existing.push(claim);
    } else {
      index.set(claim.policyId, [claim]);
    }
  }
  return index;
}

/**
 * Resolves a policy's display status.
 *
 * A policy with a claim is `paid`. Otherwise it is `expired` when it is
 * inactive or its `expiresAt` is in the past, and `active` otherwise.
 */
export function policyStatus(
  policy: Policy,
  claims: ClaimRecord[] | Map<string, ClaimRecord[]>,
  now: number = Date.now()
): PolicyStatus {
  const policyClaims = claims instanceof Map ? claims.get(policy.id) : claims;
  if (policyClaims && policyClaims.length > 0) return "paid";
  if (!policy.isActive) return "expired";
  if (policy.expiresAt && new Date(policy.expiresAt).getTime() < now) return "expired";
  return "active";
}

export interface PortfolioSummary {
  totalCoverage: number;
  activePolicies: number;
  totalPolicies: number;
  totalClaims: number;
  provenance: Provenance;
}

/**
 * Aggregates a portfolio into display-ready totals.
 *
 * Coverage is summed in base units with `BigInt` to avoid float drift and
 * converted once at the display boundary. Empty inputs yield zeroed totals.
 */
export function summarizePortfolio(
  policies: Policy[],
  claims: ClaimRecord[],
  provenance: Provenance = "live"
): PortfolioSummary {
  const index = claimsByPolicyId(claims);
  const now = Date.now();

  let coverageBase = 0n;
  let activePolicies = 0;

  for (const policy of policies) {
    coverageBase += BigInt(policy.coverageAmount || "0");
    if (policyStatus(policy, index, now) === "active") activePolicies += 1;
  }

  return {
    totalCoverage: fromStroops(coverageBase.toString()),
    activePolicies,
    totalPolicies: policies.length,
    totalClaims: claims.length,
    provenance,
  };
}

export interface RiskPosition {
  balance?: number | string | null;
  riskScore: number;
}

export interface PortfolioRiskResult {
  weightedRiskScore: number;
  totalBalance: number;
  nonZeroPositions: number;
}

/**
 * Computes the balance-weighted average risk score across positions, excluding
 * any position with a zero, negative, missing, or non-finite balance.
 * Returns a defined zeroed result when no non-zero positions exist.
 */
export function selectPortfolioRisk(
  positions: readonly RiskPosition[] | null | undefined
): PortfolioRiskResult {
  if (!positions || positions.length === 0) {
    return { weightedRiskScore: 0, totalBalance: 0, nonZeroPositions: 0 };
  }

  let totalBalance = 0;
  let weightedSum = 0;
  let nonZeroPositions = 0;

  for (const position of positions) {
    if (position.balance === null || position.balance === undefined || position.balance === "") {
      continue;
    }
    const balance =
      typeof position.balance === "number" ? position.balance : Number(position.balance);
    if (!Number.isFinite(balance) || balance <= 0) {
      continue;
    }
    const riskScore = Number.isFinite(position.riskScore) ? position.riskScore : 0;
    totalBalance += balance;
    weightedSum += balance * riskScore;
    nonZeroPositions += 1;
  }

  if (totalBalance <= 0 || nonZeroPositions === 0) {
    return { weightedRiskScore: 0, totalBalance: 0, nonZeroPositions: 0 };
  }

  return {
    weightedRiskScore: weightedSum / totalBalance,
    totalBalance,
    nonZeroPositions,
  };
}
