import { Alert } from "./Alert";

/**
 * Error detail that can be surfaced alongside the fixture notice.
 *
 * Accepts either a plain message string or an `Error` instance (or anything
 * error-like) so callers can pass the caught fallback error straight through.
 */
export type FixtureNoticeError = string | Error | { message?: string } | null | undefined;

/**
 * Normalize a fallback error into a short, user-safe detail string.
 *
 * Returns `undefined` when there is nothing meaningful to show, so the notice
 * can fall back to its canonical wording.
 */
export function getFixtureErrorDetail(error: FixtureNoticeError): string | undefined {
  if (!error) return undefined;
  if (typeof error === "string") {
    const trimmed = error.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  const message = typeof error.message === "string" ? error.message.trim() : "";
  return message.length > 0 ? message : undefined;
}

/**
 * Canonical "showing example data" notice.
 *
 * The Refract API is not always reachable from every environment (local dev,
 * previews, static exports). When that happens the pages fall back to bundled
 * fixture data. This composition renders the single, canonical wording for
 * that state so every page communicates it identically.
 *
 * @param props.className - Optional extra classes forwarded to the underlying `Alert`.
 * @param props.action - Optional action slot (e.g. a "Retry" button).
 * @param props.error - Optional error captured on the fallback path; when present,
 *   a short detail line is shown so the failure is observable to the user.
 */
export function FixtureNotice({
  className,
  action,
  error,
}: {
  className?: string;
  action?: React.ReactNode;
  error?: FixtureNoticeError;
}) {
  const detail = getFixtureErrorDetail(error);

  return (
    <Alert tone="warning" title="Showing example data" className={className} action={action}>
      The Refract API isn&apos;t reachable from this environment, so the figures below come from
      bundled example data.
      {detail ? (
        <span className="mt-1 block text-xs opacity-80">Details: {detail}</span>
      ) : null}
    </Alert>
  );
}
</｜｜DSML｜｜ parameter>
</｜｜DSML｜｜ invoke>
</｜｜DSML｜｜ calls>