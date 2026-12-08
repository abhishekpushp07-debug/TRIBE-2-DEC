// P005 J (D-test-double policy): test doubles exist only for paid providers. Every double carries a marker
//   TEST-DOUBLE(provider=<name>, paid=yes)
// on the line that mentions it or up to two lines above. Ports (the clock) are not doubles. Prints the doubles report.
//   node scripts/doubles.mjs [dirs…]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const PORTS = { TestClock: "the Clock port (P004 F): time is injected, not a provider" };
const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ["apps/api/src", "apps/api/test", "apps/worker/src", "apps/worker/test", "packages/policy/src", "packages/validators/src", "packages/fixtures/src", "packages/contracts/src", "db"];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return f === "node_modules" || f === "dist" ? [] : statSync(p).isDirectory() ? walk(p) : /\.(m?[jt]s|sql)$/.test(f) ? [p] : []; });
const WORD = /\b[Tt]est[- ][Dd]oubles?\b|\b(class|function|const|let)\s+\w*(Fake|Stub|Mock|Double)\b|\b(class|function|const|let)\s+(fake|stub|mock)\w*\s*=\s*(\{|new |\(|async)/, MARK = /TEST-DOUBLE\(provider=([a-z0-9_.-]+), paid=(yes|no)\)/;
const doubles = [], problems = [];
for (const f of dirs.flatMap(walk)) { const ls = readFileSync(f, "utf8").split("\n");
  ls.forEach((l, i) => { const m = MARK.exec(l); if (m) { doubles.push({ file: f, line: i + 1, provider: m[1], paid: m[2] }); if (m[2] !== "yes") problems.push(`${f}:${i + 1}: a double for an unpaid provider (${m[1]})`); return; }
    if (WORD.test(l) && !Object.keys(PORTS).some((p) => l.includes(p)) && ![1, 2].some((k) => MARK.test(ls[i - k] || ""))) problems.push(`${f}:${i + 1}: an unmarked test double: ${l.trim().slice(0, 90)}`); }); }
console.log(JSON.stringify({ doubles_ok: problems.length === 0, doubles, ports: Object.keys(PORTS), problems }, null, 1));
process.exit(problems.length ? 1 : 0);
