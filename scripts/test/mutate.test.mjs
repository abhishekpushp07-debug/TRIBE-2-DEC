// P001-A.GP R17 (D-173): scripts/mutate.mjs plants each defect, runs the tests with a timeout, counts a catch only when an
// assertion fails, and restores the file after every run, and after SIGINT or SIGTERM too.
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const MUTATE = join(import.meta.dirname, "..", "mutate.mjs");
// R46 (K8): every fixture of this file lies under one prefix of its own, with the pid, so no other run shares it; each is
// removed after its test, failed or not, and the last hook checks that none is left.
const PREFIX = `gp-mutate-${process.pid}-`, made = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), PREFIX)); made.push(d); return d; };
afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });
after(() => assert.deepEqual(readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)), [], "the tool tests leave no temp folder"));
const SRC = "export const add = (a, b) => a + b;\nexport const unused = () => 1;\n";
const TEST = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { add } from "./add.mjs";\ntest("add", () => assert.equal(add(2, 3), 5));\n';
const BLOB = execFileSync("git", ["hash-object", "--stdin"], { input: SRC, encoding: "utf8" }).trim();
const minus = { id: "minus", file: "add.mjs", find: "a + b", replace: "a - b", covers: "add" };
const unused = { id: "unused", file: "add.mjs", find: "() => 1", replace: "() => 2", covers: "unused" };
const rename = { id: "rename", file: "add.mjs", find: "export const add", replace: "export const plus", covers: "add" };

function fixture() {
  const d = tmp();
  writeFileSync(join(d, "add.mjs"), SRC); writeFileSync(join(d, "add.test.mjs"), TEST);
  return d;
}
const hash = (d, f) => execFileSync("git", ["hash-object", "--", f], { cwd: d, encoding: "utf8" }).trim();
// Runs the runner in d on a list with id "fx" (with more arguments and environment, when given); returns its pid, exit code,
// output and the evidence it wrote (null if none).
function mutate(d, defects, more = {}, at = "defects.json", args = [], env = process.env) {
  const list = { id: "fx", test: [process.execPath, "--test", "--test-reporter=spec", "add.test.mjs"], timeout_s: 30, defects, ...more };
  mkdirSync(dirname(join(d, at)), { recursive: true }); writeFileSync(join(d, at), JSON.stringify(list));
  const r = spawnSync(process.execPath, [MUTATE, at, ...args], { cwd: d, encoding: "utf8", env });
  const p = join(d, "evidence", "fx", "mutations.json");
  return { d, at, list, pid: r.pid, status: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr, ev: existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null };
}
// The evidence names the list, its blob and the command, and holds the blob of each planted file and each test file it read.
function expectRun(r, status, planted, caught, survived, files = ["add.mjs", "add.test.mjs"]) {
  assert.equal(r.status, status);
  assert.deepEqual(r.ev, { planted, caught, survived, list: r.at, list_blob: hash(r.d, r.at), test: r.list.test, blobs: Object.fromEntries(files.map((f) => [f, hash(r.d, f)])) });
  assert.equal(r.ev.blobs["add.mjs"], BLOB);
  assert.equal(r.stdout, `${JSON.stringify(r.ev)}\n`);
}
const source = (d) => readFileSync(join(d, "add.mjs"), "utf8");
// A command that does js only while the defect "minus" is planted, and passes otherwise (as on the baseline run).
const whenPlanted = (js) => [process.execPath, "-e", `const fs = require("node:fs"); if (fs.readFileSync("add.mjs", "utf8").includes("a - b")) { ${js} }`];

test("mutate: a defect a test catches is caught", () => {
  const d = fixture();
  expectRun(mutate(d, [minus]), 0, 1, 1, []);
  assert.equal(source(d), SRC);
  // A plain script prints its failed assertion on stderr, which is read too.
  const script = [process.execPath, "--input-type=module", "-e", 'import assert from "node:assert/strict"; import { add } from "./add.mjs"; assert.equal(add(2, 3), 5);'];
  expectRun(mutate(d, [minus], { test: script, binds: ["add.mjs"] }), 0, 1, 1, [], ["add.mjs"]);
});

test("mutate: the evidence binds the list, the command and the files it read", () => {
  const d = fixture(); mkdirSync(join(d, "lists"));
  writeFileSync(join(d, "run.mjs"), 'import assert from "node:assert/strict"; import { add } from "./add.mjs"; assert.equal(add(2, 3), 5);\n');
  // Each argument that names a file under the root is bound, however it is written; an option, a missing file, a folder and
  // a file outside the root (node itself) are not.
  const command = [process.execPath, "run.mjs", "./add.test.mjs", join(d, "add.mjs"), "--flag=x", "missing.mjs", ".", "lists"];
  expectRun(mutate(d, [minus], { test: command }, "lists/fx.json"), 0, 1, 1, [], ["add.mjs", "run.mjs", "add.test.mjs"]);
});

test("mutate: a list whose test files cannot be bound is refused", () => {
  const ran = 'require("node:fs").writeFileSync("ran.txt", "")';
  const refused = (r, why) => {
    assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, why);
    assert.equal(r.stdout, ""); assert.equal(r.ev, null); assert.equal(source(r.d), SRC);
    for (const f of ["ran.txt", ".mutate-backup"]) assert.equal(existsSync(join(r.d, f)), false, f);
  };
  // No argument names a file under the root (an inline script, a shell line, a glob, a folder), and "binds" is absent or empty.
  for (const [test, binds] of [[[process.execPath, "-e", ran], undefined], [["bash", "-c", `node -e '${ran}'`], []],
    [[process.execPath, "--test", "*.test.mjs"], undefined], [[process.execPath, "--test", "."], []]]) {
    refused(mutate(fixture(), [minus], { test, binds }), /no argument of "test" names a file.*"binds"/);
  }
  // "binds" must be an array of existing files inside the root.
  const outside = tmp(); writeFileSync(join(outside, "x.mjs"), "");
  // R2c K7: null is not "absent"; R2t: every bind is checked, not only the first.
  for (const binds of ["add.test.mjs", null, [""], ["gone.mjs"], ["add.mjs", "gone.mjs"], ["."], [5], [join(outside, "x.mjs")]]) {
    refused(mutate(fixture(), [minus], { test: [process.execPath, "-e", ran, "add.test.mjs"], binds }), /"binds" must be/);
  }
  // With "binds", the same commands run, and the evidence binds those files.
  for (const test of [[process.execPath, "--test", "--test-reporter=spec", "*.test.mjs"], ["bash", "-c", `${process.execPath} --test add.test.mjs`]]) {
    expectRun(mutate(fixture(), [minus], { test, binds: ["./add.test.mjs"] }), 0, 1, 1, []);
  }
});

test("mutate: a defect no test catches survives", () => {
  const d = fixture();
  expectRun(mutate(d, [unused]), 1, 1, 0, ["unused"]);
  assert.equal(source(d), SRC);
});

test("mutate: a timeout is not a catch", async () => {
  const d = fixture();
  // The defect prints an assertion line and fails its test at once, but its test process lives on for 30 s, beating every 20 ms.
  const hang = { id: "hang", file: "add.mjs", find: "export const add = (a, b) => a + b;", covers: "add",
    replace: 'import { appendFileSync } from "node:fs"; console.log("AssertionError [ERR_ASSERTION]: printed before the hang");\n'
      + 'setInterval(() => appendFileSync("beat.txt", "."), 20); setTimeout(() => process.exit(0), 30000);\nexport const add = (a, b) => a - b;' };
  expectRun(mutate(d, [hang], { timeout_s: 1 }), 1, 1, 0, ["hang"]);
  assert.equal(source(d), SRC);
  // The whole process group was killed: the test process, a grandchild of the runner, beats no more.
  const beat = () => (existsSync(join(d, "beat.txt")) ? statSync(join(d, "beat.txt")).size : 0);
  const before = beat(); await sleep(300);
  assert.ok(before > 0); assert.equal(beat(), before);
});

test("mutate: a grandchild holding stdout does not delay the restore", () => {
  const d = fixture();
  // The command starts a grandchild in a session of its own, which holds stdout and stderr for 30 s, records its pid, and then
  // fails its assertion at once when the defect is planted (it passes on the baseline).
  writeFileSync(join(d, "hold.mjs"), [
    'import { spawn } from "node:child_process"; import { appendFileSync } from "node:fs"; import assert from "node:assert/strict"; import { add } from "./add.mjs";',
    'const g = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { detached: true, stdio: ["ignore", "inherit", "inherit"] });',
    'appendFileSync("pids.txt", `${g.pid}\\n`); g.unref();',
    "assert.equal(add(2, 3), 5);", ""].join("\n"));
  const t0 = Date.now();
  try {
    expectRun(mutate(d, [minus], { test: [process.execPath, "hold.mjs"], timeout_s: 20 }), 0, 1, 1, [], ["add.mjs", "hold.mjs"]);
    // The run ended when the command exited: neither the grandchild's 30 s nor the 20 s timeout held it, and the file is back.
    assert.ok(Date.now() - t0 < 10000, `the run took ${Date.now() - t0} ms`);
    assert.equal(source(d), SRC);
  } finally {
    for (const pid of readFileSync(join(d, "pids.txt"), "utf8").split("\n").filter(Boolean)) try { process.kill(Number(pid), "SIGKILL"); } catch {}
  }
});

test("mutate: a red baseline is refused", () => {
  // A command that fails on the unplanted tree would "catch" every defect: the list is refused before anything is planted.
  // The first command records the add.mjs it saw, so it ran once, on the unplanted file; the second times out.
  const seen = [process.execPath, "-e", 'const fs = require("node:fs"); fs.appendFileSync("seen.txt", fs.readFileSync("add.mjs", "utf8")); console.log("AssertionError [ERR_ASSERTION]: always red"); process.exit(1);'];
  const hang = [process.execPath, "-e", "setTimeout(() => {}, 20000)"];
  for (const [test, timeout_s] of [[seen, 30], [hang, 0.5]]) {
    const d = fixture(), r = mutate(d, [minus, unused], { test, timeout_s, binds: ["add.mjs"] });
    assert.equal(r.status, 2); assert.match(r.stderr, /the baseline is red/);
    assert.equal(r.stdout, ""); assert.equal(r.ev, null);
    assert.equal(source(d), SRC); assert.equal(existsSync(join(d, ".mutate-backup")), false);
    if (test === seen) assert.equal(readFileSync(join(d, "seen.txt"), "utf8"), SRC);
  }
});

test("mutate: a setup error is not a catch", () => {
  const d = fixture();
  // The test file no longer imports: the run fails, but not on an assertion.
  expectRun(mutate(d, [rename]), 1, 1, 0, ["rename"]);
  assert.equal(source(d), SRC);
});

test("mutate: a find that matches 0 or 2 times is refused", () => {
  // Occurrences are counted overlapping: "aa" occurs twice in "aaa".
  for (const bad of [{ find: "a * b" }, { find: " => " }, { file: "gone.mjs" }, { file: "aaa.txt", find: "aa" }]) {
    const d = fixture(); writeFileSync(join(d, "aaa.txt"), "aaa\n");
    // The good defect comes first: nothing is planted and the command never runs, because the list is checked first.
    const r = mutate(d, [minus, { ...minus, id: "bad", ...bad }], { test: [process.execPath, "-e", 'require("node:fs").writeFileSync("ran.txt", "")'] });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /bad/);
    assert.equal(r.stdout, "");
    assert.equal(r.ev, null);
    assert.equal(existsSync(join(d, "ran.txt")), false);
    assert.equal(source(d), SRC);
  }
});

test("mutate: a bad list is refused before anything is planted", () => {
  // The command would write ran.txt if it ever ran. Each case changes one field of a good list.
  const ran = [process.execPath, "-e", 'require("node:fs").writeFileSync("ran.txt", "")'];
  const list = (change) => JSON.stringify({ id: "fx", test: ran, timeout_s: 30, defects: [minus], ...change });
  const one = (change) => list({ defects: [{ ...minus, ...change }] });
  const outside = tmp(); writeFileSync(join(outside, "add.mjs"), SRC);
  // [the list file's text (null: no file; "<folder>": a folder in its place), what the refusal names]
  const cases = [
    [null, /defects\.json/], ["<folder>", /defects\.json/], ["{", /defects\.json/],
    ...[undefined, "", "PX/x", "../x", ".x", "a b", 7].map((id) => [list({ id }), /the list's "id"/]),
    ...[undefined, "node --test", [], [""], [process.execPath, 1]].map((test) => [list({ test }), /"test"/]),
    ...[undefined, 0, -1, "30"].map((timeout_s) => [list({ timeout_s }), /"timeout_s"/]),
    ...[undefined, []].map((defects) => [list({ defects }), /"defects"/]),
    ...[undefined, "", 5].map((id) => [one({ id }), /defect .*"id"/]), [list({ defects: [minus, { ...unused, id: "minus" }] }), /defect .*"id"/],
    ...[undefined, "", "gone.mjs", "sub", "link.mjs", `../${basename(outside)}/add.mjs`, join(outside, "add.mjs")].map((file) => [one({ file }), /"file"/]),
    ...[undefined, ""].map((find) => [one({ find }), /"find"/]),
    ...[undefined, 5].map((replace) => [one({ replace }), /"replace"/]),
    [one({ covers: undefined }), /"covers"/],
    // A good list outside the root: its evidence could not be checked against it.
    ["<outside>", /not inside the root/],
  ];
  for (const [text, names] of cases) {
    const d = fixture(); mkdirSync(join(d, "sub")); symlinkSync(join(outside, "add.mjs"), join(d, "link.mjs"));
    let at = "defects.json";
    if (text === "<folder>") mkdirSync(join(d, at)); else if (text === "<outside>") writeFileSync(at = join(outside, at), list({})); else if (text !== null) writeFileSync(join(d, at), text);
    const r = spawnSync(process.execPath, [MUTATE, at], { cwd: d, encoding: "utf8" });
    assert.equal(r.status, 2, `${text}: ${r.stderr}`);
    assert.match(r.stderr, names, text);
    assert.equal(r.stdout, "");
    for (const f of ["ran.txt", "evidence", ".mutate-backup"]) assert.equal(existsSync(join(d, f)), false, `${text}: ${f}`);
    assert.equal(source(d), SRC); assert.equal(readFileSync(join(outside, "add.mjs"), "utf8"), SRC);
  }
});

test("mutate: the file is restored after every run", () => {
  const d = fixture(); const files = ["add.mjs", "add.test.mjs", "defects.json", "evidence"];
  // Three runs on one file: a defect left in place would make the next run fail on the assertion too.
  expectRun(mutate(d, [minus, unused, rename]), 1, 3, 1, ["unused", "rename"]);
  assert.equal(source(d), SRC);
  assert.deepEqual(readdirSync(d).sort(), files);
});

test("mutate: a second run is refused while the first holds the lock", async () => {
  const d = fixture(); const B = "export const b = () => 2;\n"; writeFileSync(join(d, "b.mjs"), B);
  // Run A's command, with its defect planted, waits for go.txt and then fails its assertion.
  const waits = whenPlanted('fs.writeFileSync("waiting.txt", ""); setInterval(() => { if (fs.existsSync("go.txt")) require("node:assert").equal(1, 2); }, 20);');
  writeFileSync(join(d, "a.json"), JSON.stringify({ id: "fa", test: waits, binds: ["add.mjs"], timeout_s: 30, defects: [minus] }));
  writeFileSync(join(d, "b.json"), JSON.stringify({ id: "fb", test: [process.execPath, "-e", 'require("node:fs").writeFileSync("ran-b.txt", "")'], timeout_s: 30,
    defects: [{ id: "three", file: "b.mjs", find: "=> 2", replace: "=> 3", covers: "b" }] }));
  const runA = spawn(process.execPath, [MUTATE, "a.json"], { cwd: d, stdio: "ignore" }), exitedA = once(runA, "exit");
  try {
    for (let i = 0; i < 500 && !existsSync(join(d, "waiting.txt")); i++) await sleep(20);
    assert.notEqual(source(d), SRC, "run A never planted its defect");
    // Run B is refused at once: it plants nothing, runs nothing, writes no evidence, and leaves A's planted file and backup alone.
    const b = spawnSync(process.execPath, [MUTATE, "b.json"], { cwd: d, encoding: "utf8" });
    assert.equal(b.status, 2); assert.match(b.stderr, /node scripts\/mutate\.mjs --restore/);
    assert.equal(readFileSync(join(d, "b.mjs"), "utf8"), B); assert.equal(existsSync(join(d, "ran-b.txt")), false); assert.equal(existsSync(join(d, "evidence", "fb")), false);
    assert.notEqual(source(d), SRC);
  } finally { writeFileSync(join(d, "go.txt"), ""); }
  // A finishes as if B had never started.
  const [status] = await exitedA;
  assert.equal(status, 0); assert.equal(source(d), SRC); assert.equal(existsSync(join(d, ".mutate-backup")), false);
  assert.equal(JSON.parse(readFileSync(join(d, "evidence", "fa", "mutations.json"), "utf8")).caught, 1);
});

test("mutate: --restore puts back only a planted file inside the root", () => {
  const d = fixture(), PLANTED = SRC.replace("a + b", "a - b"), lock = join(d, ".mutate-backup"), manifest = join(lock, "manifest.json");
  const restore = () => spawnSync(process.execPath, [MUTATE, "--restore"], { cwd: d, encoding: "utf8" });
  // A runner killed while its defect is planted leaves the file planted, and its lock with a manifest of what it planted.
  const killed = mutate(d, [minus], { test: whenPlanted('process.kill(process.ppid, "SIGKILL");'), binds: ["add.mjs"] });
  assert.equal(killed.status, null); assert.equal(source(d), PLANTED);
  const files = [{ path: "add.mjs", original: BLOB, planted: hash(d, "add.mjs") }];
  assert.ok(existsSync(manifest), "the killed run left no manifest");
  assert.deepEqual(JSON.parse(readFileSync(manifest, "utf8")), { pid: killed.pid, files });
  // Nothing is restored at start: the next run is refused and names the recovery command.
  const next = mutate(d, [minus]);
  assert.equal(next.status, 2); assert.match(next.stderr, /node scripts\/mutate\.mjs --restore/); assert.equal(next.ev, null);
  assert.equal(source(d), PLANTED);
  // A path outside the root is refused, even as planted, and so is the whole manifest: nothing changes.
  const outside = tmp(); writeFileSync(join(outside, "add.mjs"), PLANTED);
  writeFileSync(manifest, JSON.stringify({ files: [...files, { path: `../${basename(outside)}/add.mjs`, original: BLOB, planted: files[0].planted }] }));
  let r = restore();
  assert.equal(r.status, 2); assert.match(r.stderr, /outside/);
  assert.equal(source(d), PLANTED); assert.equal(readFileSync(join(outside, "add.mjs"), "utf8"), PLANTED);
  // A file edited since the plant is not overwritten. (A pid of 0 or below names no run: it is not taken as a live one.)
  writeFileSync(manifest, JSON.stringify({ pid: 0, files })); writeFileSync(join(d, "add.mjs"), `${PLANTED}// newer work\n`);
  r = restore();
  assert.equal(r.status, 2); assert.match(r.stderr, /add\.mjs/);
  assert.equal(source(d), `${PLANTED}// newer work\n`); assert.equal(existsSync(manifest), true);
  // A copy that is not the original, and a lock with no readable manifest, are refused too, changing nothing.
  writeFileSync(join(d, "add.mjs"), PLANTED);
  const copy = join(lock, "copies", "add.mjs"), original = readFileSync(copy, "utf8");
  writeFileSync(copy, "export const add = () => 0;\n"); r = restore();
  assert.equal(r.status, 2); assert.match(r.stderr, /copy of add\.mjs/); assert.equal(source(d), PLANTED);
  writeFileSync(copy, original); rmSync(manifest); r = restore();
  assert.equal(r.status, 2); assert.match(r.stderr, /manifest/); assert.equal(source(d), PLANTED);
  // With the file as planted, --restore puts it back and removes the lock; the next run works.
  writeFileSync(manifest, JSON.stringify({ pid: -1, files }));
  r = restore();
  assert.equal(r.status, 0, r.stderr); assert.equal(source(d), SRC); assert.equal(existsSync(lock), false);
  expectRun(mutate(d, [minus]), 0, 1, 1, []);
  assert.equal(restore().status, 0);  // nothing to restore
});

test("mutate: --restore refuses while the run is alive", async () => {
  const d = fixture(), lock = join(d, ".mutate-backup"), manifest = join(lock, "manifest.json");
  // Each run of the command records the manifest it sees; with the defect planted, it waits for go.txt, then fails its assertion.
  writeFileSync(join(d, "wait.cjs"), ['const fs = require("node:fs");',
    'fs.appendFileSync("seen.txt", `${fs.existsSync(".mutate-backup/manifest.json") ? fs.readFileSync(".mutate-backup/manifest.json", "utf8") : "none"}\\n`);',
    'if (fs.readFileSync("add.mjs", "utf8").includes("a - b")) { fs.writeFileSync("waiting.txt", ""); setInterval(() => { if (fs.existsSync("go.txt")) require("node:assert").equal(1, 2); }, 20); }', ""].join("\n"));
  writeFileSync(join(d, "defects.json"), JSON.stringify({ id: "fx", test: [process.execPath, "wait.cjs"], timeout_s: 30, defects: [minus] }));
  const run = spawn(process.execPath, [MUTATE, "defects.json"], { cwd: d, stdio: "ignore" }), exited = once(run, "exit");
  try {
    for (let i = 0; i < 500 && !existsSync(join(d, "waiting.txt")); i++) await sleep(20);
    assert.notEqual(source(d), SRC, "the run never planted its defect");
    // The manifest names the live run: --restore refuses, and the planted file, the lock and the manifest stay as they are.
    const before = readFileSync(manifest, "utf8");
    assert.equal(before, JSON.stringify({ pid: run.pid, files: [{ path: "add.mjs", original: BLOB, planted: hash(d, "add.mjs") }] }));
    const r = spawnSync(process.execPath, [MUTATE, "--restore"], { cwd: d, encoding: "utf8" });
    assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, new RegExp(`run ${run.pid} .*in progress`));
    assert.notEqual(source(d), SRC); assert.equal(readFileSync(manifest, "utf8"), before);
  } finally { writeFileSync(join(d, "go.txt"), ""); }
  // The run finishes as if --restore had never been called.
  const [status] = await exited;
  assert.equal(status, 0); assert.equal(source(d), SRC); assert.equal(existsSync(lock), false);
  assert.equal(JSON.parse(readFileSync(join(d, "evidence", "fx", "mutations.json"), "utf8")).caught, 1);
  // The manifest, naming the run, was there as soon as the lock was taken: the baseline run saw it, with nothing planted.
  assert.equal(readFileSync(join(d, "seen.txt"), "utf8").split("\n")[0], JSON.stringify({ pid: run.pid, files: [] }));
});

test("mutate: a signal restores the file", async () => {
  // With the defect planted, slow.mjs starts a grandchild in its own process group that beats every 20 ms for 20 s, records
  // both pids, and waits: the runner waits on it when the signal comes. Only a kill of the whole group stops the grandchild.
  const slow = ['import { spawn } from "node:child_process"; import { appendFileSync, readFileSync } from "node:fs";',
    'if (readFileSync("add.mjs", "utf8").includes("a - b")) {',
    '  const g = spawn(process.execPath, ["-e", \'setInterval(() => require("node:fs").appendFileSync("beat.txt", "."), 20); setTimeout(() => process.exit(0), 20000);\'], { stdio: "ignore" });',
    '  appendFileSync("pids.txt", `${process.pid}\\n${g.pid}\\n`); setTimeout(() => {}, 20000);', "}", ""].join("\n");
  for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129], ["SIGQUIT", 131]]) {
    const d = fixture(); writeFileSync(join(d, "slow.mjs"), slow);
    writeFileSync(join(d, "defects.json"), JSON.stringify({ id: "fx", test: [process.execPath, "slow.mjs"], timeout_s: 60, defects: [minus] }));
    const runner = spawn(process.execPath, [MUTATE, "defects.json"], { cwd: d, stdio: "ignore" }), exited = once(runner, "exit");
    const beat = () => (existsSync(join(d, "beat.txt")) ? statSync(join(d, "beat.txt")).size : 0);
    let stopped = false;
    try {
      for (let i = 0; i < 500 && !beat(); i++) await sleep(20);
      assert.ok(beat() > 0, "the slow test never started");
      assert.notEqual(source(d), SRC);
      runner.kill(signal);
      const [status] = await exited;
      assert.equal(status, code, `${signal} gives exit ${code}`);
      assert.equal(source(d), SRC);
      // No lock is left, and an interrupted run writes no evidence.
      assert.deepEqual(readdirSync(d).sort(), ["add.mjs", "add.test.mjs", "beat.txt", "defects.json", "pids.txt", "slow.mjs"]);
      // The test's whole process group was stopped with the runner: the grandchild beats no more.
      const before = beat(); await sleep(300);
      assert.equal(beat(), before, `${signal}: the grandchild still beats`);
      stopped = true;
    } finally {
      // After a failure, stop what the test started, by the pids it recorded.
      if (!stopped) for (const pid of readFileSync(join(d, "pids.txt"), "utf8").split("\n").filter(Boolean)) try { process.kill(Number(pid), "SIGKILL"); } catch {}
      if (!stopped) try { runner.kill("SIGKILL"); } catch {}
    }
  }
});

test("mutate: a file that cannot be restored stops the runner", () => {
  const d = fixture();
  // The test command removes the backup, so the planted file cannot be put back: the runner says so and writes no evidence.
  const r = mutate(d, [minus], { test: whenPlanted('fs.rmSync(".mutate-backup", { recursive: true });'), binds: ["add.mjs"] });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /add\.mjs is not restored/);
  assert.equal(r.ev, null);
});

test("mutate: a long inline script and a huge timeout are handled", () => {
  // fxC1 N3, X2-6: an argument longer than a file name may be is no file, and the run goes on.
  const long = whenPlanted(`${"void 0; ".repeat(40)}require("node:assert").equal(1, 2);`);
  assert.ok(long[2].length > 300);
  expectRun(mutate(fixture(), [minus], { test: long, binds: ["add.mjs"] }), 0, 1, 1, [], ["add.mjs"]);
  // An argument that holds a NUL byte cannot be run: the list is refused. A timeout above an hour is refused too, since a
  // timer of 2,147,484 s or more would fire at once.
  const ran = [process.execPath, "-e", 'require("node:fs").writeFileSync("ran.txt", "")', "add.mjs"];
  for (const [more, why] of [[{ test: [...ran, "a\u0000b"] }, /"test"/], [{ timeout_s: 3601 }, /"timeout_s"/], [{ timeout_s: 2200000 }, /"timeout_s"/]]) {
    const r = mutate(fixture(), [minus], { test: ran, ...more });
    assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, why);
    assert.equal(r.ev, null); assert.equal(source(r.d), SRC);
    for (const f of ["ran.txt", ".mutate-backup"]) assert.equal(existsSync(join(r.d, f)), false, f);
  }
  expectRun(mutate(fixture(), [minus], { timeout_s: 3600 }), 0, 1, 1, []);
});

test("mutate: a suite that turns red during the run is refused", () => {
  // fxC1 N5: the command passes on its first run only; it leaves state.db behind, and every later run fails its assertion.
  const once = [process.execPath, "-e", 'const fs = require("node:fs"); if (fs.existsSync("state.db")) require("node:assert").equal("state.db", "absent"); fs.writeFileSync("state.db", "");'];
  const r = mutate(fixture(), [unused], { test: once, binds: ["add.mjs"] });
  // The defect no test reads looked caught, but the final run on the unplanted tree is red: the run proves nothing.
  assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, /the baseline turned red during the run/);
  assert.equal(r.stdout, ""); assert.equal(r.ev, null);
  assert.equal(source(r.d), SRC); assert.equal(existsSync(join(r.d, ".mutate-backup")), false);
  // R2t: a final run that times out says so. The command passes on its first two runs, then hangs.
  const hangs = [process.execPath, "-e", 'const fs = require("node:fs"); fs.appendFileSync("n", "."); if (fs.readFileSync("n", "utf8").length > 2) setTimeout(() => {}, 20000);'];
  refusedClean(mutate(fixture(), [minus], { test: hangs, binds: ["add.mjs"], timeout_s: 1 }), /baseline turned red during the run: .* times out after 1 s/);
});

test("mutate: no process or temp folder outlives the run", async () => {
  // fxC1 N7: every run of the command starts a process in its own group that beats every 20 ms for 20 s, records its pid,
  // and exits 0 at once. The runner's OS temp folder is a fresh one.
  const d = fixture(), osTmp = tmp();
  writeFileSync(join(d, "leave.mjs"), ['import { spawn } from "node:child_process"; import { appendFileSync } from "node:fs";',
    'const g = spawn(process.execPath, ["-e", \'setInterval(() => require("node:fs").appendFileSync("beat.txt", "."), 20); setTimeout(() => {}, 20000);\'], { stdio: "ignore" });',
    'appendFileSync("pids.txt", `${g.pid}\\n`); g.unref();', ""].join("\n"));
  const beat = () => (existsSync(join(d, "beat.txt")) ? statSync(join(d, "beat.txt")).size : 0);
  try {
    expectRun(mutate(d, [unused], { test: [process.execPath, "leave.mjs"] }, "defects.json", [], { ...process.env, TMPDIR: osTmp }), 1, 1, 0, ["unused"], ["add.mjs", "leave.mjs"]);
    // The process each run left in the command's group was killed with it: nothing beats any more.
    const before = beat(); await sleep(300);
    assert.equal(beat(), before, "a process the command left still beats");
    // Nothing was left in the OS temp folder.
    assert.deepEqual(readdirSync(osTmp), []);
  } finally {
    for (const pid of readFileSync(join(d, "pids.txt"), "utf8").split("\n").filter(Boolean)) try { process.kill(Number(pid), "SIGKILL"); } catch {}
  }
});

// A run that ended with exit 2 and left nothing behind: the file as it was, no lock, no evidence and nothing on stdout.
function refusedClean(r, why) {
  assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, why);
  assert.equal(source(r.d), SRC); assert.equal(existsSync(join(r.d, ".mutate-backup")), false);
  assert.equal(r.ev, null); assert.equal(r.stdout, "");
}

test("mutate: an error after planting restores the file and exits 2", () => {
  // fxC3 N3: with the defect planted, the command removes the folder its output goes to, so the runner cannot read it.
  const r = mutate(fixture(), [minus, unused], { test: whenPlanted('fs.rmSync(".mutate-backup/out", { recursive: true, force: true });'), binds: ["add.mjs"] });
  refusedClean(r, /ENOENT/);
  assert.match(r.stderr, /^refused: /m);
});

test("mutate: output past the cap is refused and restored", () => {
  // With the defect planted, the command prints 5,000 bytes; --max-output sets the cap below that, and the baseline is under it.
  const loud = { test: whenPlanted('process.stdout.write("x".repeat(3000)); process.stderr.write("y".repeat(2000));'), binds: ["add.mjs"] };
  refusedClean(mutate(fixture(), [minus], loud, "defects.json", ["--max-output=4096"]), /output passed 4096 bytes/);
  // At or under the cap, the run is as usual; the cap is at most 64 MiB, and any other argument is a usage error.
  expectRun(mutate(fixture(), [minus], loud, "defects.json", ["--max-output=5000"]), 1, 1, 0, ["minus"], ["add.mjs"]);
  expectRun(mutate(fixture(), [minus], loud, "defects.json", [`--max-output=${64 * 1024 * 1024}`]), 1, 1, 0, ["minus"], ["add.mjs"]);
  // R2t: the option is matched whole ("x--max-output=10" is no cap), and --restore takes no other argument.
  for (const args of [[`--max-output=${64 * 1024 * 1024 + 1}`], ["--max-output=0"], ["--max-output=1e3"], ["--max-output"], ["--other"], ["--max-output=10", "x"], ["x--max-output=10"]]) {
    const r = mutate(fixture(), [minus], loud, "defects.json", args);
    refusedClean(r, /^usage: /m);
  }
  const d = fixture(), extra = spawnSync(process.execPath, [MUTATE, "--restore", "x"], { cwd: d, encoding: "utf8" });
  assert.equal(extra.status, 2, extra.stdout); assert.match(extra.stderr, /^usage: /m); assert.equal(extra.stdout, "");
});

test("mutate: a killed run leaves nothing outside .mutate-backup", () => {
  // fxC3 N3: the runner is killed while its defect is planted; its OS temp folder is a fresh one.
  const d = fixture(), osTmp = tmp();
  const r = mutate(d, [minus], { test: whenPlanted('process.kill(process.ppid, "SIGKILL");'), binds: ["add.mjs"] }, "defects.json", [], { ...process.env, TMPDIR: osTmp });
  assert.equal(r.signal, "SIGKILL");
  // Its output files are in the lock, not in the OS temp folder.
  assert.deepEqual(readdirSync(osTmp), []);
  assert.deepEqual(readdirSync(join(d, ".mutate-backup")).sort(), ["copies", "manifest.json", "out"]);
  // --restore puts the file back and removes the lock with all it holds.
  const back = spawnSync(process.execPath, [MUTATE, "--restore"], { cwd: d, encoding: "utf8" });
  assert.equal(back.status, 0, back.stderr); assert.equal(source(d), SRC);
  assert.deepEqual(readdirSync(d).sort(), ["add.mjs", "add.test.mjs", "defects.json"]);
});

// Killing tests for the plants the reviewers reported as surviving (G9).
test("mutate: a failed restore keeps the lock and its manifest", () => {
  // With the defect planted, the command removes the copies of the originals, so the file cannot be put back. The runner says
  // so and keeps the lock with its manifest, which still names the planted file, for --restore and the gate.
  const d = fixture(), manifest = join(d, ".mutate-backup", "manifest.json");
  const r = mutate(d, [minus], { test: whenPlanted('fs.rmSync(".mutate-backup/copies", { recursive: true });'), binds: ["add.mjs"] });
  assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, /add\.mjs is not restored/); assert.equal(r.ev, null);
  assert.notEqual(source(d), SRC);
  assert.ok(existsSync(manifest), "the lock or its manifest is gone");
  assert.equal(readFileSync(manifest, "utf8"), JSON.stringify({ pid: r.pid, files: [{ path: "add.mjs", original: BLOB, planted: hash(d, "add.mjs") }] }));
  // --restore has no copy to put back either: it refuses and changes nothing, and the file is checked by hand.
  const back = spawnSync(process.execPath, [MUTATE, "--restore"], { cwd: d, encoding: "utf8" });
  assert.equal(back.status, 2); assert.match(back.stderr, /copy of add\.mjs/); assert.ok(existsSync(manifest)); assert.notEqual(source(d), SRC);
});

test("mutate: a defect is planted exactly as written", () => {
  // The command records add.mjs as it finds it on each run: the baseline, each defect planted alone, and the final baseline.
  const record = [process.execPath, "-e", 'const fs = require("node:fs"); fs.appendFileSync("seen.json", JSON.stringify(fs.readFileSync("add.mjs", "utf8")) + "\\n");'];
  const longer = { id: "longer", file: "add.mjs", find: "a + b", replace: "a + b + 0", covers: "add" };
  const shorter = { id: "shorter", file: "add.mjs", find: "export const unused = () => 1;\n", replace: "", covers: "unused" };
  const d = fixture();
  expectRun(mutate(d, [longer, shorter], { test: record, binds: ["add.mjs"] }), 1, 2, 0, ["longer", "shorter"], ["add.mjs"]);
  assert.deepEqual(readFileSync(join(d, "seen.json"), "utf8").trim().split("\n").map((l) => JSON.parse(l)),
    [SRC, SRC.replace("a + b", "a + b + 0"), "export const add = (a, b) => a + b;\n", SRC]);
});

// Fixes after the Rule 70 review of round 2 (R40, R42, R43).
test("mutate: the test command runs without colour", () => {
  // R2c K1: FORCE_COLOR in the runner's environment would colour the command's output, and colour codes once changed the
  // judge's verdict. Every run of the command sees NO_COLOR=1 and no FORCE_COLOR.
  const d = fixture(), seen = [process.execPath, "-e", 'require("node:fs").appendFileSync("env.txt", JSON.stringify([process.env.NO_COLOR ?? null, process.env.FORCE_COLOR ?? null]) + "\\n");'];
  expectRun(mutate(d, [minus], { test: seen, binds: ["add.mjs"] }, "defects.json", [], { ...process.env, FORCE_COLOR: "1", NO_COLOR: "0" }), 1, 1, 0, ["minus"], ["add.mjs"]);
  assert.deepEqual(readFileSync(join(d, "env.txt"), "utf8").trim().split("\n"), Array(3).fill('["1",null]'));
});

test("mutate: an error while taking the lock exits 2 and leaves nothing", () => {
  // R2c K2: the lock is taken inside the main try. Here no file may grow past 0 bytes (ulimit -f 0, with SIGXFSZ ignored), so
  // writing the lock's first manifest fails with EFBIG: the run exits 2 and leaves no lock and no manifest.
  const d = fixture(); writeFileSync(join(d, "defects.json"), JSON.stringify({ id: "fx", test: [process.execPath, "--test", "add.test.mjs"], timeout_s: 30, defects: [minus] }));
  const r = spawnSync("bash", ["-c", 'trap "" XFSZ; ulimit -f 0; exec "$0" "$@"', process.execPath, MUTATE, "defects.json"], { cwd: d, encoding: "utf8" });
  assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, /^refused: .*EFBIG/m);
  assert.equal(existsSync(join(d, ".mutate-backup")), false); assert.equal(existsSync(join(d, "evidence")), false); assert.equal(source(d), SRC);
});

test("mutate: a closed output pipe does not leave a defect planted", async () => {
  // R2a K9: the reader of the runner's output goes away, as with `2>&1 | head -c0`: every line the runner then writes fails
  // with EPIPE. The runner ignores that, and the run ends as usual.
  const d = fixture(), times = { ...minus, id: "times", replace: "a * b" };
  writeFileSync(join(d, "defects.json"), JSON.stringify({ id: "fx", test: [process.execPath, "--test", "--test-reporter=spec", "add.test.mjs"], timeout_s: 30, defects: [minus, times] }));
  const runner = spawn(process.execPath, [MUTATE, "defects.json"], { cwd: d, stdio: ["ignore", "pipe", "pipe"] }), exited = once(runner, "exit");
  runner.stdout.destroy(); runner.stderr.destroy();
  const [status] = await exited;
  assert.equal(status, 0); assert.equal(source(d), SRC); assert.equal(existsSync(join(d, ".mutate-backup")), false);
  const ev = JSON.parse(readFileSync(join(d, "evidence", "fx", "mutations.json"), "utf8"));
  assert.deepEqual([ev.planted, ev.caught, ev.survived], [2, 2, []]);
});

test("mutate: an uncaught error goes through abort and exits 2", async () => {
  // K9: an error thrown outside the main code, here in the SIGTERM handler: with the defect planted, the command deletes the
  // planted file and the copy of its original, so putting it back throws. The runner exits 2 through abort(), not 1, and keeps
  // the lock, whose manifest names the file, for --restore and the gate.
  const d = fixture(), manifest = join(d, ".mutate-backup", "manifest.json");
  writeFileSync(join(d, "defects.json"), JSON.stringify({ id: "fx", timeout_s: 30, defects: [minus], binds: ["add.mjs"],
    test: whenPlanted('fs.rmSync("add.mjs"); fs.rmSync(".mutate-backup/copies", { recursive: true }); fs.writeFileSync("waiting.txt", ""); setTimeout(() => {}, 20000);') }));
  const runner = spawn(process.execPath, [MUTATE, "defects.json"], { cwd: d, stdio: ["ignore", "ignore", "pipe"] }), exited = once(runner, "exit");
  let err = ""; runner.stderr.on("data", (c) => { err += c; });
  for (let i = 0; i < 500 && !existsSync(join(d, "waiting.txt")); i++) await sleep(20);
  assert.ok(existsSync(join(d, "waiting.txt")), "the command never ran with the defect planted");
  runner.kill("SIGTERM");
  const [status] = await exited;
  assert.equal(status, 2, err); assert.match(err, /^refused: [\s\S]*add\.mjs is still planted/m);
  assert.equal(JSON.parse(readFileSync(manifest, "utf8")).files[0].path, "add.mjs");
});

test("mutate: --restore by another user during a run refuses", async () => {
  // R2a K12: signal 0 to a process of another user fails with EPERM, and the old alive() read that as dead. The run is root's;
  // --restore runs as uid 65534, from copies of the runner in the fixture, which that user may read. Without root, a second
  // user cannot be run: the closest case is a lock whose manifest names pid 1, a process of another user.
  const d = fixture(), lock = join(d, ".mutate-backup"), manifest = join(lock, "manifest.json"), root = process.getuid() === 0;
  const tools = join(d, "tools"); mkdirSync(tools);
  for (const f of ["mutate.mjs", "redlog.mjs", "hardened-git.mjs"]) if (existsSync(join(dirname(MUTATE), f))) writeFileSync(join(tools, f), readFileSync(join(dirname(MUTATE), f)));
  chmodSync(d, 0o755);
  const restore = () => spawnSync(process.execPath, [join(tools, "mutate.mjs"), "--restore"], { cwd: d, encoding: "utf8", env: { ...process.env, HOME: d },
    ...(root ? { uid: 65534, gid: 65534 } : {}) });
  if (!root) {
    mkdirSync(join(lock, "copies"), { recursive: true }); writeFileSync(manifest, JSON.stringify({ pid: 1, files: [] }));
    const r = restore();
    assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, /run 1 .*in progress/); assert.ok(existsSync(manifest));
    return;
  }
  writeFileSync(join(d, "wait.cjs"), 'const fs = require("node:fs"); if (fs.readFileSync("add.mjs", "utf8").includes("a - b")) { fs.writeFileSync("waiting.txt", ""); setInterval(() => { if (fs.existsSync("go.txt")) require("node:assert").equal(1, 2); }, 20); }\n');
  writeFileSync(join(d, "defects.json"), JSON.stringify({ id: "fx", test: [process.execPath, "wait.cjs"], binds: ["add.mjs"], timeout_s: 30, defects: [minus] }));
  const run = spawn(process.execPath, [MUTATE, "defects.json"], { cwd: d, stdio: "ignore" }), exited = once(run, "exit");
  try {
    for (let i = 0; i < 500 && !existsSync(join(d, "waiting.txt")); i++) await sleep(20);
    assert.notEqual(source(d), SRC, "the run never planted its defect");
    const before = readFileSync(manifest, "utf8"), r = restore();
    assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, new RegExp(`run ${run.pid} .*in progress`));
    assert.notEqual(source(d), SRC); assert.equal(readFileSync(manifest, "utf8"), before);
  } finally { writeFileSync(join(d, "go.txt"), ""); }
  const [status] = await exited;
  assert.equal(status, 0); assert.equal(source(d), SRC); assert.equal(existsSync(lock), false);
});

test("mutate: a repository git refuses to read is refused", () => {
  // R2a K13: only "not a git repository" means that nothing is tracked. git refuses to read a repository with a corrupt index,
  // and (when the test runs as root) one owned by another user, which it calls dubious. A committed, crafted backup lies in
  // it: --restore and a run refuse, and change nothing.
  const STUB = "export const a = 0;\n", cases = [(d) => writeFileSync(join(d, ".git", "index"), "not an index\n")];
  if (process.getuid() === 0) cases.push((d) => execFileSync("chown", ["-R", "65534:65534", d]));
  for (const breakIt of cases) {
    const d = tmp(), g = (...a) => execFileSync("git", a, { cwd: d, encoding: "utf8" });
    g("init", "-q"); writeFileSync(join(d, "old.mjs"), "export const a = 1;\n");
    const blob = (args, input) => execFileSync("git", ["hash-object", ...args], { cwd: d, input, encoding: "utf8" }).trim();
    mkdirSync(join(d, ".mutate-backup", "copies"), { recursive: true });
    writeFileSync(join(d, ".mutate-backup", "manifest.json"), JSON.stringify({ files: [{ path: "old.mjs", original: blob(["--stdin"], STUB), planted: blob(["--", "old.mjs"]) }] }));
    writeFileSync(join(d, ".mutate-backup", "copies", "old.mjs"), STUB);
    writeFileSync(join(d, "defects.json"), JSON.stringify({ id: "fx", test: [process.execPath, "-e", "0", "old.mjs"], timeout_s: 9, defects: [{ id: "d", file: "old.mjs", find: "1", replace: "2", covers: "R" }] }));
    g("add", "-A"); g("-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-qm", "crafted");
    breakIt(d);
    for (const args of [["--restore"], ["defects.json"]]) {
      const r = spawnSync(process.execPath, [MUTATE, ...args], { cwd: d, encoding: "utf8" });
      assert.equal(r.status, 2, `${args[0]}: ${r.stdout}${r.stderr}`); assert.match(r.stderr, /^refused: git cannot read this repository/m, args[0]);
      assert.equal(readFileSync(join(d, "old.mjs"), "utf8"), "export const a = 1;\n", args[0]); assert.ok(existsSync(join(d, ".mutate-backup", "manifest.json")), args[0]);
    }
  }
});

test("mutate: a baseline that rewrites the file is refused at plant time", () => {
  // R2a K14: the command rewrites add.mjs on the unplanted tree, as a formatter would, so the find text no longer occurs. The
  // old runner planted at index -1, a garbled file whose run "caught" the defect. The find must occur once at plant time too.
  const rewrite = [process.execPath, "-e", 'const fs = require("node:fs"), s = fs.readFileSync("add.mjs", "utf8"); fs.writeFileSync("add.mjs", s.replace("a + b", "b + a")); require("node:assert").equal(s.includes("a - b"), false);'];
  const r = mutate(fixture(), [minus], { test: rewrite, binds: ["add.mjs"] });
  assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, /^refused: defect minus: its find text occurs 0 times in add\.mjs at plant time, not once/m);
  assert.equal(r.ev, null); assert.equal(r.stdout, ""); assert.equal(existsSync(join(r.d, ".mutate-backup")), false);
  assert.equal(source(r.d), SRC.replace("a + b", "b + a"));  // as the baseline left it, not garbled
});

test("mutate: output past the cap is stopped while it is written", () => {
  // R2a K15: the cap was checked only after the command exited, so 200 MB was written under a 1 MB cap. R3 L3 (R55): with the
  // defect planted, the command writes 2 KiB every millisecond, 8 MiB in all, then finished.txt, first to stdout, then to
  // stderr. Past the 64 KiB cap it is killed: before its end, and with less than 4 times the cap written, so the cap is
  // watched on both outputs, and often.
  for (const fd of [1, 2]) {
    const flood = whenPlanted(`let n = 0; const t = setInterval(() => { fs.writeSync(${fd}, "x".repeat(2048)); if (++n === 4096) { clearInterval(t); fs.writeFileSync("finished.txt", ""); } }, 1);`);
    const r = mutate(fixture(), [minus], { test: flood, binds: ["add.mjs"] }, "defects.json", ["--max-output=65536"]);
    refusedClean(r, /output passed 65536 bytes/);
    assert.equal(existsSync(join(r.d, "finished.txt")), false, `fd ${fd}: the command wrote on to its end`);
    const size = Number(/output passed 65536 bytes \((\d+) bytes\)/.exec(r.stderr)?.[1]);
    assert.ok(size < 4 * 65536, `fd ${fd}: ${size} bytes were written before the run stopped`);
  }
  // Exactly at the cap is not past it, also while the command still runs: here every run writes 64 KiB, then waits.
  const full = [process.execPath, "-e", 'process.stdout.write("x".repeat(65536)); setTimeout(() => {}, 300);'];
  expectRun(mutate(fixture(), [minus], { test: full, binds: ["add.mjs"] }, "defects.json", ["--max-output=65536"]), 1, 1, 0, ["minus"], ["add.mjs"]);
  // R4 plant tick-100ms (R66): a command that passes the cap as it starts (sh's printf writes 64 KiB and one byte at once) and
  // writes a mark 50 ms later is stopped before the mark. The watch looks every 10 ms from the start; one that looked every
  // 100 ms would first look after the mark.
  for (const fd of [1, 2]) {
    const early = ["sh", "-c", `while read -r l; do case $l in *"a - b"*) p=1;; esac; done < add.mjs; [ -n "$p" ] || exit 0; printf "%65537s" x >&${fd}; sleep 0.05; : > late.txt; sleep 5`];
    const r = mutate(fixture(), [minus], { test: early, binds: ["add.mjs"] }, "defects.json", ["--max-output=65536"]);
    refusedClean(r, /output passed 65536 bytes/);
    assert.equal(existsSync(join(r.d, "late.txt")), false, `fd ${fd}: the run went on 50 ms past the cap`);
  }
});

// Fixes after the fix check of round 3 (R54, R56).
test("mutate: a find text that occurs twice at plant time is refused", () => {
  // R3 L2 (R54): the baseline rewrites add.mjs so that "a + b" occurs twice; the defect is refused at plant time, exit 2, with
  // the file as the baseline left it, and no evidence and no lock.
  const twice = [process.execPath, "-e", 'const fs = require("node:fs"), s = fs.readFileSync("add.mjs", "utf8"); fs.writeFileSync("add.mjs", s.replace("() => 1", "() => a + b"));'];
  const r = mutate(fixture(), [minus], { test: twice, binds: ["add.mjs"] });
  assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, /^refused: defect minus: its find text occurs 2 times in add\.mjs at plant time, not once/m);
  assert.equal(r.ev, null); assert.equal(r.stdout, ""); assert.equal(existsSync(join(r.d, ".mutate-backup")), false);
  assert.equal(source(r.d), SRC.replace("() => 1", "() => a + b"));
});

test("mutate: --restore refuses while a run whose pid is a string is alive", () => {
  // R3 L5 (R56): alive() took only an integer pid, so a lock whose manifest named a live process by a string was restored
  // over. It reads the pid with Number(): this test's own pid, written as a string, is a live run. A pid of 0 or -1, or one that
  // is not a number, names no run, so --restore goes on.
  const restore = (pid) => {
    const d = fixture(), lock = join(d, ".mutate-backup");
    mkdirSync(join(lock, "copies"), { recursive: true }); writeFileSync(join(lock, "manifest.json"), JSON.stringify({ pid, files: [] }));
    return { ...spawnSync(process.execPath, [MUTATE, "--restore"], { cwd: d, encoding: "utf8" }), held: existsSync(lock) };
  };
  for (const pid of [String(process.pid), ` ${process.pid} `]) {
    const r = restore(pid);
    assert.equal(r.status, 2, `${JSON.stringify(pid)}: ${r.stdout}${r.stderr}`); assert.match(r.stderr, /in progress; nothing is restored/); assert.equal(r.held, true);
  }
  for (const pid of [0, -1, "0", "x", null]) {
    const r = restore(pid);
    assert.equal(r.status, 0, `${JSON.stringify(pid)}: ${r.stderr}`); assert.equal(r.stdout, "restored: nothing was planted\n"); assert.equal(r.held, false);
  }
});

test("mutate: a blob is the file's bytes, with no filter", () => {
  // R3 L1, R49: in a repository whose .git/info/attributes gives add.mjs a clean filter (here one that upper-cases), every blob
  // the runner writes is the hash of the bytes as they are, as the gate hashes them: in the evidence and in the manifest.
  const d = fixture(), g = (...a) => execFileSync("git", a, { cwd: d, encoding: "utf8" });
  g("init", "-q"); writeFileSync(join(d, ".git", "info", "attributes"), "add.mjs filter=up\n"); g("config", "filter.up.clean", "tr a-z A-Z");
  const raw = (f) => execFileSync("git", ["hash-object", "--no-filters", "--", f], { cwd: d, encoding: "utf8" }).trim();
  assert.notEqual(hash(d, "add.mjs"), raw("add.mjs"), "the filter changes git's hash of add.mjs");
  const plant = 'if (require("node:fs").readFileSync("add.mjs", "utf8").includes("a - b")) require("node:fs").copyFileSync(".mutate-backup/manifest.json", "seen.json");';
  const r = mutate(d, [minus], { test: [process.execPath, "-e", plant], binds: ["add.mjs"] });
  assert.equal(r.status, 1, r.stderr); assert.deepEqual(r.ev.blobs, { "add.mjs": BLOB }); assert.equal(raw("add.mjs"), BLOB);
  const { files: [seen] } = JSON.parse(readFileSync(join(d, "seen.json"), "utf8"));
  assert.deepEqual(seen, { path: "add.mjs", original: BLOB, planted: execFileSync("git", ["hash-object", "--stdin"], { input: SRC.replace("a + b", "a - b"), encoding: "utf8" }).trim() });
});

// Fixes after the fix check of round 4 (R60).
test("mutate: from a commit hook, the runner and the red log leave the user's repository alone", () => {
  // R4 M2 (R60): git exports GIT_INDEX_FILE to a pre-commit hook, and GIT_DIR too in a linked worktree. The runner and the red log
  // passed them on to the test command, whose fixtures then ran git in the user's repository: in the main worktree the baseline
  // turned red and the commit failed; in a linked worktree the fixtures committed on the user's branch, replaced its index and
  // ran the user's hook again. Here the hook of `git commit -a` runs a mutation run and a red log, whose tests each commit in a
  // repository of their own.
  const S = join(import.meta.dirname, "..");
  for (const where of ["main worktree", "linked worktree"]) {
    const u = tmp(), out = tmp(), log = join(out, "hook.log"), node = process.execPath, g = (cwd, ...a) => spawnSync("git", a, { cwd, encoding: "utf8" });
    const own = (body) => ['import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";',
      'import { mkdtempSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { add } from "./add.mjs";',
      'test("add, in a repository of its own", () => {',
      `  const d = mkdtempSync(join(${JSON.stringify(out)}, "fx-")), g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" });`,
      '  g("init", "-q"); writeFileSync(join(d, "n.txt"), String(add(2, 3))); g("add", "n.txt"); g("commit", "-qm", "fixture");', `  ${body}`, "});", ""].join("\n");
    writeFileSync(join(u, "add.mjs"), SRC); writeFileSync(join(u, "README.md"), "# readme\n");
    writeFileSync(join(u, "add.test.mjs"), own('assert.equal(g("show", "HEAD:n.txt"), "5");')); writeFileSync(join(u, "red.test.mjs"), own('assert.equal(g("show", "HEAD:n.txt"), "6");'));
    mkdirSync(join(u, "scripts")); for (const f of ["mutate.mjs", "redlog.mjs", "hardened-git.mjs"]) copyFileSync(join(S, f), join(u, "scripts", f));
    writeFileSync(join(u, "one.json"), JSON.stringify({ id: "HK.one", test: [node, "--test", "--test-reporter=spec", "add.test.mjs"], timeout_s: 60, defects: [minus] }));
    for (const a of [["init", "-q"], ["config", "user.name", "t"], ["config", "user.email", "t@t"], ["add", "-A"], ["commit", "-qm", "base"]]) g(u, ...a);
    writeFileSync(join(u, "gate.config.json"), JSON.stringify({ phase: "PX", base: g(u, "rev-parse", "HEAD").stdout.trim(), production: ["add.mjs"], ledger: "redlogs" }));
    for (const a of [["add", "-A"], ["commit", "-qm", "cfg"]]) g(u, ...a);
    writeFileSync(join(u, ".git", "hooks", "pre-commit"), ["#!/bin/sh", `echo run >> '${log}'`,
      `'${node}' scripts/mutate.mjs one.json > '${out}/mutate.out' 2>&1; echo "mutate $?" >> '${log}'`,
      `'${node}' scripts/redlog.mjs record HK-r --covers add.mjs -- '${node}' --test --test-reporter=spec red.test.mjs > '${out}/redlog.out' 2>&1; echo "redlog $?" >> '${log}'`, "exit 0", ""].join("\n"), { mode: 0o755 });
    const w = where === "main worktree" ? u : join(tmp(), "w");
    if (w !== u) assert.equal(g(u, "worktree", "add", "-q", w, "-b", "wt").status, 0);
    const before = g(w, "rev-parse", "HEAD").stdout.trim(), branches = g(u, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads").stdout;
    writeFileSync(join(w, "README.md"), "# readme, edited\n");
    const c = g(w, "commit", "-qam", "user's commit");
    assert.equal(readFileSync(log, "utf8"), "run\nmutate 0\nredlog 0\n", `${where}: the hook ran once, and the runner and the red log exited 0`);
    assert.equal(c.status, 0, `${where}: the commit failed`);
    assert.equal(g(w, "log", "-1", "--format=%s").stdout, "user's commit\n");
    assert.equal(g(w, "rev-parse", "HEAD~1").stdout.trim(), before, `${where}: a commit other than the user's is on the branch`);
    assert.equal(g(u, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads").stdout.replace(g(w, "rev-parse", "HEAD").stdout.trim(), before), branches, `${where}: another branch moved`);
    assert.equal(g(w, "diff", "--name-only", "HEAD~1", "HEAD").stdout, "README.md\n", `${where}: the commit holds more than the user's change`);
    assert.equal(g(w, "status", "--porcelain", "--untracked-files=no").stdout, "", `${where}: the index is not the commit's`);
    const ev = JSON.parse(readFileSync(join(w, "evidence", "HK.one", "mutations.json"), "utf8"));
    assert.deepEqual([ev.caught, ev.survived], [1, []]); assert.ok(existsSync(join(w, "redlogs", "HK-r.json")), `${where}: no red log`);
  }
});

// R73 (N7): a killing test for a plant of the round-5 check that lived (p2).
test("mutate: an interrupted plant in a file with non-ASCII text is restored by --restore", () => {
  // p2: the manifest's planted blob is hashed from the planted text, whose header counts its bytes; a header from the string's
  // length is wrong for non-ASCII text, and --restore would then refuse the file as changed since the plant.
  const d = tmp(), text = `// Grüße, café: a header counts bytes\n${SRC}`;
  writeFileSync(join(d, "add.mjs"), text); writeFileSync(join(d, "add.test.mjs"), TEST);
  const killed = mutate(d, [minus], { test: whenPlanted('process.kill(process.ppid, "SIGKILL");'), binds: ["add.mjs"] });
  assert.equal(killed.status, null); assert.equal(source(d), text.replace("a + b", "a - b"));
  const r = spawnSync(process.execPath, [MUTATE, "--restore"], { cwd: d, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr); assert.equal(source(d), text); assert.equal(existsSync(join(d, ".mutate-backup")), false);
});
