// Usage: node check.mjs <eslint-json-report> [--all]  -> per planted file: expected rule fired (quoted) / missed; absent rule ok / unexpected.
import { readFileSync } from "node:fs";
const WT = "<scratch>/lintlab/wt/";
const report = JSON.parse(readFileSync(process.argv[2], "utf8"));
const exp = JSON.parse(readFileSync("<scratch>/lintlab/synth/expected.json", "utf8"));
const byFile = new Map(report.map((r) => [r.filePath.replace(WT, ""), r.messages]));
const idOf = (m) => m.ruleId ?? (m.message.startsWith("Unused eslint-disable") ? "(unused-disable-directive)" : m.message.startsWith("Unused inline config") ? "(unused-inline-config)" : m.message.includes("noInlineConfig") ? "(no-inline-config)" : m.fatal ? "(fatal)" : "(null)");
let fired = 0, missed = 0, wrong = 0;
for (const [file, { expect, absent }] of Object.entries(exp)) {
  const msgs = byFile.get(file);
  if (!msgs) { console.log(`NOT LINTED ${file}`); missed++; continue; }
  const fatal = msgs.filter((m) => m.fatal);
  if (fatal.length) console.log(`FATAL ${file}: ${fatal[0].message}`);
  for (const want of expect) {
    const alts = want.split("|");
    const hit = msgs.find((m) => alts.includes(idOf(m)));
    if (hit) { fired++; console.log(`FIRED  ${file}:${hit.line} ${idOf(hit)} :: ${hit.message}`); }
    else { missed++; console.log(`MISSED ${file} ${want} :: others=${[...new Set(msgs.map(idOf))].join(",")}`); }
  }
  for (const no of absent) {
    const hit = msgs.find((m) => idOf(m) === no);
    if (hit) { wrong++; console.log(`UNEXPECTED ${file}:${hit.line} ${no} :: ${hit.message}`); }
    else console.log(`ABSENT-OK ${file} ${no} (others: ${[...new Set(msgs.map(idOf))].join(",") || "none"})`);
  }
}
console.log(`SUMMARY expected-fired=${fired} missed=${missed} unexpected=${wrong}`);
