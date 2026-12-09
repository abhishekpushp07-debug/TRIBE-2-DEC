// Summarises ESLint JSON reports for own.sh; paths print relative to the current folder.
//   node sum.mjs <report.json> [rule ...]: problems per file and in total, then each hit of the named rules with its source line.
//   node sum.mjs --unfired <eslint.config.mjs> <report.json> ...: the config's hand-configured rules (its sonarjs block) that
//   fired on no line of the reports.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const rel = (p) => p.replaceAll(process.cwd() + "/", "");
const [first, ...rest] = process.argv.slice(2);
if (first === "--unfired") {
  const [config, ...reports] = rest;
  const main = (await import(pathToFileURL(resolve(config)).href)).default.find((c) => c.plugins?.sonarjs);
  const fired = new Set(reports.flatMap((r) => read(r).flatMap((f) => f.messages.map((m) => m.ruleId))));
  const rules = Object.keys(main.rules);
  const unfired = rules.filter((r) => !fired.has(r));
  console.log(`hand-configured rules: ${rules.length}; fired on no line of ${reports.join(" or ")}: ${unfired.length}`);
  console.log(unfired.join(" "));
} else {
  let total = 0;
  for (const f of read(first)) {
    total += f.messages.length;
    const fatal = f.messages.filter((m) => !m.ruleId).map((m) => ` [${rel(m.message)}]`);
    console.log(f.messages.length, rel(f.filePath) + fatal.join(""));
    const lines = readFileSync(f.filePath, "utf8").split("\n");
    for (const m of f.messages.filter((m) => rest.includes(m.ruleId)))
      console.log(`  ${rel(f.filePath)}:${m.line}:${m.column} ${m.ruleId}: ${m.message} | ${lines[m.line - 1].trim()}`);
  }
  console.log("total", total);
}
