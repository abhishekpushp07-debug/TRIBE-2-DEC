// P001-A.GP R17, R19 (D-173): the one planted-defect runner. Run it from the repository root:
//   node scripts/mutate.mjs <defects.json>   → evidence/<id>/mutations.json, printed as one JSON line
// The list is { id, test: [command…], timeout_s, defects: [{ id, file, find, replace, covers }] }. A bad list (not JSON, outside
// the root, a bad id, command or timeout, a defect without a unique id, a file inside the root, a find, a replace or covers, or
// a find text that does not occur exactly once, counted overlapping) is refused (exit 2) before anything is planted, and so is
// a red baseline: the command must pass once on the unplanted tree. Each defect is planted alone; the test command runs with
// the timeout, which kills its whole process group, and the defect is caught only when judge() of redlog.mjs sees an assertion
// fail. The file is copied aside before each plant, put back after each run and checked by its blob; a crashed runner leaves
// the copy behind and the next start puts it back. Exit 1 when any defect survived. SIGINT or SIGTERM stops the test's process
// group, puts the file back and exits 130 or 143, with no evidence written.
import { execFileSync, spawn } from "node:child_process";
import { closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { judge } from "./redlog.mjs";

const root = process.cwd(), bak = join(root, ".mutate-backup");
const blob = (file) => execFileSync("git", ["hash-object", "--", file], { cwd: root, encoding: "utf8" }).trim();
const fail = (msg) => { console.error(msg); process.exit(2); };
// Each entry of the backup folder is named after its file's path, encoded.
const putBack = () => { for (const n of existsSync(bak) ? readdirSync(bak) : []) copyFileSync(join(bak, n), join(root, decodeURIComponent(n))); };
let child = null, planted = null;  // the test command now running; the planted file and its blob before the plant
// Puts the planted file back and checks it by its blob; the copy is removed only when the file is whole again.
function restore() {
  putBack();
  if (blob(planted.file) !== planted.before) fail(`${planted.file} is not restored; its copy stays in ${bak}`);
  rmSync(bak, { recursive: true }); planted = null;
}
// The test leads its own process group, so Ctrl-C does not reach it: the runner stops it, restores the file and exits as a
// shell would after the signal (128 + its number).
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]]) process.on(signal, () => {
  if (child) try { process.kill(-child.pid, "SIGKILL"); } catch {}
  if (planted) restore();
  if (outDir) rmSync(outDir, { recursive: true, force: true });
  console.error(`stopped by ${signal}; the file is restored and no evidence is written`);
  process.exit(code);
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
  if (!path) fail("usage: node scripts/mutate.mjs <defects.json>");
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

putBack(); rmSync(bak, { recursive: true, force: true });
const list = readList(process.argv[2]);
// The evidence binds what it proves (R21): the list, its blob and the command, and the blob of every file the command names
// and every planted file.
const result = { planted: list.defects.length, caught: 0, survived: [], list: list.file, list_blob: blob(list.file), test: list.test, blobs: {} };
for (const f of list.test.map(inside)) if (f && isFile(f)) result.blobs[f] = blob(f);
// The baseline (R19): the command must pass on the unplanted tree, or every defect would look caught.
const base = await run(list.test, list.timeout_s);
if (base.timedOut || base.code !== 0) fail(`refused: the baseline is red: on the unplanted tree the test command ${base.timedOut ? `timed out after ${list.timeout_s} s` : `exited ${base.code}`}; nothing was planted`);
for (const d of list.defects) {
  const path = join(root, d.file), before = blob(d.file);
  mkdirSync(bak); copyFileSync(path, join(bak, encodeURIComponent(d.file))); planted = { file: d.file, before };
  const was = readFileSync(path, "utf8"), at = was.indexOf(d.find);
  writeFileSync(path, was.slice(0, at) + d.replace + was.slice(at + d.find.length));
  const { out, code, timedOut } = await run(list.test, list.timeout_s);
  restore();
  const why = timedOut ? `timed out after ${list.timeout_s} s` : judge(out, code);
  if (why) result.survived.push(d.id); else result.caught++;
  result.blobs[d.file] = before;
  console.error(`${d.id}: ${why ? `survived, ${why}` : "caught"}`);
}
const dir = join(root, "evidence", list.id), json = JSON.stringify(result);
mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "mutations.json"), json); console.log(json);
process.exitCode = result.survived.length ? 1 : 0;
