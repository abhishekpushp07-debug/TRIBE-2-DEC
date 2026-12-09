// Usage: node badok.mjs <eslint-json> -> each *.bad.* file must have findings, each *.ok.* file none; prints the rule ids per file.
import { readFileSync } from "node:fs";
const r = JSON.parse(readFileSync(process.argv[2], "utf8"));
const id = (m) => m.ruleId ?? (m.message.includes("noInlineConfig") ? "(no-inline-config)" : m.fatal ? "(fatal)" : "(null)");
let bad = 0, ok = 0, fail = 0;
for (const f of r.sort((a, b) => a.filePath.localeCompare(b.filePath))) {
  const p = f.filePath.replace(/.*zz-synth\/agent\/ts\//, "");
  const ids = [...new Set(f.messages.map((m) => `${id(m)}@${m.line}`))];
  const isBad = /\.bad\./.test(p), isOk = /\.ok\./.test(p);
  const verdict = isBad ? (ids.length ? "BAD-CAUGHT" : "BAD-MISSED") : isOk ? (ids.length ? "OK-FLAGGED" : "OK-CLEAN") : "OTHER";
  if (verdict === "BAD-MISSED" || verdict === "OK-FLAGGED") fail++;
  if (isBad) bad++; if (isOk) ok++;
  console.log(`${verdict} ${p} :: ${ids.join(", ")}`);
}
console.log(`SUMMARY bad=${bad} ok=${ok} failures=${fail}`);
