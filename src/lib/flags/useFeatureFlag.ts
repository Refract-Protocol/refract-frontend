// Canonical feature flag hook: import from @/lib/flags/useFeatureFlag.
"use client";

import { useEffect, useState } from "react";
import { sanitizeFlags } from "../realtime/flags";
import { DEFAULT_FLAGS, FLAGS_CACHE_TTL_MS, FLAGS_ENDPOINT, readLocalOverride, resolveFlag, type FlagsDocument } from "./flagsConfig";

let cache: { flags: Record<string, boolean>; fetchedAt: number } | null = null;
let inflight: Promise<Record<string, boolean>> | null = null;

function fetchFlagsDocument(): Promise<Record<string, boolean>> {
  if (inflight) return inflight;

  inflight = fetch(FLAGS_ENDPOINT)
    .then((res) => (res.ok ? (res.json() as Promise<FlagsDocument>) : Promise.reject(new Error("flags fetch failed"))))
    .then((doc) => {
      const flags = { ...DEFAULT_FLAGS, ...sanitizeFlags(doc?.flags) };
      cache = { flags, fetchedAt: Date.now() };
      return flags;
    })
    .catch(() => DEFAULT_FLAGS);

  return inflight;
}

// Parse the flags document once at module load and share the result across
// every hook invocation (a single fetch per page load).
const flagsPromise: Promise<Record<string, boolean>> = (() => {
  const override = readLocalOverride();
  if (override) return Promise.resolve({ ...DEFAULT_FLAGS, ...override });
  return fetchFlagsDocument();
})();

async function loadFlags(): Promise<Record<string, boolean>> {
  const override = readLocalOverride();
  if (override) return { ...DEFAULT_FLAGS, ...override };

  if (cache && Date.now() - cache.fetchedAt < FLAGS_CACHE_TTL_MS) return cache.flags;

  return flagsPromise;
}

/**
 * Resolves a feature flag from a session-cached remote JSON document, with a
 * safe (off) default if the source is unreachable, and a local override for
 * development via NEXT_PUBLIC_FLAGS_OVERRIDE.
 *
 * Always returns a `boolean`: flags not declared in `public/flags.json`
 * resolve to `DEFAULT_FLAG_VALUE` (`false`), and the value is stable across
 * renders (no `undefined` flicker on first paint).
 */
export function useFeatureFlag(key: string): boolean {
  const [enabled, setEnabled] = useState(() => resolveFlag(key, cache?.flags ?? DEFAULT_FLAGS));

  useEffect(() => {
    let cancelled = false;
    loadFlags().then((flags) => {
      if (!cancelled) setEnabled(resolveFlag(key, flags));
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return enabled;
}
