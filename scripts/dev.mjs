#!/usr/bin/env node
/**
 * Dev server wrapper. Checks whether the default port is free and prints a
 * clear message when Next.js will auto-select a different one, so contributors
 * don't keep the stale browser tab open.
 *
 * Usage: node scripts/dev.mjs [--port <n>]  (default: 3000)
 * The npm "dev" script calls this instead of `next dev` directly.
 */
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envLocalPath = resolve(repoRoot, ".env.local");

if (!existsSync(envLocalPath)) {
  console.error(
    `\x1b[31m✖  Missing .env.local at ${envLocalPath}\x1b[0m\n\n` +
    `This project needs a local environment file before the dev server can start.\n` +
    `Create it from the template by running:\n\n` +
    `    cp .env.example .env.local\n\n` +
    `Then run \`npm run dev\` again. See CONTRIBUTING.md for details.\n`
  );
  process.exit(1);
}

const portArg = process.argv.indexOf("--port");
const port = portArg !== -1 ? Number(process.argv[portArg + 1]) : Number(process.env.PORT ?? 3000);

function isPortFree(p) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => { server.close(); resolve(true); });
    server.listen(p, "127.0.0.1");
  });
}

const free = await isPortFree(port);
if (!free) {
  console.warn(
    `\x1b[33m⚠  Port ${port} is already in use.\x1b[0m`,
    `Next.js will pick the next available port.`,
    `Check the "ready on" line below for the actual URL.\n`
  );
}

const args = ["dev", ...process.argv.slice(2)];
const child = spawn("next", args, { stdio: ["inherit", "pipe", "inherit"], shell: true });
let startupOutput = "";
child.stdout?.on("data", (chunk) => {
  process.stdout.write(chunk);
  startupOutput += chunk.toString();
  const ready = startupOutput.match(/(?:Local|Network):\s+(https?:\/\/[^\s]+)/);
  if (ready) {
    console.log(`App: ${ready[1]}`);
    console.log(`Dev routes: ${ready[1]}/dev/realtime, ${ready[1]}/dev/ui`);
    startupOutput = "";
  }
});
child.on("exit", (code) => process.exit(code ?? 0));
