/**
 * Emits a single console warning when the Sentry DSN is absent at startup.
 *
 * Rules:
 * - Never logs the DSN value itself.
 * - Skips the warning in test environments (NODE_ENV === "test") where
 *   Sentry is intentionally left unconfigured.
 * - Calls through to the provided init function only when the DSN is present.
 */
export function warnMissingDsnAndInit(
  dsn: string | undefined,
  init: () => void
): void {
  if (process.env.NODE_ENV === "test") {
    return;
  }

  if (!dsn) {
    console.warn(
      "[monitoring] Sentry is not initialised: NEXT_PUBLIC_SENTRY_DSN is not set. " +
        "Error reporting will be disabled for this deployment."
    );
    return;
  }

  init();
}
