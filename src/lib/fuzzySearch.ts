export interface FuzzyMatch<T> {
  item: T;
  score: number;
  matches: number[];
}

export interface FuzzySearchIndexEntry<T> {
  item: T;
  text: string;
}

export interface FuzzySearchIndex<T> {
  entries: FuzzySearchIndexEntry<T>[];
}

/**
 * Escape regex metacharacters so a raw user query can be safely embedded in a
 * RegExp pattern. Without this, queries like `(` or `[` throw a SyntaxError.
 */
export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPattern(query: string): RegExp {
  const escaped = escapeRegExp(query);
  // Match each character of the query in order, allowing gaps between them.
  const chars = escaped.split("").join(".*?");
  return new RegExp(chars, "i");
}

/**
 * Debounce delay (ms) applied before running fuzzy matching on user input.
 * Kept short enough to feel responsive while avoiding a search on every
 * keystroke. Configure the delay here in one place.
 */
export const FUZZY_SEARCH_DEBOUNCE_MS = 200;

/**
 * Precompute the searchable text for each item once so repeated searches
 * (e.g. on every keystroke) don't re-normalise the whole list.
 */
export function buildFuzzySearchIndex<T>(
  items: T[],
  getText: (item: T) => string,
): FuzzySearchIndex<T> {
  return {
    entries: items.map((item) => ({
      item,
      text: getText(item).trim().toLowerCase(),
    })),
  };
}

/** Filters and ranks a prebuilt index by the best fuzzy score. */
export function fuzzySearchIndexed<T>(
  index: FuzzySearchIndex<T>,
  query: string,
): FuzzyMatch<T>[] {
  const trimmed = query.trim();

  if (trimmed.length === 0) {
    return index.entries.map(({ item }) => ({ item, score: 0, matches: [] }));
  }

  const pattern = buildPattern(trimmed);
  const results: FuzzyMatch<T>[] = [];

  for (const { item, text } of index.entries) {
    const match = pattern.exec(text);
    if (!match) continue;

    const matches: number[] = [];
    for (let i = 0; i < match[0].length; i++) {
      matches.push(match.index + i);
    }

    // Shorter matches and earlier positions rank higher.
    const score = match[0].length + match.index;
    results.push({ item, score, matches });
  }

  results.sort((a, b) => a.score - b.score);
  return results;
}

/** Filters and ranks items by the best fuzzy score across their searchable fields. */
export function fuzzySearch<T>(
  items: T[],
  query: string,
  getText: (item: T) => string,
): FuzzyMatch<T>[] {
  return fuzzySearchIndexed(buildFuzzySearchIndex(items, getText), query);
}
