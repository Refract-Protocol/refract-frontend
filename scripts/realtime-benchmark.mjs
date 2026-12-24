import { access, readFile, writeFile } from "node:fs/promises";
import { constants } from "node:fs";

const baselinePath = new URL("../reports/realtime-benchmark-baseline.json", import.meta.url);
try {
  await access(baselinePath, constants.R_OK);
} catch {
  console.error("Realtime benchmark requires reports/realtime-benchmark-baseline.json.");
  process.exit(1);
}

const { chromium } = await import("@playwright/test");

const origin = process.env.REALTIME_BENCHMARK_URL ?? "http://127.0.0.1:3000";
const baselinePath = new URL("../reports/realtime-benchmark-baseline.json", import.meta.url);

let baselineRaw;
try {
  baselineRaw = JSON.parse(await readFile(baselinePath, "utf8"));
} catch (err) {
  console.error(`[benchmark] Failed to read baseline file at ${baselinePath.pathname}: ${err.message}`);
  process.exit(1);
}

const REQUIRED_BUDGET_FIELDS = [
  "medianCommitDurationMs",
  "p95CommitDurationMs",
  "longTaskCount",
  "p98InteractionDurationMs",
];

function validateBaseline(parsed) {
  if (parsed === null || typeof parsed !== "object") {
    return "baseline must be a JSON object";
  }
  if (parsed.budgets === null || typeof parsed.budgets !== "object") {
    return 'missing required field "budgets" (must be an object)';
  }
  for (const field of REQUIRED_BUDGET_FIELDS) {
    const value = parsed.budgets[field];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return `budgets.${field} must be a finite number (got ${JSON.stringify(value)})`;
    }
  }
  return null;
}

const validationError = validateBaseline(baselineRaw);
if (validationError) {
  console.error(
    `[benchmark] Malformed baseline file at ${baselinePath.pathname}: ${validationError}`
  );
  process.exit(1);
}

const baseline = baselineRaw;
const routes = ["/", "/cover", "/provide"];
const runs = Number(process.env.REALTIME_BENCHMARK_RUNS ?? 5);
const outIndex = process.argv.indexOf("--out");
const outPath = outIndex !== -1 && process.argv[outIndex + 1]
  ? process.argv[outIndex + 1]
  : process.env.REALTIME_BENCHMARK_OUT ?? "reports/realtime-benchmark.json";
const browser = await chromium.launch({ headless: true });
const samples = { disconnected: [], streaming: [] };
for (let index = 0; index < runs; index += 1) {
  for (const scenario of ["disconnected", "streaming"]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__realtimeVitals = { longTasks: [], interactions: [] };
      try {
        new PerformanceObserver((list) => window.__realtimeVitals.longTasks.push(...list.getEntries().map((entry) => entry.duration)))
          .observe({ type: "longtask", buffered: true });
        new PerformanceObserver((list) => window.__realtimeVitals.interactions.push(...list.getEntries().map((entry) => entry.duration)))
          .observe({ type: "event", buffered: true, durationThreshold: 16 });
      } catch { /* event timing is not supported by every browser build */ }
    });
    await page.routeWebSocket("**/ws", (socket) => {
      if (scenario === "disconnected") { socket.close(); return; }
      let push = 0;
      const timer = setInterval(() => {
        push += 1;
        socket.send(JSON.stringify({ topic: "oracle_update", payload: [
          { coverageType: "StablecoinDepeg", type: "oracle_update", value: 1 + push / 100000, threshold: 0.95, severity: "low", message: "benchmark" },
        ] }));
        if (push >= 100) clearInterval(timer);
      }, 40);
    });
    for (const route of routes) {
      await page.goto(`${origin}${route}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(250);
      await page.locator("body").click({ position: { x: 10, y: 10 } }).catch(() => undefined);
    }
    await page.waitForTimeout(4200);
    const result = await page.evaluate(() => ({
      profile: window.__REFRACT_REALTIME_PROFILE__ ?? {},
      longTasks: window.__realtimeVitals.longTasks,
      interactions: window.__realtimeVitals.interactions,
    }));
    samples[scenario].push(result);
    await context.close();
  }
}
await browser.close();
const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const measure = (scenarioSamples) => {
  const commitDurations = scenarioSamples.flatMap((sample) => Object.values(sample.profile).flatMap((item) => item.durations ?? []));
  const longTasks = scenarioSamples.flatMap((sample) => sample.longTasks);
  const interactions = scenarioSamples.flatMap((sample) => sample.interactions);
  return {
    medianCommitDurationMs: median(commitDurations),
    p95CommitDurationMs: commitDurations.sort((a, b) => a - b)[Math.floor(commitDurations.length * 0.95)] ?? 0,
    medianCommitsPerTopic: Object.fromEntries(["oracle_update", "claim_settlement", "pool_stats"].map((topic) => [topic, median(scenarioSamples.map((sample) => sample.profile[topic]?.commits ?? 0))])),
    longTaskCount: longTasks.length,
    medianLongTaskDurationMs: median(longTasks),
    p98InteractionDurationMs: interactions.sort((a, b) => a - b)[Math.floor(interactions.length * 0.98)] ?? 0,
  };
};
const disconnected = measure(samples.disconnected);
const streaming = measure(samples.streaming);
const report = {
  generatedAt: new Date().toISOString(), runs, routes,
  scenarios: { disconnected, streaming },
  budget: baseline.budgets,
};
await writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
if (streaming.medianCommitDurationMs > report.budget.medianCommitDurationMs || streaming.p95CommitDurationMs > report.budget.p95CommitDurationMs || streaming.longTaskCount > report.budget.longTaskCount || streaming.p98InteractionDurationMs > report.budget.p98InteractionDurationMs) process.exitCode = 1;
