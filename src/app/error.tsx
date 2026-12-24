"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { useAriaLive } from "@/components/ui/AriaLiveProvider";
import ErrorState from "@/components/ui/ErrorState";

const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { announce } = useAriaLive();
  const message = error.message || FALLBACK_MESSAGE;

  useEffect(() => {
    // Report to Sentry even when the error has no message.
    Sentry.captureException(error);
    announce(message);
  }, [error, message, announce]);

  return (
    <div className="min-h-screen bg-pm-bg">
      <Navbar />
      <main id="main-content" tabIndex={-1}>
        <Container className="flex min-h-[70vh] items-center justify-center py-16">
          <ErrorState
            title="Something went wrong"
            description="This is a client-side error in the UI — no funds or on-chain state are affected. You can try again."
            reference={error.digest}
            onRetry={reset}
            retryLabel="Try again"
            secondaryAction={{ label: "Back to home", href: "/" }}
          />
        </Container>
      </main>
      <Footer />
    </div>
  );
}
