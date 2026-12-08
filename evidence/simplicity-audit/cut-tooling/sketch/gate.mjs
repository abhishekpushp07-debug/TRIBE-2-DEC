// SKETCH (untested, for measuring the simplify proposal): the tests-first gate (D-163) in one file, replacing
// scripts/gate.mjs and scripts/redlog.mjs, same rules and same ledger format.
//   node scripts/gate.mjs record <pocket> --covers <file...> -- <test command...>   a red log: must fail on an assertion
//   node scripts/gate.mjs check                                                    every changed production file has one
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.env.GATE_ROOT || process.cwd();
const cfg = JSON.parse(readFileSync(join(root, process.env.GATE_CONFIG || "gate.config.json"), "utf8"));
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const ledger = join(root, cfg.ledger), exempt = cfg.exempt ?? [];
const blob = (rev, p) => { try { return git(...(rev ? ["rev-parse", "--verify", "--quiet", `${rev}:${p}`] : ["hash-object", "--", p])).trim(); } catch { return null; } };
export function judge(out, code) {
  if (code === 0) return "the command passed, so this is not a red log";
  if (/^ℹ tests 0$/m.test(out) || /^\s*(Error \[ERR_MODULE_NOT_FOUND\]|Error: Cannot find module|SyntaxError|ReferenceError)\b/m.test(out)) return "a setup or import error, not the intended assertion";
  return /AssertionError|ERR_ASSERTION/.test(out) ? null : "no assertion failed (setup error?)";
}
const [cmd, pocket, ...rest] = process.argv.slice(2);
const sep = rest.indexOf("--"), covers = rest.slice(1, sep), command = rest.slice(sep + 1);
if (cmd === "record" && pocket && rest[0] === "--covers" && covers.length && command.length && !existsSync(join(ledger, `${pocket}.json`))) {
  const env = { ...process.env, NODE_TEST_CONTEXT: undefined };  // a nested node --test must report on its own
  const r = spawnSync(command[0], command.slice(1), { cwd: root, encoding: "utf8", env });
  const why = judge(`${r.stdout}${r.stderr}`, r.status);
  if (why) { console.error(`rejected: ${why}`); process.exit(1); }
  const entry = { pocket, recorded_at: new Date().toISOString(), head: git("rev-parse", "HEAD").trim(), base: cfg.base,
    uncommitted: git("status", "--porcelain").split("\n").filter(Boolean), command: command.join(" "), exit_code: r.status,
    covers: covers.map((p) => ({ path: p, at_base: blob(cfg.base, p), at_record: existsSync(join(root, p)) ? blob(null, p) : null })), log: `${pocket}.log` };
  mkdirSync(ledger, { recursive: true });
  writeFileSync(join(ledger, `${pocket}.log`), `${r.stdout}${r.stderr}`);
  writeFileSync(join(ledger, `${pocket}.json`), JSON.stringify(entry, null, 1));
  console.log(JSON.stringify(entry));
} else if (cmd === "check") {
  const isProd = (p) => cfg.production.some((x) => p.startsWith(x)) && !/(^|\/)test\/|\.test\.|(^|\/)dist\//.test(p) && !exempt.includes(p);
  const changed = new Set([...git("diff", "--name-only", "--diff-filter=d", cfg.base, "--").split("\n"),
    ...git("status", "--porcelain", "-uall").split("\n").filter((l) => !/^( D|D )/.test(l)).map((l) => l.slice(3))].filter((p) => p && isProd(p) && existsSync(join(root, p))));
  const entries = (existsSync(ledger) ? readdirSync(ledger) : []).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(ledger, f), "utf8")));
  const covered = new Set(), problems = [];
  // The earliest red log of a file must see it unchanged since the base, or absent (V-38: per file and pocket, not per edit).
  for (const e of entries.sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))) for (const c of e.covers.filter((c) => !exempt.includes(c.path))) {
    if (!covered.has(c.path) && c.at_record && c.at_record !== c.at_base) problems.push(`${c.path}: changed before its red log (${e.pocket}, ${e.recorded_at})`);
    covered.add(c.path);
  }
  for (const p of [...changed].sort()) if (!covered.has(p)) problems.push(`${p}: production file changed since ${cfg.base.slice(0, 7)} with no red log`);
  console.log(JSON.stringify({ gate_ok: problems.length === 0, phase: cfg.phase, red_logs: entries.length, production_files_changed: changed.size, problems }));
  process.exit(problems.length ? 1 : 0);
} else {
  console.error("usage: gate.mjs record <pocket> --covers <file...> -- <command...> (one red log per pocket) | gate.mjs check");
  process.exit(2);
}
