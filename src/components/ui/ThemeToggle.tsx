"use client";

import { useTheme } from "@/lib/theme/ThemeProvider";
import { useAriaLive } from "@/components/ui/AriaLiveProvider";

/**
 * Accessible control that cycles the active theme between light and dark.
 *
 * - `aria-pressed` reflects whether dark mode is currently active.
 * - `aria-label` describes the action that will happen on click (e.g.
 *   "Switch to light theme") so screen-reader users know what to expect.
 * - After toggling, the new state is announced via the app-wide polite live
 *   region from AriaLiveProvider so users get one clear confirmation.
 */
export function ThemeToggle() {
  const { resolvedTheme, setPreference: setTheme } = useTheme();
  const { announce } = useAriaLive();

  const isDark = resolvedTheme === "dark";
  const nextTheme = isDark ? "light" : "dark";
  const label = `Switch to ${nextTheme} theme`;

  function handleClick() {
    setTheme(nextTheme);
    announce(`Theme changed to ${nextTheme}`);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--pm-border)] bg-[var(--pm-surface)] text-[var(--pm-text)] transition-colors hover:bg-[var(--pm-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pm-accent)]"
    >
      <span aria-hidden="true">{isDark ? "\u2600\uFE0F" : "\uD83C\uDF19"}</span>
    </button>
  );
}
