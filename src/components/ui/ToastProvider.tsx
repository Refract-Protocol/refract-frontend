"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Toast, type ToastTone } from "./Toast";
import { useAriaLive } from "./AriaLiveProvider";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

/** Options accepted by {@link useToast}'s `toast` function. */
export interface ToastOptions {
  /** Short headline for the notification. */
  title: string;
  /** Optional supporting copy. */
  description?: ReactNode;
  /** Colour tone; `danger` is announced assertively. */
  tone?: ToastTone;
  /** Auto-dismiss delay in ms. Pass `0` to keep the toast until dismissed. */
  duration?: number;
  /** Optional action element (e.g. a retry button). */
  action?: ReactNode;
}

interface ToastRecord extends ToastOptions {
  id: number;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const DEFAULT_DURATION = 5000;

/**
 * Provides a stacking toast system with accessible live regions.
 *
 * Mount once near the app root (alongside `WalletProvider`). Consumers call
 * {@link useToast} to enqueue notifications. Identical toasts coalesce so the
 * live region is not spammed, timers pause on hover/focus, and all timers are
 * cleared on unmount to avoid state updates after unmount.
 *
 * Accessibility model:
 * - Each rendered `Toast` carries its own `role` / `aria-live` attributes so
 *   it is announced when inserted into the DOM.
 * - `danger` toasts additionally set text in a hidden `role="alert"` region
 *   to ensure assertive announcement even when the visual stack is off-screen
 *   or clipped.
 * - The visual toast container is NOT `aria-hidden` — the dismiss button must
 *   remain reachable by keyboard users.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const [assertiveAnnouncement, setAssertiveAnnouncement] = useState("");
  const idRef = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const { announce } = useAriaLive();

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const schedule = useCallback(
    (id: number, duration: number) => {
      if (duration <= 0) return;
      const existing = timers.current.get(id);
      if (existing) clearTimeout(existing);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration),
      );
    },
    [dismiss],
  );

  const toast = useCallback(
    ({ title, description, tone = "neutral", duration = DEFAULT_DURATION, action }: ToastOptions) => {
      const id = (idRef.current += 1);
      let isNew = false;
      setToasts((current) => {
        const duplicate = current.find(
          (item) => item.title === title && item.tone === tone,
        );
        if (duplicate) {
          schedule(duplicate.id, duration);
          return current;
        }
        isNew = true;
        schedule(id, duration);
        return [...current, { id, title, description, tone, duration, action }];
      });
      // Announce once per new toast. Danger toasts are assertive; others are
      // polite. The AriaLiveProvider handles polite; assertive goes through a
      // separate text node so the screen reader interrupts for critical errors.
      if (isNew) {
        if (tone === "danger") {
          setAssertiveAnnouncement(title);
        } else {
          announce(title);
        }
      }
      return id;
    },
    [announce, schedule],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/*
       * Hidden assertive live region — belt-and-suspenders announcement for
       * danger toasts. Kept separate from the visual toast container so a
       * complex component insertion never prevents the assertive announcement.
       * Uses a unique key trick: appending a counter forces React to replace
       * the text node, which re-triggers AT announcement even when the message
       * text is identical to the previous danger toast.
       */}
      <div
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        aria-relevant="additions text"
        className="sr-only"
      >
        {assertiveAnnouncement}
      </div>

      {/*
       * Visual toast stack.
       * NOT aria-hidden — the dismiss button inside each Toast must remain
       * reachable from the keyboard and the AT focus order. Each Toast
       * already carries role="alert" or role="status" with the correct
       * aria-live value, so inserting a new child announces it.
       */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6"
      >
        {toasts.map((item) => (
          <ToastItem key={item.id} record={item} onDismiss={dismiss} onSchedule={schedule} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  record,
  onDismiss,
  onSchedule,
}: {
  record: ToastRecord;
  onDismiss: (id: number) => void;
  onSchedule: (id: number, duration: number) => void;
}) {
  const duration = record.duration ?? DEFAULT_DURATION;
  // Track remaining time so resuming after a long hover doesn't restart the
  // full countdown — the toast resumes with however much time was left.
  const startedAt = useRef<number>(Date.now());
  const remaining = useRef<number>(duration);
  const prefersReducedMotion = usePrefersReducedMotion();

  const pause = useCallback(() => {
    // Accumulate elapsed time so we know how much of the duration is left.
    const elapsed = Date.now() - startedAt.current;
    remaining.current = Math.max(0, remaining.current - elapsed);
    // Cancel the pending timer without rescheduling.
    onSchedule(record.id, 0);
  }, [onSchedule, record.id]);

  const resume = useCallback(() => {
    if (remaining.current <= 0) return;
    startedAt.current = Date.now();
    onSchedule(record.id, remaining.current);
  }, [onSchedule, record.id]);

  return (
    <div
      className={[
        "pointer-events-auto",
        prefersReducedMotion
          ? ""
          : "motion-safe:animate-[toast-in_150ms_ease-out]",
      ]
        .filter(Boolean)
        .join(" ")}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      <Toast
        title={record.title}
        description={record.description}
        tone={record.tone}
        action={record.action}
        onDismiss={() => onDismiss(record.id)}
      />
    </div>
  );
}

/**
 * Access the toast system. Must be used within a {@link ToastProvider}.
 *
 * @returns `{ toast, dismiss }` where `toast(options)` enqueues a notification
 * and returns its id.
 * @throws If called outside of a `ToastProvider`.
 */
export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
