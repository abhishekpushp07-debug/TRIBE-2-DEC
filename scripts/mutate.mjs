// P001-A.GP R17 (D-173): the one planted-defect runner. Run it from the repository root:
//   node scripts/mutate.mjs <defects.json>   → evidence/<id>/mutations.json, printed as one JSON line
// The list is { id, test: [command…], timeout_s, defects: [{ id, file, find, replace, covers }] }; a find text that does not
// occur exactly once refuses the whole list (exit 2) before anything is planted. Each defect is planted alone; the test command
// runs with the timeout, which kills its whole process group, and the defect is caught only when judge() of redlog.mjs sees an
// assertion fail. The file is copied aside before each plant, put back after each run and checked by its blob; a crashed
// runner leaves the copy behind and the next start puts it back. Exit 1 when any defect survived. SIGINT or SIGTERM stops the
// test's process group, puts the file back and exits 130 or 143, with no evidence written.
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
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
  console.error(`stopped by ${signal}; the file is restored and no evidence is written`);
  process.exit(code);
});
// The command leads its own process group (detached), so a timeout kills it and every process it started.
function run(command, timeout_s) {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;  // a nested node --test must report on its own
  return new Promise((resolve) => {
    const c = child = spawn(command[0], command.slice(1), { cwd: root, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "", timedOut = false;  // judged as stdout then stderr, as redlog.mjs does
    c.stdout.setEncoding("utf8").on("data", (b) => { out += b; }); c.stderr.setEncoding("utf8").on("data", (b) => { err += b; });
    c.on("error", (e) => { err += e; });
    const t = setTimeout(() => { timedOut = true; try { process.kill(-c.pid, "SIGKILL"); } catch {} }, timeout_s * 1000);
    c.on("close", (code) => { child = null; clearTimeout(t); resolve({ out: out + err, code, timedOut }); });
  });
}

putBack(); rmSync(bak, { recursive: true, force: true });
const list = process.argv[2] && JSON.parse(readFileSync(process.argv[2], "utf8"));
if (!list?.id || !list.test?.length || !(list.timeout_s > 0) || !list.defects?.length) fail("usage: node scripts/mutate.mjs <defects.json> (with id, test, timeout_s and defects)");
for (const d of list.defects) {
  const n = d.find && existsSync(join(root, d.file)) ? readFileSync(join(root, d.file), "utf8").split(d.find).length - 1 : 0;
  if (n !== 1) fail(`refused: defect ${d.id}: its find text occurs ${n} times in ${d.file}, not once`);
}
const result = { planted: list.defects.length, caught: 0, survived: [], blobs: {} };
for (const d of list.defects) {
  const path = join(root, d.file), before = blob(d.file);
  mkdirSync(bak); copyFileSync(path, join(bak, encodeURIComponent(d.file))); planted = { file: d.file, before };
  writeFileSync(path, readFileSync(path, "utf8").split(d.find).join(d.replace));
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
