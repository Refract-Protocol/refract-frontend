"use client";

import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import type { BadgeTone } from "./Badge";

/**
 * Visual tone for a toast. Mirrors {@link BadgeTone} so status colours stay
 * consistent across the app.
 */
export type ToastTone = BadgeTone;

/**
 * A single toast notification rendered inside the {@link ToastProvider} stack.
 */
export interface ToastProps extends HTMLAttributes<HTMLDivElement> {
  /** Short headline for the notification. */
  title: string;
  /** Optional supporting copy. */
  description?: ReactNode;
  /**
   * Colour tone — also controls the ARIA live semantics:
   * - `danger` → `role="alert"` (assertive, interrupts the screen reader)
   * - all others → `role="status"` (polite, waits for a pause in speech)
   */
  tone?: ToastTone;
  /** Optional action element (e.g. a retry button). */
  action?: ReactNode;
  /** Called when the user dismisses the toast. */
  onDismiss?: () => void;
}

const toneClass: Record<ToastTone, string> = {
  safe: "pm-tag-safe",
  risk: "pm-tag-risk",
  danger: "pm-tag-danger",
  violet: "pm-tag-violet",
  neutral: "pm-tag-neutral",
};

/**
 * Presentational toast card. Layout, stacking and timers are owned by
 * {@link ToastProvider}; this component only renders a single entry.
 *
 * Accessibility:
 * - `danger` toasts use `role="alert"` which implies `aria-live="assertive"` —
 *   the screen reader interrupts to announce critical errors immediately.
 * - All other tones use `role="status"` which implies `aria-live="polite"` —
 *   the announcement waits for the current utterance to finish.
 * - `aria-atomic="true"` ensures the full title + description is read as a
 *   single unit rather than piecemeal.
 * - The dismiss button has an explicit `aria-label` so icon-only buttons are
 *   understood by all AT.
 * - The timer is paused while the toast has keyboard focus or the pointer is
 *   over it (handled by {@link ToastProvider}'s `ToastItem` wrapper).
 */
export const Toast = forwardRef<HTMLDivElement, ToastProps>(function Toast(
  { title, description, tone = "neutral", action, onDismiss, className, ...rest },
  ref,
) {
  // role="alert" implies aria-live="assertive"; role="status" implies
  // aria-live="polite". Explicitly setting aria-live alongside role is
  // redundant and can confuse some AT implementations, so we set only role.
  const role = tone === "danger" ? "alert" : "status";

  return (
    <div
      ref={ref}
      role={role}
      aria-atomic="true"
      className={[
        "pm-panel pointer-events-auto flex w-full max-w-sm items-start gap-3 p-4 shadow-lg",
        toneClass[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        {description ? (
          <p className="mt-1 text-sm opacity-80">{description}</p>
        ) : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={onDismiss}
        className="shrink-0 rounded p-1 text-sm opacity-70 transition-opacity hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        ×
      </button>
    </div>
  );
});

export default Toast;
