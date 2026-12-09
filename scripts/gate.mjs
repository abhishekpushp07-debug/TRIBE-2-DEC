// P005 B (REQ-1409, D-145): the tests-first gate, run by `make verify`. Every production file changed since the phase base
// must be covered by a red log, and must not have changed between the base and that red log. Violations are named.
// P001-A.GP R16 (Rules 40, 41, 61, 63): it also fails on a false or stale card and on stale or survived mutation evidence.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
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
// Cards (R13, R14): scripts/summaries.mjs prints each false or stale item on a line led by its card's path, and exits 1.
// Any other failure (a crash, a missing script) is one problem with its error: the gate never passes cards it did not check.
for (const [cmd, kind] of [["check", "false card"], ["stale", "stale card"]]) {
  const r = spawnSync(process.execPath, ["scripts/summaries.mjs", cmd], { cwd: root, encoding: "utf8" });
  const items = (r.stderr ?? "").split("\n").filter(Boolean);
  if (r.status === 1 && items.length && items.every((l) => l.startsWith("specs/"))) problems.push(...items.map((l) => `${kind}: ${l}`));
  else if (r.status !== 0) problems.push(`scripts/summaries.mjs ${cmd} failed (exit ${r.status ?? r.signal}): ${items.find((l) => /Error\b/.test(l)) ?? r.error?.message ?? "no message"}`);
}
// A mutation run holds .mutate-backup while it runs (R20); one left behind may mean a file is still planted.
if (existsSync(join(root, ".mutate-backup"))) problems.push("a mutation run was interrupted; run node scripts/mutate.mjs --restore");
// Mutation evidence (R17, R21): each evidence/<id>/mutations.json must match its defects list and every file it tested, and
// list no survivor; a folder without mutations.json holds other evidence. Each specs/*/defects/*.json must have been run.
const ls = (p) => (existsSync(join(root, p)) ? readdirSync(join(root, p)).sort() : []);
const json = (p) => { try { return JSON.parse(readFileSync(join(root, p), "utf8")); } catch { return null; } };
const isFile = (p) => statSync(join(root, p), { throwIfNoEntry: false })?.isFile();
const stale = (p, was) => (!isFile(p) ? `${p} is gone` : git("hash-object", "--", p).trim() !== was ? `${p} changed since the mutation run` : null);
for (const dir of ls("evidence").filter((d) => existsSync(join(root, "evidence", d, "mutations.json")))) {
  const f = `evidence/${dir}/mutations.json`, m = json(f);
  if (!(Number.isInteger(m?.planted) && Number.isInteger(m.caught) && Array.isArray(m.survived) && typeof m.list === "string"
    && typeof m.list_blob === "string" && Array.isArray(m.test) && m.blobs && typeof m.blobs === "object")) {
    problems.push(`${f}: not mutation evidence (needs planted, caught, survived, list, list_blob, test and blobs)`); continue;
  }
  const why = [...Object.entries(m.blobs), [m.list, m.list_blob]].map(([p, was]) => stale(p, was));
  const list = isFile(m.list) ? json(m.list) : undefined;
  if (list !== undefined && !Array.isArray(list?.defects)) why.push(`${m.list} is not a defects list`);
  else if (list) {
    if (list.id !== dir) why.push(`the list's id is ${list.id}, not ${dir}`);
    if (m.planted !== list.defects.length) why.push(`planted ${m.planted}, but the list has ${list.defects.length} defects`);
  }
  if (m.planted !== m.caught + m.survived.length) why.push(`planted ${m.planted}, but caught + survived is ${m.caught + m.survived.length}`);
  if (!Object.keys(m.blobs).length) why.push("no blobs");
  if (m.survived.length) why.push(`survived: ${m.survived.join(", ")}`);
  problems.push(...why.filter(Boolean).map((w) => `${f}: ${w}`));
}
for (const l of ls("specs").flatMap((s) => ls(`specs/${s}/defects`).filter((n) => n.endsWith(".json")).map((n) => `specs/${s}/defects/${n}`))) {
  const id = json(l)?.id;
  if (typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || !existsSync(join(root, "evidence", id, "mutations.json"))) problems.push(`${l}: never run`);
}
console.log(JSON.stringify({ gate_ok: problems.length === 0, phase: cfg.phase, red_logs: entries.length, production_files_changed: changed.size, problems }));
process.exit(problems.length ? 1 : 0);
