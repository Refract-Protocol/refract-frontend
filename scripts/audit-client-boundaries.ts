#!/usr/bin/env tsx
/**
 * Client/server boundary audit.
 *
 * Ensures that modules which touch browser-only globals (window, document,
 * WebSocket, EventSource, sessionStorage, localStorage) are marked with the
 * `"use client"` directive so they are never evaluated during SSR or static
 * generation in the Next.js App Router.
 *
 * Realtime modules (issue #227) must additionally never touch those globals at
 * import time; they must defer access to effects / client-only entry points.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");

const BROWSER_GLOBALS = [
  "window",
  "document",
  "WebSocket",
  "EventSource",
  "sessionStorage",
  "localStorage",
  "navigator",
];

const REALTIME_PATHS = ["src/lib/realtime", "src/hooks/useRealtimeTopic"];

interface Violation {
  file: string;
  line: number;
  specifier: string;
  importSpecifier: string | null;
  reason: string;
}

function findViolationImport(source: string): { line: number; specifier: string } {
  const lines = source.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^\s*(?:import|export)\s+.*?\s+from\s+["']([^"']+)["']|^\s*import\s+["']([^"']+)["']/);
    if (match) return { line: index + 1, specifier: match[1] ?? match[2] };
  }
  return { line: 1, specifier: "(unable to identify import)" };
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

function hasUseClientDirective(source: string): boolean {
  // The directive must be the first statement (allow leading comments/whitespace).
  const stripped = source.replace(/^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*/, "");
  return /^["']use client["'];?/.test(stripped);
}

/** Returns the 1-based line number of the first occurrence of `pattern` in `source`. */
function findLine(source: string, pattern: RegExp): number {
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i + 1;
  }
  return 1;
}

/**
 * Returns the import specifier (the string after `from`) from the first import
 * line that contains `name`, or null if none is found.
 */
function findImportSpecifier(source: string, name: string): { line: number; specifier: string } | null {
  const lines = source.split("\n");
  const importRe = /from\s+["']([^"']+)["']/;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.includes(name)) {
      const m = importRe.exec(l);
      if (m) return { line: i + 1, specifier: m[1] };
    }
  }
  return null;
}

/**
 * Finds the first line that references `globalName` as a bare identifier
 * (not inside a typeof guard).
 */
function findGlobalReferenceLine(
  source: string,
  globalName: string,
): { line: number; text: string } | null {
  const lines = source.split("\n");
  const ref = new RegExp(`(^|[^\\w.$])${globalName}([^\\w$]|$)`);
  for (let i = 0; i < lines.length; i++) {
    if (ref.test(lines[i])) return { line: i + 1, text: lines[i].trim() };
  }
  return null;
}

function referencesBrowserGlobal(source: string): boolean {
  return BROWSER_GLOBALS.some((name) =>
    new RegExp(`(^|[^\\w.$])${name}([^\\w$]|$)`).test(source),
  );
}

function isRealtimeModule(file: string): boolean {
  const rel = relative(ROOT, file).replace(/\\/g, "/");
  return REALTIME_PATHS.some((p) => rel === p || rel.startsWith(`${p}/`) || rel.startsWith(`${p}.`));
}

function main(): void {
  const violations: Violation[] = [];

  let files: string[] = [];
  try {
    files = walk(SRC);
  } catch {
    console.error(`[audit-client-boundaries] unable to read ${SRC}`);
    process.exit(1);
  }

  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const rel = relative(ROOT, file).replace(/\\/g, "/");

    if (!referencesBrowserGlobal(source)) continue;

    if (!hasUseClientDirective(source)) {
      const offendingImport = findViolationImport(source);
      // Find the first browser-global reference to report its line + context.
      let refLine = 1;
      let refText: string | null = null;
      for (const name of BROWSER_GLOBALS) {
        const found = findGlobalReferenceLine(source, name);
        if (found) {
          refLine = found.line;
          refText = `\`${name}\` referenced at: ${found.text}`;
          break;
        }
      }
      violations.push({
        file: rel,
        ...offendingImport,
        line: refLine,
        importSpecifier: refText,
        reason: "references browser globals but is missing the \"use client\" directive",
      });
    }

    if (isRealtimeModule(file)) {
      // Realtime modules must not touch browser globals at module scope.
      for (const name of BROWSER_GLOBALS) {
        const guarded = new RegExp(
          `typeof\\s+${name}\\s*!==?\\s*["']undefined["']`,
        ).test(source);
const ref = new RegExp(`(^|[^\\w.$])${name}([^\\w$]|$)`);
        if (!guarded && ref.test(source)) {
          const found = findGlobalReferenceLine(source, name);
          violations.push({
            file: rel,
            line: found?.line ?? 1,
            importSpecifier: found ? `\`${name}\` at: ${found.text}` : `\`${name}\``,
            reason:
              "realtime module accesses browser globals without an SSR-safe guard (typeof window !== \"undefined\")",
          });
          break; // one violation per file is enough
        }
      }
    }
  }

  if (violations.length > 0) {
    console.error("[audit-client-boundaries] boundary violations found:");
    for (const v of violations) {
const loc = `${v.file}:${v.line}`;
      const detail = v.importSpecifier ? ` (${v.importSpecifier})` : "";
      console.error(`  - ${loc}: ${v.reason}${detail}`);
    }
    process.exit(1);
  }

  console.log(
    `[audit-client-boundaries] OK — checked ${files.length} files, no boundary violations.`,
  );
}

main();
