// P005 S: a tester briefing has at most 8 numbered criteria under "## Criteria", plus "## Seed facts" and "## Deviations".
import { readFileSync } from "node:fs";
let bad = 0;
for (const f of process.argv.slice(2)) {
  const s = readFileSync(f, "utf8"); const crit = (/^## Criteria\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(s)?.[1] || "").split("\n").filter((l) => /^\d+\. /.test(l)).length;
  const p = []; if (crit === 0) p.push("no criteria"); if (crit > 8) p.push(`${crit} criteria (max 8)`);
  for (const sec of ["## Seed facts", "## Deviations"]) if (!s.includes(`\n${sec}\n`)) p.push(`missing "${sec}"`);
  if (p.length) { bad++; console.error(`${f}: ${p.join("; ")}`); } else console.log(`${f}: ${crit} criteria, OK`);
}
process.exit(bad ? 1 : 0);
