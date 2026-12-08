// P005 Q (REQ-1417): the migration rehearsal (db/rehearse.mjs JSON) as a markdown report: up, down, up, with row counts.
//   node db/rehearse.mjs > r.json; node scripts/rehearsal-report.mjs r.json
import { readFileSync } from "node:fs";
const r = JSON.parse(readFileSync(process.argv[2], "utf8"));
const counts = (c) => { const e = Object.entries(c || {}).sort(); return e.length ? e.map(([t, n]) => `${t}=${n}`).join(", ") : "(none)"; };
console.log([`# Migration rehearsal: ${r.ok ? "OK" : "FAILED"}`, "", "| step | schema diff lines | row counts |", "|---|---|---|",
  ...r.steps.map((s) => s.error ? `| error | - | ${s.error} |` : `| ${s.step} | ${s.schema_diff_lines ?? 0} | ${counts(s.row_counts)} |`)].join("\n"));
process.exit(r.ok ? 0 : 1);
