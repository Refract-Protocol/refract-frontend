"use client";

import dynamic from "next/dynamic";
import { TextBlockSkeleton } from "@/components/ui/RealtimeSkeletons";

/**
 * Dev-only realtime panel: connection status, negotiated transport, decode
 * path, de-duplication counters and a live event log.
 *
 * Gated by the /dev layout (`NEXT_PUBLIC_ENABLE_UI_GALLERY`). Point it at the
 * mock server with `?api=http://127.0.0.1:4010/api/v1` (see
 * `npm run mock:realtime`); without it, it inspects the app-wide client.
 *
 * The inspector is lazy-loaded so its dependencies stay out of the dev route's
 * initial chunk (same pattern as `src/app/dev/ui/page.tsx`).
 */

const RealtimeInspector = dynamic(
  () => import("@/components/dev/RealtimeInspector"),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-6" data-testid="realtime-inspector-loading">
        <TextBlockSkeleton lines={2} />
        <TextBlockSkeleton lines={4} />
      </div>
    ),
  }
);

export default function RealtimeDevPage() {
  return <RealtimeInspector />;
}
