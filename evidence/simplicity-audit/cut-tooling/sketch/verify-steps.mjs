#!/usr/bin/env node
// SKETCH (untested, for measuring the simplify proposal): `make verify` step by step, then every `test:` layer, each on its
// own so one failure hides nothing. Writes <out>/NN-<step>.log (Picked up lines dropped) and <out>/verify-steps.md: one row
// per step (result, exit, seconds, node test counts) and the sorted failing tests. Two runs compare with `diff -u`.
//   node scripts/verify-steps.mjs <checkout> <out> [<step>=<reason> ...]   (env VERIFY_TIMEOUT, default 900 s)
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [dir, out, ...skipArgs] = process.argv.slice(2);
const skips = new Map(skipArgs.map((s) => s.split(/=(.*)/s)));
const timeout = Number(process.env.VERIFY_TIMEOUT ?? 900);
const read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const rule = read(join(dir ?? "", "Makefile")).replace(/\\\n/g, " ").match(/^verify:([^#\n]*)/m);
if (!dir || !out || !rule || !(timeout > 0) || (existsSync(out) && readdirSync(out).length) || [...skips.values()].includes(undefined)) {
  process.stderr.write("usage: node scripts/verify-steps.mjs <checkout with a verify: rule> <empty folder> [<step>=<reason> ...]\n");
  process.exit(2);
}
const layers = Object.keys(JSON.parse(read(join(dir, "package.json")) || "{}").scripts ?? {}).filter((n) => n.startsWith("test:"));
const steps = [...rule[1].trim().split(/\s+/).map((t) => ["make", "-s", t]), ...layers.map((n) => ["npm", "run", "-s", n])];
const sh = (cmd, ...args) => spawnSync(cmd, args, { cwd: resolve(dir), encoding: "utf8", maxBuffer: 2 ** 30 });
mkdirSync(out, { recursive: true });
const failing = new Set();
const rows = steps.map((argv, i) => {
  const step = argv.at(-1);
  if (skips.has(step)) return { step, result: `not run: ${skips.get(step)}` };
  const started = performance.now();
  // stdout and stderr in order; timeout signals its whole process group, so make, npm and the tests all stop
  const r = sh("bash", "-c", 'exec "$@" 2>&1', "-", "timeout", "-k", "10", String(timeout), ...argv);
  const seconds = (performance.now() - started) / 1000;
  const lines = r.stdout.split("\n");
  const kept = lines.filter((l) => !l.startsWith("Picked up ")).join("\n");
  writeFileSync(join(out, `${String(i + 1).padStart(2, "0")}-${step.replaceAll(":", "-")}.log`), kept);
  for (const m of kept.matchAll(/^✖ (.+?) \(\d[\d.]*m?s\)$/gm)) failing.add(`${step}: ${m[1]}`);
  const sum = {};
  for (const m of kept.matchAll(/^ℹ (tests|pass|fail|skipped|todo|cancelled) (\d+)$/gm)) sum[m[1]] = (sum[m[1]] ?? 0) + Number(m[2]);
  const counts = Object.entries(sum).map(([k, n]) => `${k} ${n}`).join(", ");
  const result = r.status === 0 ? "passed" : r.status === 124 && seconds >= timeout ? "timed out" : "failed";
  return { step, result, exit: r.status, seconds: seconds.toFixed(1), counts, dropped: lines.length - kept.split("\n").length };
});
const commit = sh("git", "rev-parse", "HEAD").stdout.trim();
writeFileSync(join(out, "verify-steps.md"), [
  `# \`make verify\`, step by step\n\nCommit ${commit || "none"}, clean: ${sh("git", "status", "--porcelain").stdout === ""}, ` +
    `node ${sh("node", "--version").stdout.trim()}, timeout ${timeout} s.\n`,
  "| Step | Result | Exit | Seconds | Node test counts (summed) | Picked up lines dropped |", "|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.step} | ${r.result} | ${r.exit ?? ""} | ${r.seconds ?? ""} | ${r.counts ?? ""} | ${r.dropped ?? ""} |`),
  "\n## Failing tests\n", ...[...failing].sort().map((t) => `- ${t}`), "",
].join("\n"));
process.exitCode = rows.some((r) => r.result === "failed" || r.result === "timed out") ? 1 : 0;
