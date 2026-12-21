#!/usr/bin/env node
/**
 * Dev server wrapper. Checks whether the required ports are free before
 * spawning processes, and prints a clear, actionable message when a port is
 * already in use — naming the process that owns it and suggesting how to
 * override the port.
 *
 * Usage: node scripts/dev.mjs [--port <n>]  (default: 3000)
 * The npm "dev" script calls this instead of `next dev` directly.
 *
 * Dependency-free: Node built-ins only, matching the rest of scripts/.
 */
import { createServer } from "node:net";
import { spawn, execFileSync } from "node:child_process";

// ── Port resolution ──────────────────────────────────────────────────────────

const portArg = process.argv.indexOf("--port");
const NEXT_PORT = portArg !== -1 ? Number(process.argv[portArg + 1]) : Number(process.env.PORT ?? 3000);
const REALTIME_PORT = Number(process.env.MOCK_REALTIME_PORT ?? 0);
// Port 0 means the mock server picks an ephemeral port — nothing to pre-check.

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Resolves true when the port is free, false when it is already bound. */
function isPortFree(p) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => { server.close(); resolve(true); });
    server.listen(p, "127.0.0.1");
  });
}

/**
 * Returns "pid <n> (<name>)" for the process listening on `port`, or null
 * when it cannot be determined. Uses `lsof` (macOS/Linux) with no extra deps.
 */
function ownerOf(port) {
  try {
    // -iTCP:<port> -sTCP:LISTEN -n (no hostname resolution) -P (no port names)
    const out = execFileSync("lsof", ["-iTCP:" + port, "-sTCP:LISTEN", "-n", "-P", "-Fp"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    // lsof -F output: lines starting with 'p' are PIDs, 'c' are command names.
    const pid = (out.match(/^p(\d+)/m) ?? [])[1];
    const cmd = (out.match(/^c(.+)/m) ?? [])[1];
    if (pid && cmd) return `pid ${pid} (${cmd.trim()})`;
    if (pid) return `pid ${pid}`;
  } catch {
    // lsof unavailable or port lookup failed — degrade gracefully.
  }
  return null;
}

/** Exits non-zero with a human-readable message naming the conflict. */
function failPortConflict(port, label, envVar) {
  const owner = ownerOf(port);
  const ownerNote = owner ? `  Process: ${owner}` : "";
  const override = envVar ? `\n  To use a different port: ${envVar}=<n> npm run dev` : "";
  console.error(
    `\x1b[31m✖  Port ${port} (${label}) is already in use.\x1b[0m` +
    (ownerNote ? `\n${ownerNote}` : "") +
    `\n  Free the port or kill the process above, then retry.` +
    override
  );
  process.exit(1);
}

// ── Port checks ──────────────────────────────────────────────────────────────

if (!(await isPortFree(NEXT_PORT))) {
  failPortConflict(NEXT_PORT, "Next.js dev server", "PORT");
}

if (REALTIME_PORT !== 0 && !(await isPortFree(REALTIME_PORT))) {
  failPortConflict(REALTIME_PORT, "mock realtime server", "MOCK_REALTIME_PORT");
}

// ── Spawn Next.js ────────────────────────────────────────────────────────────

const args = ["dev", ...process.argv.slice(2)];
const child = spawn("next", args, { stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code ?? 0));
