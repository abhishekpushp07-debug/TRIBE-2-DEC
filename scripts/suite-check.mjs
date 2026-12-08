// P005 N/V (REQ-1412): a green suite has no skipped, todo or focused tests.
//   node scripts/suite-check.mjs <node-test output file> [<test dirs…>]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const [log, ...dirs] = process.argv.slice(2); const problems = [];
const out = readFileSync(log, "utf8");
// Several layers may be in one log: every summary line counts.
for (const k of ["skipped", "todo", "cancelled", "fail"]) { const n = [...out.matchAll(new RegExp(`^ℹ ${k} (\\d+)$`, "gm"))].reduce((a, m) => a + Number(m[1]), 0); if (n > 0) problems.push(`${k} ${n}`); }
// Every failing test by name (the "failing tests:" sections node prints at the end of each run).
for (const sec of out.split(/^✖ failing tests:$/m).slice(1)) for (const m of sec.matchAll(/^✖ (.+?) \(\d[\d.]*m?s\)$/gm)) problems.push(`failed: ${m[1]}`);
// Warnings are failures (P005 N): runtime warnings and deprecations in the test output.
const warnings = out.split("\n").filter((l) => /^\(node:\d+\) \[?\w*Warning|^\s*(Warning|DeprecationWarning|ExperimentalWarning):/.test(l)).length;
if (warnings) problems.push(`${warnings} warning${warnings > 1 ? "s" : ""}`);
if (!/^ℹ tests [1-9]/m.test(out)) problems.push("no tests ran");
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return f === "node_modules" || f === "dist" ? [] : statSync(p).isDirectory() ? walk(p) : /\.test\.(m?[jt]s)$/.test(f) ? [p] : []; });
for (const f of dirs.flatMap(walk)) { const s = readFileSync(f, "utf8");
  if (/\b(test|it|describe)\.only\(|\{\s*only:\s*true/.test(s)) problems.push(`${f}: a focused (.only) test`);
  if (/\b(test|it|describe)\.(skip|todo)\(|\{\s*(skip|todo):\s*(true|["'])/.test(s)) problems.push(`${f}: a skip/todo test`); }
console.log(JSON.stringify({ suite_ok: problems.length === 0, problems })); process.exit(problems.length ? 1 : 0);
