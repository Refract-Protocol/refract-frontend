"use client";

import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import type { ToastTone } from "@/components/ui/Toast";

const TONES: { tone: ToastTone; label: string; description: string }[] = [
  { tone: "neutral", label: "Info toast", description: "Trigger a polite (role=status) notification" },
  { tone: "safe", label: "Success toast", description: "Trigger a polite success notification" },
  { tone: "risk", label: "Warning toast", description: "Trigger a polite warning notification" },
  { tone: "danger", label: "Error toast", description: "Trigger an assertive (role=alert) error notification" },
  { tone: "violet", label: "Accent toast", description: "Trigger a polite accent notification" },
];

/**
 * Gallery demo for the Toast system.
 * Must be a Client Component because it calls useToast (context hook).
 */
export function ToastDemo() {
  const { toast } = useToast();

  return (
    <div className="flex flex-wrap gap-2">
      {TONES.map(({ tone, label, description }) => (
        <Button
          key={tone}
          variant="outline"
          size="sm"
          onClick={() =>
            toast({
              title: label,
              description,
              tone,
              duration: 6000,
            })
          }
        >
          {label}
        </Button>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          toast({
            title: "Persistent notification",
            description: "This toast stays until you dismiss it.",
            tone: "neutral",
            duration: 0,
          })
        }
      >
        Persistent toast
      </Button>
    </div>
  );
}
