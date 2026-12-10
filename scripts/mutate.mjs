// P001-A.GP R17, R19-R21, R32-R36, R40, R42, R43, R48, R49, R56, R60 (D-173): the one planted-defect runner. Run it from the repository root:
//   node scripts/mutate.mjs <defects.json> [--max-output=<bytes>]   → evidence/<id>/mutations.json, printed as one JSON line
//   node scripts/mutate.mjs --restore        → after an interrupted run, puts back the file it left planted
// The list is { id, test: [command…], binds?: [files], timeout_s, defects: [{ id, file, find, replace, covers }] }. A run
// takes .mutate-backup as its lock and is refused (exit 2) while it exists, or when git tracks anything under it. A bad list
// (not JSON, outside the root, a bad id, command, binds or timeout, no file for the evidence to bind, a defect without a unique
// id, a file inside the root, a find, a replace or covers, or a find text that does not occur exactly once, counted
// overlapping) is refused (exit 2) before anything is planted, and so is a red baseline: the command must pass on the
// unplanted tree before the first defect and after the last. Each defect is planted alone, and only when its find text still
// occurs once; the test command runs without colour, with the timeout and the output cap, and its whole process group is killed
// when it ends; the defect is caught only when judge() of redlog.mjs sees an assertion fail. The file is copied aside and noted
// in the manifest before each plant, put back after each run and checked by its blob; nothing is restored at start. Exit 1
// when any defect survived; any error, from taking the lock on and uncaught ones too, is exit 2, with the file put back.
// SIGINT, SIGTERM, SIGHUP or SIGQUIT stops the test's process group, puts the file back and exits 128 + the signal's number,
// with no evidence written.
import { spawn } from "node:child_process";
import { closeSync, copyFileSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { constants } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { blobOf, blobs, spawnGit, withoutGit } from "./hardened-git.mjs";
import { judge } from "./redlog.mjs";

// The command's output goes to two files in the lock's out/, never to the OS temp folder (R36): a killed run leaves nothing
// outside .mutate-backup. At most 64 MiB of it is read; --max-output sets a lower cap.
const root = process.cwd(), bak = join(root, ".mutate-backup"), manifest = join(bak, "manifest.json"), outDir = join(bak, "out");
const MAX_OUTPUT = 64 * 1024 * 1024;
// R48, R49: git runs only through the hardened runner, and a blob is the hash of the bytes as they are, with no filter: of a
// file, or of content (a planted text before it is written, a copy).
const blob = (file) => blobs(root, [file])[0];
let child = null, planted = null, locked = false;  // the test command now running; the planted file; whether this run holds the lock
// Exits 2 with the message; a run that holds the lock with nothing planted gives it back first.
const fail = (msg) => { if (locked && !planted) rmSync(bak, { recursive: true, force: true }); console.error(msg); process.exit(2); };
// The lock (R20) is .mutate-backup, made by an exclusive mkdir. Its manifest names the planted file with its original and
// planted blobs, and copies/ holds the original, named after its path, encoded.
const copyOf = (path) => join(bak, "copies", encodeURIComponent(path));
// The manifest also names the run by its pid (R33), from the moment the lock is taken: --restore never touches a live run.
const note = (files) => writeFileSync(manifest, JSON.stringify({ pid: process.pid, files }));
// Signal 0 only checks; a pid that names no process is no live run. A process of another user (EPERM) is alive (R43): it may
// be a run of that user, and --restore must not touch it. R56 (L5): the pid is read with Number(), so a live run named by a
// string is alive too; 0 and below name no run (signal 0 to them reaches a whole group), and process.kill refuses a
// non-integer, which is no live run.
const alive = (pid) => {
  const n = Number(pid);
  if (!(n > 0)) return false;
  try { return process.kill(n, 0); } catch (e) { return e.code === "EPERM"; }
};
// A backup that git tracks was never made by a run here, and --restore would put back whatever it holds (R33): a run and
// --restore refuse it. Outside a git repository nothing is tracked; any other git error (a corrupt index, a repository git
// does not trust) is refused (R43). git runs with LC_ALL=C, so its message is the English one.
function untracked() {
  const r = spawnGit(["ls-files", "--", ".mutate-backup"], { cwd: root, env: { ...process.env, LC_ALL: "C" } });
  if (r.status !== 0 && /not a git repository/.test(r.stderr ?? "")) return;
  if (r.status !== 0) fail(`refused: git cannot read this repository: ${(r.stderr ?? "").split("\n").find(Boolean) ?? r.error?.message ?? `git ended by ${r.signal}`}`);
  if (r.stdout) fail("refused: git tracks .mutate-backup: a mutation backup is never committed; run git rm -r --cached .mutate-backup");
}
function lock() {
  try { mkdirSync(bak); } catch (e) {
    if (e.code === "EEXIST") fail("refused: .mutate-backup exists: a mutation run is in progress or was interrupted; if none is running, run node scripts/mutate.mjs --restore");
    throw e;
  }
  locked = true; mkdirSync(join(bak, "copies")); note([]); mkdirSync(outDir);
}
// Copies the file aside, notes it in the manifest, then plants the defect. The find text must still occur once (R42): the
// baseline, or an earlier run of the command, may have rewritten the file since the list was read.
function plant(d) {
  const was = readFileSync(join(root, d.file), "utf8"), n = count(was, d.find);
  if (n !== 1) throw new Error(`defect ${d.id}: its find text occurs ${n} times in ${d.file} at plant time, not once`);
  const at = was.indexOf(d.find), now = was.slice(0, at) + d.replace + was.slice(at + d.find.length);
  copyFileSync(join(root, d.file), copyOf(d.file));
  planted = { path: d.file, original: blob(d.file), planted: blobOf(root, now) };
  note([planted]); writeFileSync(join(root, d.file), now);
}
// Puts the planted file back and checks it by its blob; when it is not whole again, the lock and its manifest stay.
function restore() {
  const { path, original } = planted;
  try { copyFileSync(copyOf(path), join(root, path)); } catch {}
  if (blob(path) !== original) fail(`${path} is not restored; .mutate-backup stays: see node scripts/mutate.mjs --restore`);
  planted = null; note([]); rmSync(copyOf(path));
}
// --restore (R20), after an interrupted run: puts each planted file back from its copy, only when its path lies inside the root
// and its blob is still the planted one (and its copy is the original); otherwise it refuses (exit 2) and changes nothing.
function recover() {
  untracked();
  if (!existsSync(bak)) { console.log("nothing to restore"); return; }
  let m = null; try { m = JSON.parse(readFileSync(manifest, "utf8")); } catch {}
  const files = m?.files;
  if (!Array.isArray(files)) fail("refused: .mutate-backup has no readable manifest; check the files by hand, then remove .mutate-backup");
  if (alive(m.pid)) fail(`refused: the mutation run ${m.pid} that holds .mutate-backup is in progress; nothing is restored`);
  for (const f of files) {
    const path = inside(f?.path), copy = copyOf(String(f?.path));
    if (!path) fail(`refused: ${f?.path} is outside the root; nothing is restored`);
    if (!isFile(path) || blob(path) !== f.planted) fail(`refused: ${path} is not as planted (it changed since); nothing is restored, check it by hand`);
    if (!existsSync(copy) || blobOf(root, readFileSync(copy)) !== f.original) fail(`refused: the copy of ${path} is missing or not its original; nothing is restored`);
  }
  for (const f of files) copyFileSync(copyOf(f.path), join(root, inside(f.path)));
  rmSync(bak, { recursive: true });
  console.log(`restored: ${files.map((f) => f.path).join(", ") || "nothing was planted"}`);
}
// The test leads its own process group, so Ctrl-C does not reach it: on SIGINT, SIGTERM, SIGHUP or SIGQUIT (R19) the runner
// kills that group, restores the file, gives back the lock and exits as a shell would after the signal (128 + its number).
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"]) process.on(signal, () => {
  if (child) try { process.kill(-child.pid, "SIGKILL"); } catch {}
  if (planted) restore();
  if (locked) rmSync(bak, { recursive: true, force: true });
  console.error(`stopped by ${signal}; the file is restored and no evidence is written`);
  process.exit(128 + constants.signals[signal]);
});
// The command leads its own process group (detached), so a timeout kills it and every process it started. The run ends when
// the command exits, or at the timeout once its group is killed (R19). Its output goes to two files, not pipes, read when the
// run ends: nothing is lost, and a grandchild that keeps them open (a detached one outlives its group) delays nothing. An
// error while the run ends (the files gone, or past the cap) rejects, and the main code then puts the file back (R36).
function run(command, timeout_s) {
  // A nested node --test must report on its own, and without colour (R40); no GIT_ variable of the caller (a hook's GIT_DIR or
  // GIT_INDEX_FILE) reaches the command, whose tests run git in their own repositories (R60).
  const env = { ...withoutGit(process.env), NO_COLOR: "1" }; delete env.NODE_TEST_CONTEXT; delete env.FORCE_COLOR;
  const files = ["stdout", "stderr"].map((n) => join(outDir, n)), fds = files.map((f) => openSync(f, "w"));
  return new Promise((resolve, reject) => {
    let ended = false, timedOut = false, error = "", timer = null, watch = null;
    // Whether the command exited or timed out, its whole group is killed: nothing it started outlives the run (R35).
    const end = (code) => {
      if (ended) return; ended = true; child = null; clearTimeout(timer); clearInterval(watch);
      try { process.kill(-c.pid, "SIGKILL"); } catch {}
      try {
        fds.forEach((fd) => closeSync(fd));
        const size = files.reduce((n, f) => n + statSync(f).size, 0);
        if (size > maxOutput) throw new Error(`the test command's output passed ${maxOutput} bytes (${size} bytes)`);
        resolve({ out: files.map((f) => readFileSync(f, "utf8")).join("") + error, code, timedOut });  // stdout then stderr, as redlog.mjs reads them
      } catch (e) { reject(e); }
    };
    const c = child = spawn(command[0], command.slice(1), { cwd: root, env, detached: true, stdio: ["ignore", fds[0], fds[1]] });
    c.on("error", (e) => { error = String(e); end(null); });
    c.on("exit", (code) => end(code));
    timer = setTimeout(() => { timedOut = true; end(null); }, timeout_s * 1000);
    // The cap holds while the command writes (R42): every 10 ms the two files are measured, and past the cap the run ends,
    // its group killed, and end() rejects.
    watch = setInterval(() => { if (fds.reduce((n, fd) => n + fstatSync(fd).size, 0) > maxOutput) end(null); }, 10);
  });
}

// The path relative to the root when it lies inside the root, also through links; else null.
function inside(p) {
  const out = (from, to) => { const r = relative(from, to); return !r || r === ".." || r.startsWith(`..${sep}`) || isAbsolute(r); };
  if (typeof p !== "string" || !p) return null;
  const a = resolve(root, p);
  try { if (out(realpathSync(root), realpathSync(a))) return null; } catch {}  // a missing file has no real path
  return out(root, a) ? null : relative(root, a);
}
// Occurrences are counted overlapping: "aa" occurs twice in "aaa".
const count = (s, f) => { let n = 0; for (let i = s.indexOf(f); i >= 0; i = s.indexOf(f, i + 1)) n++; return n; };
const text = (v) => typeof v === "string" && v !== "";
// Any error from the check (a name too long, a NUL byte, or another) means "not a file" (R35).
const isFile = (f) => { try { return statSync(join(root, f)).isFile(); } catch { return false; } };
// A bad list is refused (exit 2) before anything is planted; each defect's file comes back relative to the root.
function readList(path) {
  let list = null; try { list = JSON.parse(readFileSync(path, "utf8")); } catch {}
  if (!list || typeof list !== "object") fail(`refused: ${path} is missing, unreadable or not JSON`);
  const file = inside(path);  // the evidence names the list by its path from the root, so the gate can check it
  if (!file) fail(`refused: ${path} is not inside the root`);
  if (typeof list.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(list.id)) fail(`refused: the list's "id" must match ^[A-Za-z0-9][A-Za-z0-9._-]*$`);
  if (!Array.isArray(list.test) || !list.test.length || !list.test.every(text)) fail(`refused: "test" must be a non-empty array of non-empty strings`);
  if (list.test.some((a) => a.includes("\0"))) fail(`refused: "test" holds a NUL byte, which no command line can hold`);
  // A timer of 2,147,484 s or more would fire at once (R35).
  if (typeof list.timeout_s !== "number" || !(list.timeout_s > 0 && list.timeout_s <= 3600)) fail(`refused: "timeout_s" must be a positive number of seconds, at most 3600`);
  if (!Array.isArray(list.defects) || !list.defects.length) fail(`refused: "defects" must be a non-empty array`);
  const ids = new Set();
  const defects = list.defects.map((d, i) => {
    if (!text(d?.id) || ids.has(d.id)) fail(`refused: defect ${i + 1} needs a unique string "id"`);
    ids.add(d.id); const file = inside(d.file);
    if (!file || !isFile(file)) fail(`refused: defect ${d.id}: "file" must name an existing file inside the root`);
    if (!text(d.find)) fail(`refused: defect ${d.id}: "find" must be a non-empty string`);
    if (typeof d.replace !== "string") fail(`refused: defect ${d.id}: "replace" must be a string`);
    if (!text(d.covers)) fail(`refused: defect ${d.id}: "covers" must be a non-empty string`);
    const n = count(readFileSync(join(root, file), "utf8"), d.find);
    if (n !== 1) fail(`refused: defect ${d.id}: its find text occurs ${n} times in ${file}, not once`);
    return { ...d, file };
  });
  // R32: the evidence binds the files the command reads: the arguments that name a file inside the root, and "binds".
  const binds = Object.hasOwn(list, "binds") ? list.binds : [];  // present, it must be an array: null is refused (R42)
  if (!Array.isArray(binds) || !binds.every((b) => inside(b) && isFile(inside(b)))) fail(`refused: "binds" must be an array of existing files inside the root`);
  if (!binds.length && !list.test.some((a) => inside(a) && isFile(inside(a)))) fail(`refused: no argument of "test" names a file inside the root, and "binds" is empty: name the files the command reads in "binds"`);
  return { ...list, binds: binds.map(inside), defects, file };
}

// R36: any error after the lock is taken, while a defect is planted too, puts the file back, gives back the lock and exits 2
// with the error's message; exit 1 means only that a defect survived. A file that cannot be put back keeps the lock (R20).
function abort(e) {
  if (planted) try { restore(); } catch {}  // restore() exits 2 itself when the file is not whole again
  fail(`refused: ${e?.message ?? e}; no evidence is written${planted ? `; ${planted.path} is still planted: see node scripts/mutate.mjs --restore` : ""}`);
}
// R42: a closed stdout or stderr (its reader gone) is ignored, and any other uncaught error, a signal handler's too, goes
// through abort(): no error leaves a defect planted.
for (const stream of [process.stdout, process.stderr]) stream.on("error", () => {});
process.on("uncaughtException", (e) => abort(e));

const [arg, ...more] = process.argv.slice(2);
if (arg === "--restore" && !more.length) { recover(); process.exit(0); }
const cap = /^--max-output=([1-9]\d*)$/.exec(more[0] ?? "");
if (!arg || more.length > 1 || (more.length && !(cap && Number(cap[1]) <= MAX_OUTPUT))) fail("usage: node scripts/mutate.mjs <defects.json> [--max-output=<bytes, at most 64 MiB>] | --restore");
const maxOutput = cap ? Number(cap[1]) : MAX_OUTPUT;
untracked();
try {
  lock();  // inside the try (R42): an error while the lock is taken exits 2 and leaves no lock behind
  const list = readList(arg);
  // The evidence binds what it proves (R21, R32): the list, its blob and the command, and the blob of every file the command
  // names, every file the list binds and every planted file.
  const result = { planted: list.defects.length, caught: 0, survived: [], list: list.file, list_blob: blob(list.file), test: list.test, blobs: {} };
  for (const f of list.test.map(inside)) if (f && isFile(f)) result.blobs[f] = blob(f);
  for (const f of list.binds) result.blobs[f] = blob(f);
  // The baseline (R19): the command must pass on the unplanted tree, or every defect would look caught.
  const base = await run(list.test, list.timeout_s);
  if (base.timedOut || base.code !== 0) fail(`refused: the baseline is red: on the unplanted tree the test command ${base.timedOut ? `timed out after ${list.timeout_s} s` : `exited ${base.code}`}; nothing was planted`);
  for (const d of list.defects) {
    result.blobs[d.file] = blob(d.file);
    plant(d);
    const { out, code, timedOut } = await run(list.test, list.timeout_s);
    restore();
    const why = timedOut ? `timed out after ${list.timeout_s} s` : judge(out, code);
    if (why) result.survived.push(d.id); else result.caught++;
    console.error(`${d.id}: ${why ? `survived, ${why}` : "caught"}`);
  }
  // The final baseline (R35): a suite that turned red during the run, as a state-seeding test does, would catch every defect.
  const last = await run(list.test, list.timeout_s);
  if (last.timedOut || last.code !== 0) fail(`refused: the baseline turned red during the run: on the unplanted tree the test command now ${last.timedOut ? `times out after ${list.timeout_s} s` : `exits ${last.code}`}; no evidence is written`);
  rmSync(bak, { recursive: true }); locked = false;
  const dir = join(root, "evidence", list.id), json = JSON.stringify(result);
  mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "mutations.json"), json); console.log(json);
  process.exitCode = result.survived.length ? 1 : 0;
} catch (e) { abort(e); }
