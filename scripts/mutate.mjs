// P001-A.GP R17, R19-R21 (D-173): the one planted-defect runner. Run it from the repository root:
//   node scripts/mutate.mjs <defects.json>   → evidence/<id>/mutations.json, printed as one JSON line
//   node scripts/mutate.mjs --restore        → after an interrupted run, puts back the file it left planted
// The list is { id, test: [command…], timeout_s, defects: [{ id, file, find, replace, covers }] }. A run takes .mutate-backup as
// its lock and is refused (exit 2) while it exists. A bad list (not JSON, outside the root, a bad id, command or timeout, a
// defect without a unique id, a file inside the root, a find, a replace or covers, or a find text that does not occur exactly
// once, counted overlapping) is refused (exit 2) before anything is planted, and so is a red baseline: the command must pass
// once on the unplanted tree. Each defect is planted alone; the test command runs with the timeout, which kills its whole
// process group, and the defect is caught only when judge() of redlog.mjs sees an assertion fail. The file is copied aside
// and noted in the manifest before each plant, put back after each run and checked by its blob; nothing is restored at start.
// Exit 1 when any defect survived. SIGINT, SIGTERM, SIGHUP or SIGQUIT stops the test's process group, puts the file back and
// exits 128 + the signal's number, with no evidence written.
import { execFileSync, spawn } from "node:child_process";
import { closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { constants, tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { judge } from "./redlog.mjs";

const root = process.cwd(), bak = join(root, ".mutate-backup"), manifest = join(bak, "manifest.json");
const blob = (file) => execFileSync("git", ["hash-object", "--", file], { cwd: root, encoding: "utf8" }).trim();
// The blob that content would have as the file at path (git applies that path's attributes).
const blobAs = (path, content) => execFileSync("git", ["hash-object", "--stdin", `--path=${path}`], { cwd: root, input: content, encoding: "utf8" }).trim();
let child = null, planted = null, locked = false;  // the test command now running; the planted file; whether this run holds the lock
// Exits 2 with the message; a run that holds the lock with nothing planted gives it back first.
const fail = (msg) => { if (locked && !planted) rmSync(bak, { recursive: true, force: true }); console.error(msg); process.exit(2); };
// The lock (R20) is .mutate-backup, made by an exclusive mkdir. Its manifest names the planted file with its original and
// planted blobs, and copies/ holds the original, named after its path, encoded.
const copyOf = (path) => join(bak, "copies", encodeURIComponent(path));
const note = (files) => writeFileSync(manifest, JSON.stringify({ files }));
function lock() {
  try { mkdirSync(bak); } catch (e) {
    if (e.code === "EEXIST") fail("refused: .mutate-backup exists: a mutation run is going, or was interrupted; then run node scripts/mutate.mjs --restore");
    throw e;
  }
  locked = true; mkdirSync(join(bak, "copies")); note([]);
}
// Copies the file aside, notes it in the manifest, then plants the defect.
function plant(d) {
  const was = readFileSync(join(root, d.file), "utf8"), at = was.indexOf(d.find), now = was.slice(0, at) + d.replace + was.slice(at + d.find.length);
  copyFileSync(join(root, d.file), copyOf(d.file));
  planted = { path: d.file, original: blob(d.file), planted: blobAs(d.file, now) };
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
  if (!existsSync(bak)) { console.log("nothing to restore"); return; }
  let files = null; try { files = JSON.parse(readFileSync(manifest, "utf8")).files; } catch {}
  if (!Array.isArray(files)) fail("refused: .mutate-backup has no readable manifest; check the files by hand, then remove .mutate-backup");
  for (const f of files) {
    const path = inside(f?.path), copy = copyOf(String(f?.path));
    if (!path) fail(`refused: ${f?.path} is outside the root; nothing is restored`);
    if (!isFile(path) || blob(path) !== f.planted) fail(`refused: ${path} is not as planted (it changed since); nothing is restored, check it by hand`);
    if (!existsSync(copy) || blobAs(path, readFileSync(copy)) !== f.original) fail(`refused: the copy of ${path} is missing or not its original; nothing is restored`);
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
  if (outDir) rmSync(outDir, { recursive: true, force: true });
  if (locked) rmSync(bak, { recursive: true, force: true });
  console.error(`stopped by ${signal}; the file is restored and no evidence is written`);
  process.exit(128 + constants.signals[signal]);
});
// The command leads its own process group (detached), so a timeout kills it and every process it started. The run ends when
// the command exits, or at the timeout once its group is killed (R19). Its output goes to two files, not pipes, read when the
// run ends: nothing is lost, and a grandchild that keeps them open (a detached one outlives its group) delays nothing.
let outDir = null;  // the files of the run now going
function run(command, timeout_s) {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;  // a nested node --test must report on its own
  outDir = mkdtempSync(join(tmpdir(), "mutate-run-"));
  const files = ["stdout", "stderr"].map((n) => join(outDir, n)), fds = files.map((f) => openSync(f, "w"));
  return new Promise((resolve) => {
    let ended = false, timedOut = false, error = "", timer = null;
    const end = (code) => {
      if (ended) return; ended = true; child = null; clearTimeout(timer); fds.forEach((fd) => closeSync(fd));
      const out = files.map((f) => readFileSync(f, "utf8")).join("") + error;  // judged as stdout then stderr, as redlog.mjs does
      rmSync(outDir, { recursive: true, force: true }); outDir = null;
      resolve({ out, code, timedOut });
    };
    const c = child = spawn(command[0], command.slice(1), { cwd: root, env, detached: true, stdio: ["ignore", fds[0], fds[1]] });
    c.on("error", (e) => { error = String(e); end(null); });
    c.on("exit", (code) => end(code));
    timer = setTimeout(() => { timedOut = true; try { process.kill(-c.pid, "SIGKILL"); } catch {} end(null); }, timeout_s * 1000);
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
const isFile = (f) => statSync(join(root, f), { throwIfNoEntry: false })?.isFile();
// A bad list is refused (exit 2) before anything is planted; each defect's file comes back relative to the root.
function readList(path) {
  let list = null; try { list = JSON.parse(readFileSync(path, "utf8")); } catch {}
  if (!list || typeof list !== "object") fail(`refused: ${path} is missing, unreadable or not JSON`);
  const file = inside(path);  // the evidence names the list by its path from the root, so the gate can check it
  if (!file) fail(`refused: ${path} is not inside the root`);
  if (typeof list.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(list.id)) fail(`refused: the list's "id" must match ^[A-Za-z0-9][A-Za-z0-9._-]*$`);
  if (!Array.isArray(list.test) || !list.test.length || !list.test.every(text)) fail(`refused: "test" must be a non-empty array of non-empty strings`);
  if (typeof list.timeout_s !== "number" || !(list.timeout_s > 0)) fail(`refused: "timeout_s" must be a positive number`);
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
  return { ...list, defects, file };
}

if (process.argv[2] === "--restore") { recover(); process.exit(0); }
if (!process.argv[2]) fail("usage: node scripts/mutate.mjs <defects.json> | --restore");
lock();
const list = readList(process.argv[2]);
// The evidence binds what it proves (R21): the list, its blob and the command, and the blob of every file the command names
// and every planted file.
const result = { planted: list.defects.length, caught: 0, survived: [], list: list.file, list_blob: blob(list.file), test: list.test, blobs: {} };
for (const f of list.test.map(inside)) if (f && isFile(f)) result.blobs[f] = blob(f);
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
rmSync(bak, { recursive: true }); locked = false;
const dir = join(root, "evidence", list.id), json = JSON.stringify(result);
mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "mutations.json"), json); console.log(json);
process.exitCode = result.survived.length ? 1 : 0;
