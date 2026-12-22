// P005 B (REQ-1409, D-145): the tests-first gate, run by `make verify`. Every production file changed since the phase base
// must be covered by a red log, and must not have changed between the base and that red log. Violations are named.
// VD-103: `check` lists stale mutation evidence under stale_evidence; `check --release` fails on it for the lists that
// gate.config.json names under "mutation". P001-A.GP R50, R61-R63, R65, R69, R70: it reads each changed path's mode and bytes itself, as git would record them, with paths as bytes,
// and refuses a work tree git puts elsewhere. It also runs the full secret scan.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { blobs, entryOf, excludesFile, git as run, withoutGit } from "./hardened-git.mjs";
const [command, ...flags] = process.argv.slice(2), release = flags[0] === "--release";
if (command !== "check" || flags.length > (release ? 1 : 0)) { console.error("usage: gate.mjs check [--release]"); process.exit(2); }
const root = process.env.GATE_ROOT || process.cwd();
const cfg = JSON.parse(readFileSync(join(root, process.env.GATE_CONFIG || "gate.config.json"), "utf8"));
const git = (...a) => run(a, { cwd: root });  // R48: through the hardened runner only
// R70 (N4): a path is bytes, held as a string of one character per byte (latin1); a path from a file of the gate's (its config, a
// red log) is turned into its UTF-8 bytes to be compared, and a path is decoded as UTF-8 only to be printed.
const bytes = (s) => Buffer.from(s).toString("latin1"), shown = (p) => Buffer.from(p, "latin1").toString();
// src/testing/ is production code (the app imports it); only test/ folders, *.test.* files and build output are not.
const production = cfg.production.map(bytes), exempt = (cfg.exempt ?? []).map(bytes);
const isProd = (p) => production.some((x) => p.startsWith(x)) && !/(^|\/)test\/|\.test\.|(^|\/)dist\//.test(p);
// R50: what changed since the base is read from the bytes, never from git's view of the working tree (a diff against it, or
// status), which an fsmonitor command, a clean filter, the index's stat cache or its assume-unchanged and skip-worktree bits
// can hide a change from. The paths are those of the index and the untracked files that no ignore file hides (what a commit
// can hold); a production path counts when its mode or its blob is not the base's (R61). A deleted file is not there: it has no
// code that could predate its test (P006: the legacy app is replaced).
const z = (...a) => run(a, { cwd: root, encoding: "latin1" }).split("\0").filter(Boolean);
// R65 (M7): git's work tree must be the root; a core.worktree that names another folder would list that folder's files.
const top = git("rev-parse", "--show-toplevel").replace(/\n$/, "");
const atBase = new Map(z("ls-tree", "-r", "-z", cfg.base).map((e) => { const t = e.indexOf("\t"), [mode, , id] = e.slice(0, t).split(" "); return [e.slice(t + 1), `${mode} ${id}`]; }));
// The index's paths, each with its mode: an unmerged path's is that of stage 2 (ours), else of its first stage, as git add takes it.
const index = new Map();
for (const e of z("ls-files", "-s", "-z")) { const t = e.indexOf("\t"), [mode, , stage] = e.slice(0, t).split(" "), p = e.slice(t + 1); if (!index.has(p) || stage === "2") index.set(p, mode); }
// R69 (N3): the repository's own core.fileMode (row 17), read as git reads it; unset, it is true.
const fileMode = git("config", "--bool", "--default=true", "--get", "core.fileMode").trim() !== "false";
// R61, R63, R69 (M3, M5, N3): a path's mode and blob as git would record them, read by the runner's one reader (entryOf). Where
// core.fileMode is false (git sets it on a file system without exec bits), a file's mode is the index's, as git takes it: a
// tracked file keeps its index mode (100644 or 100755), any other file is 100644; a link is 120000 either way.
function entry(p) {
  const e = entryOf(root, Buffer.from(p, "latin1"));
  if (!e) return null;
  const was = index.get(p), m = fileMode || e.mode === "120000" ? e.mode : /^100(644|755)$/.test(was) ? was : "100644";
  return `${m} ${e.id}`;
}
// R62 (M4): the untracked files are listed with the user's excludes file, the one setting read from the user's config.
const excludes = excludesFile(root);
const others = z(...(excludes ? ["-c", `core.excludesFile=${excludes}`] : []), "ls-files", "-z", "--others", "--exclude-standard");
const paths = [...new Set([...index.keys(), ...others])].filter(isProd);
const changed = new Set(paths.filter((p) => { const now = entry(p); return now !== null && now !== atBase.get(p); }));
const entries = (existsSync(join(root, cfg.ledger)) ? readdirSync(join(root, cfg.ledger)) : []).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(root, cfg.ledger, f), "utf8")));
const covered = new Map(); const problems = [];
// D-245: a file the owner's word lets through without a red log, as one exact blob with mode 100644. That blob stands for the
// file's base: any other version needs a red log, which must have seen this one or the phase base.
const once = new Map(), noRedLog = [];
for (const e of cfg.no_red_log ?? []) {
  if (typeof e?.path === "string" && isProd(bytes(e.path)) && /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(e.blob) && /^D-\d+$/.test(e.decision)) once.set(bytes(e.path), e.blob);
  else problems.push(`gate config: no_red_log needs a production path, its blob and a decision: ${JSON.stringify(e)}`);
}
if (realpathSync(top) !== realpathSync(root)) problems.push(`git's work tree is ${top}, not the root: core.worktree names another folder`);
// The earliest red log of a file must see it untouched since the base; later pockets may add red logs for it.
// (Limit, V-38: this proves tests came first per file and per pocket, not per individual edit.)
for (const e of [...entries].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))) for (const c of e.covers) {
  const p = bytes(c.path);
  if (exempt.includes(p)) continue;  // the gate's own root of trust: covered by the manual red log P005-B-manual
  // Older entries may hold a non-id for "absent"; an id has 40 hex digits, or 64 in a SHA-256 repository (R63).
  const id = (v) => (typeof v === "string" && /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(v) ? v : null);
  // Absent when the red log was recorded (never written, or deleted first) also counts: whatever is there now came after it.
  if (!covered.has(p) && id(c.at_record) !== null && ![id(c.at_base), once.get(p)].includes(id(c.at_record))) problems.push(`${c.path}: changed before its red log (${e.pocket}, ${e.recorded_at})`);
  if (!covered.has(p)) covered.set(p, e.pocket);
}
for (const p of [...changed].sort()) {
  if (covered.has(p) || exempt.includes(p)) continue;
  if (once.has(p) && entry(p) === `100644 ${once.get(p)}`) noRedLog.push(shown(p));
  else problems.push(`${shown(p)}: production file changed since ${cfg.base.slice(0, 7)} with no red log`);
}
// The full secret scan of the repository; a scan that did not finish fails the gate too.
const scan = spawnSync("bash", ["scripts/secret-scan.sh"], { cwd: root, encoding: "utf8", env: withoutGit(process.env) });
const said = `${scan.stderr ?? ""}`.split("\n").filter(Boolean), found = said.filter((l) => l.startsWith("  in: ")).map((l) => l.slice(6));
if (scan.status === 1 && found.length) problems.push(...new Set(found.map((p) => `secret scan: ${p} holds a secret`)));
else if (scan.status !== 0) problems.push(`secret scan failed (exit ${scan.status ?? scan.signal}): ${said[0] ?? "no message"}`);
// A mutation run holds .mutate-backup while it runs (R20, R33); one left behind may mean a file is still planted, and one
// that git tracks was never a run's here: --restore would put back whatever it holds.
if (existsSync(join(root, ".mutate-backup"))) problems.push("a mutation run is in progress or was interrupted; if none is running, run node scripts/mutate.mjs --restore");
if (git("ls-files", "--", ".mutate-backup")) problems.push("git tracks .mutate-backup: a mutation backup is never committed; run git rm -r --cached .mutate-backup");
// Mutation evidence (R17, R21, R32): each evidence/<id>/mutations.json must match its defects list, one of the
// specs/*/defects/*.json files, and every file it tested, and list no survivor; a folder without mutations.json holds other
// evidence. Each specs/*/defects/*.json must have been run, under an id no other list has. note() takes the lists a finding
// is about: with --release it is a problem when one of them is named, else it is listed.
const named = cfg.mutation ?? [], staleEvidence = [];
const note = (about, line) => (release && about.some((l) => named.includes(l)) ? problems : staleEvidence).push(line);
const ls = (p) => (existsSync(join(root, p)) ? readdirSync(join(root, p)).sort() : []);
const json = (p) => { try { return JSON.parse(readFileSync(join(root, p), "utf8")); } catch { return null; } };
const isFile = (p) => { try { return statSync(join(root, p)).isFile(); } catch { return false; } };  // any error: not a file (R35)
const lists = ls("specs").flatMap((s) => ls(`specs/${s}/defects`).filter((n) => n.endsWith(".json")).map((n) => `specs/${s}/defects/${n}`));
// The path from the root of p when it lies inside the root, also through links, as scripts/mutate.mjs names it; else null.
function inside(p) {
  const out = (from, to) => { const r = relative(from, to); return !r || r === ".." || r.startsWith(`..${sep}`) || isAbsolute(r); };
  if (typeof p !== "string" || !p) return null;
  const a = resolve(root, p);
  try { if (out(realpathSync(root), realpathSync(a))) return null; } catch {}  // a missing file has no real path
  return out(root, a) ? null : relative(root, a);
}
const listsOf = (id) => lists.filter((l) => json(l)?.id === id);
const stale = (p, was) => (!isFile(p) ? `${p} is gone` : blobs(root, [p])[0] !== was ? `${p} changed since the mutation run` : null);  // R49
for (const dir of ls("evidence").filter((d) => existsSync(join(root, "evidence", d, "mutations.json")))) {
  const f = `evidence/${dir}/mutations.json`, m = json(f), about = [m?.list, ...listsOf(dir)];
  if (!(Number.isInteger(m?.planted) && Number.isInteger(m.caught) && Array.isArray(m.survived) && typeof m.list === "string"
    && typeof m.list_blob === "string" && Array.isArray(m.test) && m.blobs && typeof m.blobs === "object")) {
    note(about, `${f}: not mutation evidence (needs planted, caught, survived, list, list_blob, test and blobs)`); continue;
  }
  const why = [...Object.entries(m.blobs), [m.list, m.list_blob]].map(([p, was]) => stale(p, was));
  const list = isFile(m.list) ? json(m.list) : undefined;
  if (list !== undefined && !lists.includes(m.list)) why.push(`its list ${m.list} is not one of the specs/*/defects/*.json files`);
  if (list !== undefined && !Array.isArray(list?.defects)) why.push(`${m.list} is not a defects list`);
  else if (list) {
    if (list.id !== dir) why.push(`the list's id is ${list.id}, not ${dir}`);
    if (m.planted !== list.defects.length) why.push(`planted ${m.planted}, but the list has ${list.defects.length} defects`);
    if (JSON.stringify(m.test) !== JSON.stringify(list.test)) why.push("its test is not the list's test");
    // R32: the blobs cover each defect's file, each argument of the command that names a file, and each file the list binds.
    const read = [...list.defects.map((x) => inside(x?.file) ?? x?.file), ...[list.binds ?? []].flat().map((p) => inside(p) ?? p),
      ...(Array.isArray(list.test) ? list.test : []).map(inside).filter((p) => p && isFile(p))];
    if (Object.keys(m.blobs).length) for (const p of new Set(read)) if (!Object.hasOwn(m.blobs, p)) why.push(`no blob for ${p}`);
  }
  if (m.planted !== m.caught + m.survived.length) why.push(`planted ${m.planted}, but caught + survived is ${m.caught + m.survived.length}`);
  if (!Object.keys(m.blobs).length) why.push("no blobs");
  if (m.survived.length) why.push(`survived: ${m.survived.join(", ")}`);
  for (const w of why.filter(Boolean)) note(about, `${f}: ${w}`);
}
const ids = new Map();
for (const l of lists) {
  const id = json(l)?.id, at = `evidence/${id}/mutations.json`;
  if (typeof id === "string" && ids.has(id)) note([ids.get(id), l], `${ids.get(id)} and ${l} have the same id ${id}`);
  else if (typeof id === "string") ids.set(id, l);
  if (typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || !existsSync(join(root, "evidence", id, "mutations.json"))) note([l], `${l}: never run`);
  else if (typeof json(at)?.list === "string" && json(at).list !== l) note([l], `${l}: never run: ${at} is the evidence of ${json(at).list}`);
}
for (const l of named) if (!lists.includes(l)) note([l], `${l}: never run`);
console.log(JSON.stringify({ gate_ok: problems.length === 0, phase: cfg.phase, red_logs: entries.length, production_files_changed: changed.size, problems, no_red_log: noRedLog, stale_evidence: staleEvidence }));
process.exit(problems.length ? 1 : 0);
