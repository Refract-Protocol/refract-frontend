import { useNetworkHealth } from "@/hooks/useNetworkHealth";
import type { StellarNetworkId } from "@/lib/network";
import type { HealthSample } from "@/lib/networkHealth";

const LABEL = {
  healthy: "Healthy",
  degraded: "Degraded",
  unavailable: "Unavailable",
  unreachable: "Unreachable",
  unknown: "Unknown",
} as const;
const COLOR = {
  healthy: "bg-green-500",
  degraded: "bg-yellow-500",
  unavailable: "bg-red-500",
  unreachable: "bg-red-700",
  unknown: "bg-gray-400",
} as const;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STYLES[variant]}`}
      title={error ? error.message : undefined}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {LABELS[variant]}
    </span>
  );
}
