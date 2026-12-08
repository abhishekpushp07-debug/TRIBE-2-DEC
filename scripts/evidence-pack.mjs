// P005 L (REQ-1408): the evidence pack of one feature: evidence/<id>/{scope.md, contract.diff, red.log, green.log, restore.md, device.md}.
//   node scripts/evidence-pack.mjs <id> --base <git ref> --red <log> --green <log> --device "<text or file>" [--scope <file>] [--restore <file>]
// Nothing is written unless the red log is a real red (assertion failures) and the green log is green (no fail, skip or todo).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const [id, ...rest] = process.argv.slice(2); const a = {};
for (let i = 0; i < rest.length; i += 2) a[rest[i].replace(/^--/, "")] = rest[i + 1];
const die = (m) => { console.error(`evidence-pack: ${m}`); process.exit(1); };
if (!/^[A-Z]\d{3}$|^[A-Z]\d{2}$|^P\d{3}$/.test(id || "")) die("usage: <id> --base <ref> --red <log> --green <log> --device <text>");
for (const k of ["base", "red", "green", "device"]) if (!a[k]) die(`--${k} is required`);
const red = readFileSync(a.red, "utf8"), green = readFileSync(a.green, "utf8");
if (!/AssertionError|ERR_ASSERTION/.test(red) || !/^ℹ fail [1-9]/m.test(red)) die("the red log shows no failing assertion");
// Several runs may be in one log: every summary line must be clean.
if (!/^ℹ pass [1-9]/m.test(green) || /^ℹ (fail|skipped|todo|cancelled) [1-9]/m.test(green)) die("the green log is not green (a fail, skip or todo in some run, or nothing ran)");
const git = (...x) => execFileSync("git", x, { encoding: "utf8" }).trim();
// Changed since base: committed and uncommitted edits plus new untracked files.
const base = git("rev-parse", a.base);
const changed = [...new Set([...git("diff", "--name-only", base).split("\n"), ...git("ls-files", "--others", "--exclude-standard").split("\n")].filter(Boolean))].sort();
const text = (v) => (existsSync(v) ? readFileSync(v, "utf8") : `${v}\n`);
const files = {
  "scope.md": a.scope ? text(a.scope) : `# ${id} scope\n\nBase: ${base}\n\n## Files changed since base\n${changed.map((f) => `- ${f}`).join("\n") || "- (none)"}\n`,
  "contract.diff": execFileSync("node", [new URL("./contract-diff.mjs", import.meta.url).pathname, `ref:${base}`, "packages/contracts/openapi.json"], { encoding: "utf8" }),
  "red.log": red, "green.log": green,
  "restore.md": a.restore ? text(a.restore) : `# ${id} restore\n\nMigrations changed since base:\n${changed.filter((f) => f.startsWith("db/migrations/")).map((f) => `- ${f}`).join("\n") || "- (none: nothing to roll back in the database)"}\n\nRollback: \`node db/migrate.mjs down <n>\` runs the paired .down.sql files; rehearsed by \`make migrations\`.\n`,
  "device.md": `# ${id} device\n\n${text(a.device)}`,
};
const dir = join(process.env.EVIDENCE_DIR || "memory/product/try/evidence", id); mkdirSync(dir, { recursive: true });
for (const [f, s] of Object.entries(files)) writeFileSync(join(dir, f), s);
console.log(JSON.stringify({ evidence: dir, files: Object.keys(files) }));
