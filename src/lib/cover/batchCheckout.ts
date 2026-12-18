import type { PendingPolicy } from "@/lib/realtime/pendingPolicies";

export type BatchCheckoutPolicy = {
  id: string;
  premium: number;
  label?: string;
};

export type DroppedPolicy = {
  policy: BatchCheckoutPolicy;
  reason: "insufficient_balance";
};

export type BatchCheckoutItemOutcome =
  | {
      policy: BatchCheckoutPolicy;
      status: "succeeded";
    }
  | {
      policy: BatchCheckoutPolicy;
      status: "failed";
      error: unknown;
    };

export type BatchCheckoutResult = {
  affordable: BatchCheckoutPolicy[];
  dropped: DroppedPolicy[];
  totalPremium: number;
  affordablePremium: number;
  balance: number;
  outcomes: BatchCheckoutItemOutcome[];
};

/**
 * Pre-flight balance check for a batch checkout.
 *
 * Partitions the selected policies into those the wallet balance can cover and
 * those that must be dropped. Policies are considered in the given order and
 * kept while the running premium total stays within the balance. This does not
 * alter the on-chain transaction shape — it only decides what to build.
 */
export function batchCheckout(
  policies: BatchCheckoutPolicy[],
  balance: number,
): BatchCheckoutResult {
  const affordable: BatchCheckoutPolicy[] = [];
  const dropped: DroppedPolicy[] = [];
  let affordablePremium = 0;
  let totalPremium = 0;

  for (const policy of policies) {
    totalPremium += policy.premium;
    if (affordablePremium + policy.premium <= balance) {
      affordablePremium += policy.premium;
      affordable.push(policy);
    } else {
      dropped.push({ policy, reason: "insufficient_balance" });
    }
  }

  return {
    affordable,
    dropped,
    totalPremium,
    affordablePremium,
    balance,
    outcomes: [],
  };
}

/**
 * Submits each affordable policy independently so a single failure does not
 * discard the results of policies that already succeeded.
 *
 * Returns the pre-flight result augmented with a per-item outcome list. The
 * `affordable`/`dropped`/premium fields keep their existing meaning so callers
 * on the success path are unaffected.
 */
export async function submitBatchCheckout(
  policies: BatchCheckoutPolicy[],
  balance: number,
  submit: (policy: BatchCheckoutPolicy) => Promise<unknown>,
): Promise<BatchCheckoutResult> {
  const preflight = batchCheckout(policies, balance);

  const settled = await Promise.allSettled(
    preflight.affordable.map((policy) => submit(policy)),
  );

  const outcomes: BatchCheckoutItemOutcome[] = preflight.affordable.map(
    (policy, index) => {
      const result = settled[index];
      if (result.status === "fulfilled") {
        return { policy, status: "succeeded" };
      }
      return { policy, status: "failed", error: result.reason };
    },
  );

  return { ...preflight, outcomes };
}

export type { PendingPolicy };