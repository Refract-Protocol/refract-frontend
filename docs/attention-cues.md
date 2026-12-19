# Attention cues (audio + haptics)

Attention cues are managed by `AttentionCueService` in
`src/lib/attentionCue.ts`; `useAttentionCue` in
`src/hooks/useAttentionCue.ts` connects notifications to that service. The
service exports `COALESCE_WINDOW_MS` (1,000 ms), `QUIET_HOURS` (22:00–07:00),
the `CueEnv` interface, and the `AttentionCueService` class. Its public methods
are `unlock()`, `cue(severity, opts?)`, and `dispose()`.

Policy:

- The service cues only `critical` severity notifications. `useAttentionCue`
  checks notifications after the first emission and requests a cue for each
  newly seen, unread notification; existing/backfilled notifications are
  seeded as seen and do not cue. The service also drops notifications marked
  `replayed`.
- Cues are disabled unless `usePreferencesStore.getState().attentionCues` is
  true. The hook listens for the first `pointerdown` or `keydown` to unlock
  audio. Requests before audio is unlocked are dropped, not queued. The hook
  also returns an `unlock` callback for consumers to call from a user gesture.
- A request is suppressed during local quiet hours (22:00–07:00), when
  `prefers-reduced-motion: reduce` matches, or when `navigator.connection`
  reports `saveData`. Requests within `COALESCE_WINDOW_MS` of a prior cue are
  dropped.
- Audio is synthesized with Web Audio (880 Hz oscillator, 0.15 seconds) and a
  vibration pattern of `[120, 60, 120]` is requested when supported. Vibration
  errors are swallowed. Reduced-motion suppresses both audio and vibration.
- A cue never replaces the accessible (ARIA live) announcement.
- On hook cleanup, event listeners are removed and `dispose()` closes the
  service's `AudioContext`, clears it, resets unlock state, and resets the
  coalescing timestamp.
