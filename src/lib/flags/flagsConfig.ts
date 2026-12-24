import flagsJson from '../../../public/flags.json';

/**
 * Value returned for any flag that is not declared in `public/flags.json`.
 *
 * Unknown flags resolve to `false` so callers always receive a boolean and
 * `if (useFeatureFlag('x'))` behaves predictably instead of silently taking
 * the false branch on `undefined`.
 */
export const DEFAULT_FLAG_VALUE = false;

/**
 * Known feature flag names and their declared defaults.
 *
 * This is the single source of truth for which keys are valid in
 * `public/flags.json`. Any key in the runtime document that is not listed
 * here is reported as unknown, and any key listed here that is missing from
 * the document falls back to its declared default.
 */
export const KNOWN_FLAGS = {
  exampleFlag: false,
} as const;

export type KnownFlagName = keyof typeof KNOWN_FLAGS;

type FlagsConfig = typeof flagsJson;

const isDevelopment = (): boolean => {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
};

/**
 * Validate the parsed `public/flags.json` document against the known flag
 * set.
 *
 * - Unknown keys are reported with a `console.warn` in development instead
 *   of being silently dropped.
 * - Known flags missing from the document are filled in from their declared
 *   defaults.
 *
 * Returns a new config object; the imported JSON is never mutated.
 */
export function validateFlagsConfig(
  rawConfig: Record<string, unknown> = flagsJson as unknown as Record<string, unknown>,
): FlagsConfig {
  const rawFlags = (rawConfig?.flags ?? {}) as Record<string, unknown>;
  const knownNames = Object.keys(KNOWN_FLAGS) as KnownFlagName[];

  const unknownKeys = Object.keys(rawFlags).filter(
    (key) => !(key in KNOWN_FLAGS),
  );

  if (unknownKeys.length > 0 && isDevelopment()) {
    console.warn(
      `[flags] Unknown feature flag key(s) in public/flags.json: ${unknownKeys.join(
        ', ',
      )}. Known flags are: ${knownNames.join(', ')}.`,
    );
  }

  const normalizedFlags: Record<string, unknown> = { ...rawFlags };

  for (const name of knownNames) {
    const value = normalizedFlags[name];
    if (typeof value !== 'boolean') {
      normalizedFlags[name] = KNOWN_FLAGS[name];
    }
  }

  return {
    ...rawConfig,
    flags: normalizedFlags,
  } as FlagsConfig;
}

const validatedFlagsConfig = validateFlagsConfig();

/**
 * Resolve a feature flag to a boolean.
 *
 * Declared flags in `public/flags.json` are read from the `flags` map; any
 * key that is not declared (or whose value is not a boolean) resolves to
 * {@link DEFAULT_FLAG_VALUE} (`false`). This function never returns
 * `undefined`, so the result is safe to use directly in conditionals.
 */
export function resolveFlag(name: string): boolean {
  const flags = (validatedFlagsConfig as FlagsConfig).flags as Record<
    string,
    unknown
  >;
  const value = flags?.[name];
  return typeof value === 'boolean' ? value : DEFAULT_FLAG_VALUE;
}

export default validatedFlagsConfig;