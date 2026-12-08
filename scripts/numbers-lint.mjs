// P005 K (REQ-1411): every number with a unit in a report carries a label: [measured], [inferred] or [guessed].
//   node scripts/numbers-lint.mjs <report.md …>
import { readFileSync } from "node:fs";
const UNIT = /\b\d[\d,.]*\s?(ms|s|sec|seconds|min|jobs\/s|req\/s|\/s|%|KB|MB|GB|x|×)(?![a-z])/i;
const LABEL = /\[(measured|inferred|guessed)\]/i; const problems = [];
for (const f of process.argv.slice(2)) readFileSync(f, "utf8").split("\n").forEach((l, i) => { if (UNIT.test(l) && !LABEL.test(l) && !/^\s*(```|\|\s*-)/.test(l)) problems.push(`${f}:${i + 1}: unlabelled number: ${l.trim().slice(0, 80)}`); });
console.log(JSON.stringify({ numbers_ok: problems.length === 0, problems })); process.exit(problems.length ? 1 : 0);
