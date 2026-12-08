// P005 B (REQ-1409, D-145): the tests-first gate, run by `make verify`. Every production file changed since the phase base
// must be covered by a red log, and must not have changed between the base and that red log. Violations are named.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const root = process.env.GATE_ROOT || process.cwd();
const cfg = JSON.parse(readFileSync(join(root, process.env.GATE_CONFIG || "gate.config.json"), "utf8"));
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" });
// src/testing/ is production code (the app imports it); only test/ folders, *.test.* files and build output are not.
const isProd = (p) => cfg.production.some((x) => p.startsWith(x)) && !/(^|\/)test\/|\.test\.|(^|\/)dist\//.test(p);
// Added or modified files only: a deleted file has no code that could predate its test (P006: the legacy app is replaced).
const changed = new Set([...git("diff", "--name-only", "--diff-filter=d", cfg.base, "--").split("\n"),
  ...git("status", "--porcelain", "-uall").split("\n").filter((l) => !/^( D|D )/.test(l)).map((l) => l.slice(3))].filter((p) => p && isProd(p) && existsSync(join(root, p))));
const entries = (existsSync(join(root, cfg.ledger)) ? readdirSync(join(root, cfg.ledger)) : []).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(root, cfg.ledger, f), "utf8")));
const covered = new Map(); const problems = [];
// The earliest red log of a file must see it untouched since the base; later pockets may add red logs for it.
// (Limit, V-38: this proves tests came first per file and per pocket, not per individual edit.)
for (const e of [...entries].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))) for (const c of e.covers) {
  if ((cfg.exempt ?? []).includes(c.path)) continue;  // the gate's own root of trust: covered by the manual red log P005-B-manual
  const id = (v) => (typeof v === "string" && /^[0-9a-f]{40}$/.test(v) ? v : null);  // older entries may hold a non-id for "absent"
  // Absent when the red log was recorded (never written, or deleted first) also counts: whatever is there now came after it.
  if (!covered.has(c.path) && id(c.at_record) !== null && id(c.at_record) !== id(c.at_base)) problems.push(`${c.path}: changed before its red log (${e.pocket}, ${e.recorded_at})`);
  if (!covered.has(c.path)) covered.set(c.path, e.pocket);
}
for (const p of [...changed].sort()) if (!covered.has(p) && !(cfg.exempt ?? []).includes(p)) problems.push(`${p}: production file changed since ${cfg.base.slice(0, 7)} with no red log`);
console.log(JSON.stringify({ gate_ok: problems.length === 0, phase: cfg.phase, red_logs: entries.length, production_files_changed: changed.size, problems }));
process.exit(problems.length ? 1 : 0);
