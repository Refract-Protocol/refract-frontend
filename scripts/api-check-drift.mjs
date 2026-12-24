// Fails if regenerating src/lib/api/generated/schema.d.ts from the OpenAPI
// spec would change the committed file. Run via `npm run api:check-drift`.
//
// The generated output is cached in .api-drift-cache keyed by the spec's
// mtime, so repeated invocations (e.g. from a pre-commit hook or CI matrix)
// skip the expensive openapi-typescript subprocess when the spec has not
// changed.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDocument } from "yaml";

const SPEC = "openapi/refract-api.yaml";
const COMMITTED = "src/lib/api/generated/schema.d.ts";
const CACHE_DIR = ".api-drift-cache";
const parsedSpecCache = new Map();
const generatedCache = new Map();

export function readCachedOpenApiSpec(path = SPEC) {
  if (!existsSync(path)) {
    throw new Error(`OpenAPI spec not found: ${path}`);
  }
  const mtimeMs = statSync(path).mtimeMs;
  const key = mtimeMs.toString(36);
  const cached = parsedSpecCache.get(key);
  if (cached) return cached;

  const source = readFileSync(path, "utf8");
  const document = parseDocument(source);
  if (document.errors.length > 0) {
    throw new Error(`Malformed OpenAPI document: ${document.errors[0].message}`);
  }
  const spec = document.toJS();
  if (
    !spec ||
    typeof spec !== "object" ||
    typeof spec.openapi !== "string" ||
    !/^3\./.test(spec.openapi) ||
    !spec.components ||
    typeof spec.components !== "object" ||
    !spec.components.schemas ||
    typeof spec.components.schemas !== "object"
  ) {
    throw new Error("Malformed OpenAPI document: expected OpenAPI 3 with components.schemas");
  }
  parsedSpecCache.set(key, spec);
  return spec;
}

let specStat;
try {
  specStat = statSync(SPEC);
  readFileSync(SPEC, "utf8");
} catch (error) {
  console.error(
    `Missing or unreadable OpenAPI spec: ${SPEC}\n${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
}
const specMtime = specStat.mtimeMs;
const CACHE_KEY = specMtime.toString(36);
const CACHE_FILE = join(CACHE_DIR, `${CACHE_KEY}.d.ts`);

let generated = generatedCache.get(CACHE_KEY);
if (!generated) {
  readCachedOpenApiSpec(SPEC);
  if (existsSync(CACHE_FILE)) {
    generated = readFileSync(CACHE_FILE, "utf8");
  } else {
    const fresh = join(mkdtempSync(join(tmpdir(), "api-drift-")), "schema.d.ts");
    try {
      execFileSync("npx", ["openapi-typescript", SPEC, "-o", fresh], {
        stdio: ["ignore", "ignore", "pipe"],
      });
    } catch (error) {
      const stderr =
        error && typeof error === "object" && "stderr" in error && error.stderr
          ? String(error.stderr)
          : error instanceof Error
            ? error.message
            : String(error);
      console.error(`Failed to parse OpenAPI spec: ${SPEC}\n${stderr}`);
      process.exit(1);
    }
    generated = readFileSync(fresh, "utf8");
    try {
      if (!existsSync(CACHE_DIR)) {
        mkdirSync(CACHE_DIR, { recursive: true });
      }
      writeFileSync(CACHE_FILE, generated);
    } catch {
      // Cache write failure is non-fatal; just skip it.
    }
  }
  generatedCache.set(CACHE_KEY, generated);
}

if (generated !== readFileSync(COMMITTED, "utf8")) {
  console.error(
    `API types drifted: ${COMMITTED} does not match ${SPEC}.\nRun \`npm run api:generate\` and commit the result.`
  );
  process.exit(1);
}
console.log("API types are in sync with the OpenAPI spec.");
