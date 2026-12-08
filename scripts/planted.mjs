// P005 X (Q-1401): plant one of each fault the harness must catch, run the real tool on it, count what slipped through.
//   node scripts/planted.mjs     → one JSON line: { planted, not_caught, rows: [{ fault, caught, by }] }
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
const S = import.meta.dirname, ROOT = join(S, "..");
const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
const tool = (script, args, cwd = ROOT, extra = {}) => spawnSync(process.execPath, [join(S, script), ...args], { cwd, encoding: "utf8", env: { ...env, ...extra } });
const tmp = () => mkdtempSync(join(tmpdir(), "planted-"));
function repo() {
  const d = tmp(); const g = (...a) => execFileSync("git", a, { cwd: d, encoding: "utf8" });
  g("init", "-q"); g("config", "user.email", "t@t"); g("config", "user.name", "t"); mkdirSync(join(d, "src")); mkdirSync(join(d, "test"));
  writeFileSync(join(d, "src", "old.ts"), "export const a = 1;\n"); g("add", "."); g("commit", "-qm", "base");
  writeFileSync(join(d, "gate.config.json"), JSON.stringify({ phase: "PX", base: g("rev-parse", "HEAD").trim(), production: ["src/"], ledger: "redlogs" })); g("add", "."); g("commit", "-qm", "cfg");
  return d;
}
const rows = [];
const plant = (fault, by, fn) => { let caught = false; try { caught = fn(); } catch { caught = false; } rows.push({ fault, caught, by }); };

plant("overlap missing", "assertOverlap (packages/fixtures)", () => {
  const { assertOverlap } = createRequire(import.meta.url)(join(ROOT, "packages/fixtures/dist/concurrency.js"));
  try { assertOverlap([{ start: 0, end: 10 }, { start: 10, end: 20 }]); return false; } catch (e) { return /no overlap/.test(String(e)); }
});
plant("import-error red log", "scripts/redlog.mjs", () => {
  const d = repo(); writeFileSync(join(d, "test", "a.test.mjs"), 'import { x } from "../src/missing.mjs";\nimport { test } from "node:test";\ntest("t", () => x());\n');
  const r = tool("redlog.mjs", ["record", "PX-A", "--covers", "src/missing.ts", "--", "node", "--test", "test/a.test.mjs"], d, { GATE_ROOT: d });
  return r.status !== 0 && /rejected/.test(r.stderr);
});
plant("skipped test", "scripts/suite-check.mjs", () => {
  const d = tmp(); mkdirSync(join(d, "t")); writeFileSync(join(d, "t", "x.test.mjs"), 'import { test } from "node:test";\ntest.skip("later", () => {});\n');
  writeFileSync(join(d, "out.log"), "✔ a (1ms)\nℹ tests 2\nℹ pass 1\nℹ fail 0\nℹ skipped 1\n");
  const r = tool("suite-check.mjs", [join(d, "out.log"), join(d, "t")]); return r.status !== 0 && /skip/.test(r.stdout);
});
plant("unlabelled number", "scripts/numbers-lint.mjs", () => {
  const d = tmp(); writeFileSync(join(d, "report.md"), "# Report\nHealth p95 is 49 ms on the pod.\n");
  const r = tool("numbers-lint.mjs", [join(d, "report.md")]); return r.status !== 0 && /report\.md:2/.test(r.stdout + r.stderr);
});
plant("planted secret", "scripts/secret-scan.sh --selftest", () => {
  const r = spawnSync("bash", [join(S, "secret-scan.sh"), "--selftest"], { cwd: ROOT, encoding: "utf8" }); return r.status === 0 && /found 3/.test(r.stdout + r.stderr);
});
plant("planted email", "scripts/scan-logs.mjs", () => {
  const d = tmp(); writeFileSync(join(d, "run.log"), '{"msg":"signup","to":"asha.planted@gmail.com"}\n');
  const r = tool("scan-logs.mjs", [d]); return r.status !== 0 && /email/.test(r.stdout);
});
plant("code before red", "scripts/gate.mjs", () => {
  const d = repo(); writeFileSync(join(d, "src", "early.ts"), "export const early = true;\n");
  writeFileSync(join(d, "test", "e.test.mjs"), 'import { test } from "node:test"; import assert from "node:assert/strict";\ntest("e", () => assert.equal(1, 2));\n');
  tool("redlog.mjs", ["record", "PX-E", "--covers", "src/early.ts", "--", "node", "--test", "test/e.test.mjs"], d, { GATE_ROOT: d });
  const r = tool("gate.mjs", ["check"], d, { GATE_ROOT: d }); return r.status !== 0 && /src\/early\.ts: changed before its red log/.test(r.stdout);
});
plant("secret in the repo fails make scans", "Makefile scans → scripts/secret-scan.sh", () => {
  // The wiring, not just the scanner: an untracked file in the repo with a fake AWS-style key must make `make scans` exit non-zero.
  const f = join(ROOT, ".planted-secret-p005.txt"); writeFileSync(f, `KEY=AKIA${"QWERTYUIOPASDFGH"}\n`);
  try { const r = spawnSync("make", ["-s", "scans"], { cwd: ROOT, encoding: "utf8", env }); return r.status !== 0 && /total hits: [1-9]/.test(r.stdout + r.stderr); }
  finally { rmSync(f, { force: true }); }
});
const not_caught = rows.filter((r) => !r.caught).length;
console.log(JSON.stringify({ evidence: "Q-1401", planted: rows.length, not_caught, rows }));
process.exit(not_caught ? 1 : 0);
