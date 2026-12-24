import { fromStroops, formatUsd } from "@/lib/format";
import type { Policy } from "@/lib/api/policies";
import type { ClaimRecord } from "@/lib/domain/realtime";

export interface ExportDataset {
  address: string;
  policies: Policy[];
  claims: ClaimRecord[];
}

/**
 * Escapes a single CSV field per RFC 4180: fields containing a comma, a
 * double quote, or a newline are wrapped in double quotes, and any embedded
 * double quote is doubled. Everything else is returned verbatim.
 */
export function escapeCsvValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Joins a row of values into a single CSV line. */
export function toCsvRow(values: unknown[]): string {
  return values.map(escapeCsvValue).join(",");
}

/** Formats a base-unit amount as human-readable USD, e.g. "$1,234.56". */
export function formatAmount(stroops: string | number | null | undefined): string {
  if (stroops === null || stroops === undefined || stroops === "") return "";
  const numeric = typeof stroops === "number" ? stroops : Number(stroops);
  if (!Number.isFinite(numeric)) return "";
  return formatUsd(fromStroops(numeric));
}

const POLICY_HEADERS = [
  "Policy ID",
  "Policyholder",
  "Coverage Amount (USD)",
  "Coverage Type",
  "Premium (USD)",
  "Active",
  "Created At",
  "Expires At",
];

const CLAIM_HEADERS = [
  "Policy ID",
  "Holder",
  "Payout (USD)",
  "Triggered",
  "Reason",
  "Processed At",
  "Settlement Tx",
];

function policyRow(policy: Policy): string {
  return toCsvRow([
    policy.id,
    policy.holder,
    formatAmount(policy.coverageAmount),
    policy.coverageTypeName,
    formatAmount(policy.premium),
    policy.isActive,
    policy.createdAt,
    new Date(policy.expiresAt * 1000).toISOString(),
  ]);
}

function claimRow(claim: ClaimRecord): string {
  return toCsvRow([
    claim.policyId,
    claim.holder,
    formatAmount(claim.payout),
    claim.triggered,
    claim.reason,
    new Date(claim.processedAt).toISOString(),
    claim.settlementTxHash ?? "",
  ]);
}

/**
 * Builds a CSV document containing both the policy and claim history for a
 * holder. Pure function: no DOM/browser APIs, so it is trivially unit
 * testable. Amounts are emitted in human-readable USD rather than raw
 * base-unit strings.
 */
export function buildPolicyHistoryCsv(dataset?: ExportDataset | null): string {
  const policies = dataset?.policies ?? [];
  const claims = dataset?.claims ?? [];
  const lines: string[] = [];
  lines.push("Policies");
  lines.push(toCsvRow(POLICY_HEADERS));
  for (const policy of policies) lines.push(policyRow(policy));
  lines.push("");
  lines.push("Claims");
  lines.push(toCsvRow(CLAIM_HEADERS));
  for (const claim of claims) lines.push(claimRow(claim));
  return lines.join("\r\n");
}

/**
 * Builds a JSON document containing both the policy and claim history for a
 * holder. Amounts are emitted in human-readable USD alongside the raw
 * base-unit value so the export is self-describing. Pure function.
 */
export function buildPolicyHistoryJson(dataset?: ExportDataset | null): string {
  const policies = dataset?.policies ?? [];
  const claims = dataset?.claims ?? [];
  const payload = {
    address: dataset?.address ?? "",
    exportedAt: new Date().toISOString(),
    policies: policies.map((policy) => ({
      ...policy,
      coverageAmountUsd: formatAmount(policy.coverageAmount),
      premiumUsd: formatAmount(policy.premium),
    })),
    claims: claims.map((claim) => ({
      ...claim,
      payoutUsd: formatAmount(claim.payout),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export interface ExportHistoryResult {
  exported: boolean;
  reason?: "empty";
}

/**
 * Exports policy and claim history as CSV, skipping the download when both
 * arrays are empty or the dataset is missing so callers can show an empty-state
 * message instead of downloading a header-only file.
 */
export function exportPolicyHistoryCsv(
  dataset?: ExportDataset | null,
  filename?: string
): ExportHistoryResult {
  const policies = dataset?.policies ?? [];
  const claims = dataset?.claims ?? [];
  if (policies.length === 0 && claims.length === 0) {
    return { exported: false, reason: "empty" };
  }
  const stamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(
    filename ?? `policy-history-${stamp}.csv`,
    buildPolicyHistoryCsv(dataset),
    "text/csv;charset=utf-8"
  );
  return { exported: true };
}

/**
 * Browser-only wrapper: triggers a file download for the given text content
 * using a Blob and an object URL. Kept separate from the pure builders so
 * the generation logic stays DOM-free and testable.
 */
export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
