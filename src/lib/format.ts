/** Shared number/currency formatting helpers used across pages. */

import { usePreferencesStore } from "@/lib/store/preferencesStore";

/**
 * Number of decimal places USDC supports (7-decimal base units / stroops).
 */
export const USDC_DECIMALS = 7;

/**
 * Parse a user-entered amount string into a finite number.
 *
 * Returns `null` for empty, whitespace-only, non-numeric, or `NaN` input so
 * callers can distinguish "no value" from a real numeric value (including 0).
 */
export function parseAmount(input: string | null | undefined): number | null {
  if (input == null) return null;
  const trimmed = input.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return null;
  return value;
}

/**
 * Convert a decimal amount into base units (stroops for USDC) as a string,
 * the shape every API endpoint expects.
 *
 * @param decimals Asset precision; defaults to USDC's 7 decimals.
 *
 * Throws a typed error when handed a non-finite number so an invalid amount
 * can never silently reach `BigInt` and surface as a raw `RangeError`.
 */
export function toStroops(amount: number, decimals: number = USDC_DECIMALS): string {
  if (!Number.isFinite(amount)) {
    throw new TypeError(`toStroops: expected a finite number, received ${amount}`);
  }
  const scaled = Math.round(amount * 10 ** decimals);
  return BigInt(Object.is(scaled, -0) ? 0 : scaled).toString();
}

/**
 * Minimum deposit accepted by the protocol, in USDC.
 *
 * Documented here so both the deposit form and any future callers share a
 * single source of truth for the protocol floor.
 */
export const MIN_DEPOSIT_USDC = 1;

/**
 * Converts a base-unit amount (1e7 per USDC by default) back to a human float.
 *
 * @param decimals Asset precision; defaults to USDC's 7 decimals.
 */
export function fromStroops(
  value: string | number | bigint,
  decimals: number = USDC_DECIMALS
): number {
  return Number(value) / 10 ** decimals;
}

/**
 * Resolves the locale used for display formatting. Falls back to "en-US"
 * (today's behaviour) when the store is unavailable, e.g. during SSR or
 * before the persisted preferences have hydrated.
 */
function resolveLocale(): string {
  try {
    return usePreferencesStore.getState().locale || "en-US";
  } catch {
    return "en-US";
  }
}

const numberFormatterCache = new Map<string, Intl.NumberFormat>();
const dateFormatterCache = new Map<string, Intl.DateTimeFormat>();

function stableOptionKey(options: object): string {
  return Object.keys(options)
    .sort()
    .map((key) => {
      const value = (options as Record<string, unknown>)[key];
      return `${JSON.stringify(key)}:${JSON.stringify(value)}`;
    })
    .join(",");
}

function getNumberFormatter(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${JSON.stringify(locale)}|${stableOptionKey(options)}`;
  let formatter = numberFormatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, options);
    numberFormatterCache.set(key, formatter);
  }
  return formatter;
}

function getDateFormatter(
  locale: string,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  const key = `${JSON.stringify(locale)}|${stableOptionKey(options)}`;
  let formatter = dateFormatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    dateFormatterCache.set(key, formatter);
  }
  return formatter;
}

/**
 * Format an asset amount for display.
 *
 * @param value The amount to render.
 * @param decimals Asset precision. When omitted, the amount is rendered with a
 *   fixed 7 decimal places (the historical behaviour, kept so existing
 *   snapshots do not change). When passed explicitly, the amount is rendered
 *   with up to `decimals` places and trailing zeros are trimmed.
 */
export function formatAmount(value: number, decimals?: number): string {
  if (decimals === undefined) {
    return value.toFixed(USDC_DECIMALS);
  }
  const fixed = value.toFixed(decimals);
  return fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
}

export function formatUsd(value: number, opts: Intl.NumberFormatOptions = {}): string {
  const locale = resolveLocale();
  const options: Intl.NumberFormatOptions = {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    ...opts,
  };
  return getNumberFormatter(locale, options).format(value);
}

/**
 * Compact USD for large figures: "$1.5K", "$2M", "$3B". Values under $1,000
 * keep full cents ("$12.34").
 */
export function formatCompactUsd(value: number): string {
  if (Math.abs(value) < 1000) return formatUsd(value);
  const locale = resolveLocale();
  return getNumberFormatter(locale, {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

type TimeInput = number | string | Date;

const toMs = (t: TimeInput): number => (typeof t === "number" ? t : new Date(t).getTime());

/**
 * Renders a past timestamp as "3 days ago", "2 weeks ago", etc. Accepts ms
 * since epoch, an ISO string, or a Date; `now` is injectable for tests.
 */
export function formatRelativeTime(timestamp: TimeInput, now: TimeInput = Date.now()): string {
  const seconds = Math.max(0, Math.floor((toMs(now) - toMs(timestamp)) / 1000));
  const units: [string, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, secondsInUnit] of units) {
    const count = Math.floor(seconds / secondsInUnit);
    if (count >= 1) return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
  }
  return "just now";
}

/**
 * Count the number of significant decimal places in a numeric string.
 *
 * Returns 0 for values without a fractional part and `null` when the string
 * is not a plain decimal number (e.g. `abc`, `1e3`, `Infinity`).
 */
export function decimalPlaces(input: string | null | undefined): number | null {
  if (input == null) return null;
  const trimmed = input.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const dot = trimmed.indexOf(".");
  if (dot === -1) return 0;
  return trimmed.length - dot - 1;
}

/**
 * Truncate a user-entered amount string to at most `maxDecimals` fractional
 * digits, so values beyond the asset's precision (e.g. stroops for Stellar)
 * are clamped at the point of entry rather than silently truncated later.
 *
 * Non-numeric input is returned unchanged so the caller can still surface a
 * validation error; a trailing decimal point ("1.") is preserved.
 */
export function truncateDecimals(
  input: string,
  maxDecimals: number = USDC_DECIMALS
): string {
  if (maxDecimals < 0) return input;
  const dot = input.indexOf(".");
  if (dot === -1) return input;
  const fraction = input.slice(dot + 1);
  if (fraction.length <= maxDecimals) return input;
  return input.slice(0, dot + 1 + maxDecimals);
}

/**
 * Classify a user-entered amount for a form field.
 *
 * Returns a discriminated result so callers can derive the inline error, the
 * submit-button disabled state and the preview from a single source of truth.
 * `value` is only present when the input is a valid, in-range amount.
 */
export type AmountValidation =
  { status: "empty" } | { status: "invalid"; error: string } | { status: "valid"; value: number };

export interface ValidateAmountOptions {
  /** Reject amounts strictly below this value. */
  min?: number;
  /** Reject amounts strictly above this value. */
  max?: number;
  /** Reject amounts with more fractional digits than this. */
  maxDecimals?: number;
  /** Human-readable label used in error messages (e.g. "deposit"). */
  label?: string;
}

/**
 * Validate a user-entered amount string against optional bounds.
 *
 * Parse-first: unparseable input is rejected before any comparison, so
 * `NaN`-style inputs can never slip through a `value > max` check.
 */
export function validateAmount(
  input: string | null | undefined,
  options: ValidateAmountOptions = {}
): AmountValidation {
  const { min, max, maxDecimals, label = "amount" } = options;
  const trimmed = input?.trim() ?? "";
  if (trimmed === "") return { status: "empty" };

  const value = parseAmount(trimmed);
  if (value === null) {
    return { status: "invalid", error: `Enter a valid ${label}.` };
  }
  if (value <= 0) {
    return { status: "invalid", error: `Enter a ${label} greater than 0.` };
  }
  if (maxDecimals !== undefined) {
    const places = decimalPlaces(trimmed);
    if (places === null || places > maxDecimals) {
      return {
        status: "invalid",
        error: `Use at most ${maxDecimals} decimal places.`,
      };
    }
  }
  if (min !== undefined && value < min) {
    return { status: "invalid", error: `Minimum ${label} is ${min}.` };
  }
  if (max !== undefined && value > max) {
    return { status: "invalid", error: `Maximum ${label} is ${max}.` };
  }
  return { status: "valid", value };
}

/**
 * Format a Stellar base-unit amount (stroops) as a human-readable string.
 *
 * Converts from base units using `decimals` and renders the result with
 * exactly `decimals` fractional digits, so the precision matches the asset's
 * declared scale rather than always showing 7 decimal places.
 *
 * @param stroops  On-chain base-unit value (string, number, or bigint).
 * @param decimals Asset precision; defaults to 7 (USDC / XLM stroops).
 *                 Pass the asset's `AssetInfo.decimals` where it is already
 *                 available; do not add new asset lookups for this alone.
 *
 * @example
 * formatStellarAmount("10000000")           // "1.0000000"  (USDC, 7 dp)
 * formatStellarAmount("100", 2)             // "1.00"       (2-decimal asset)
 * formatStellarAmount("1000000000000000000", 18) // "1.000000000000000000"
 */
export function formatStellarAmount(
  stroops: string | number | bigint,
  decimals: number = USDC_DECIMALS
): string {
  const human = fromStroops(stroops, decimals);
  const locale = resolveLocale();
  return getNumberFormatter(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  }).format(human);
}

/** "Oct 5, 2026" — the short date used for expiry and unlock displays. */
export function formatShortDate(timestampMs: number): string {
  return getDateFormatter("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(timestampMs));
}

/** Full-precision local date/time, used as a countdown's `title` and screen-reader text. */
export function formatFullDateTime(timestampMs: number): string {
  return getDateFormatter("en-US", { dateStyle: "long", timeStyle: "short" }).format(
    new Date(timestampMs)
  );
}

/**
 * Coarse remaining-time text: "3 days, 4 hours", "2 hours, 5 minutes",
 * "5 minutes", or "less than a minute". Non-positive input yields "".
 */
export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return ms > 0 ? "less than a minute" : "";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (days > 0)
    return hours > 0 ? `${plural(days, "day")}, ${plural(hours, "hour")}` : plural(days, "day");
  if (hours > 0)
    return mins > 0 ? `${plural(hours, "hour")}, ${plural(mins, "minute")}` : plural(hours, "hour");
  return plural(mins, "minute");
}

/** "in 3 days" for future timestamps, "3 days ago" (via `formatRelativeTime`) for past ones. */
export function formatRelativeFromNow(timestampMs: number): string {
  const diff = timestampMs - Date.now();
  if (diff <= 0) return formatRelativeTime(timestampMs);
  const duration = formatDuration(diff);
  return duration ? `in ${duration}` : "in less than a minute";
}
