// P005 O (REQ-1416): the 3-strikes rule. `node scripts/strikes.mjs fail <pocket> "<point>"` counts failures of one point;
// the third writes one visit item to VISIT-LIST.md and the work moves on to independent pockets.
import { existsSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
const SF = process.env.STRIKES_FILE || "/app/memory/product/try/strikes.json", VF = process.env.VISIT_FILE || "/app/memory/product/try/VISIT-LIST.md";
const [cmd, pocket, point] = process.argv.slice(2);
if (cmd === "status" && pocket) { const s = existsSync(SF) ? JSON.parse(readFileSync(SF, "utf8")) : {}; const blocked = (s.blocked ?? []).includes(pocket);
  console.log(JSON.stringify({ pocket, blocked })); process.exit(blocked ? 1 : 0); }
if (cmd !== "fail" || !pocket || !point) { console.error('usage: strikes.mjs fail <pocket> "<point>" | status <pocket>'); process.exit(2); }
const s = existsSync(SF) ? JSON.parse(readFileSync(SF, "utf8")) : {}; const k = `${pocket}: ${point}`; s[k] = (s[k] ?? 0) + 1; writeFileSync(SF, JSON.stringify(s, null, 1));
if (s[k] === 3) { const n = Math.max(0, ...[...readFileSync(VF, "utf8").matchAll(/\| V-(\d+) \|/g)].map((m) => Number(m[1]))) + 1;
  appendFileSync(VF, `| V-${n} | ${pocket}: "${point}" failed 3 strikes; the pocket is blocked and work moved on to independent pockets. Needs a decision. |\n`);
  s.blocked = [...new Set([...(s.blocked ?? []), pocket])]; writeFileSync(SF, JSON.stringify(s, null, 1)); }
console.log(JSON.stringify({ point: k, strikes: s[k], blocked: (s.blocked ?? []).includes(pocket) }));
