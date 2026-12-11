// P001-A.SUITE R1, R2, F1–F3, G2–G4 (Rule 62): run the harness suite and judge it against the known-red list and the expected test
// names, so "add no new failure" is a machine check. The judgement reads node's own test events (scripts/suite-events.mjs,
// written to a temporary file); the spec output on stdout is for people, and nothing printed can change the result.
// Exit 0: every failure is listed with its expected message, every listed test failed that way, each full test path ran
// once, and exactly the expected names ran. Exit 1: anything else, including a skipped or todo test or suite, or node
// exiting other than 0, or 1 with every failure known. Exit 2: the list, the names or the build.
//   node scripts/suite.mjs [--dir scripts/test] [--list <dir>/known-red.json] [--names <dir>/test-names.json] [--no-build] [--write-names]
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { pathToFileURL } from "node:url";
const argv = process.argv.slice(2); const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const dir = opt("--dir", "scripts/test"), listFile = opt("--list", join(dir, "known-red.json")), namesFile = opt("--names", join(dir, "test-names.json"));
const stop = (msg) => { console.error(`suite: ${msg}`); process.exit(2); };
// The build output the harness reads: apps/api (p007-contract), apps/issuer (p007-issuer), packages/fixtures (planted).
const BUILD = ["packages/fixtures", "apps/api", "apps/issuer"];
if (!argv.includes("--no-build")) {
  const tsc = join("node_modules", ".bin", "tsc"); if (!existsSync(tsc)) stop("node_modules is missing: run npm ci first");
  const b = spawnSync(tsc, ["-b", ...BUILD], { encoding: "utf8" }); if (b.status !== 0) stop(`the build failed (tsc -b ${BUILD.join(" ")}):\n${b.stdout}${b.stderr}`);
}
let list; try { list = JSON.parse(readFileSync(listFile, "utf8")); } catch (e) { stop(`known-red list ${listFile} is not readable JSON: ${e.message}`); }
const key = (file, name) => `${normalize(file)} › ${name}`;
for (const x of Array.isArray(list) ? list : [null]) {
  if (!x || ![x.file, x.test, x.owner, x.reason, x.expect].every((v) => typeof v === "string" && v.trim())) stop(`known-red entry needs file, test, owner, reason and expect: ${JSON.stringify(x)}`);
  if (normalize(x.test) === normalize(x.file)) stop(`known-red entry names a whole file, not a test (a file that fails to load hides its tests): ${x.file}`);
}
const files = readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => join(dir, f));
const tmp = mkdtempSync(join(tmpdir(), "suite-")), events = join(tmp, "events.jsonl");
const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
const r = files.length ? spawnSync(process.execPath, ["--test", "--test-reporter=spec", "--test-reporter-destination=stdout",
  `--test-reporter=${pathToFileURL(join(import.meta.dirname, "suite-events.mjs"))}`, `--test-reporter-destination=${events}`, ...files], { encoding: "utf8", env, maxBuffer: 256 << 20 }) : { status: 0, stdout: "", stderr: "" };
process.stdout.write(`${r.stdout}${r.stderr}`);
const rows = existsSync(events) ? readFileSync(events, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; rmSync(tmp, { recursive: true, force: true });
const full = (x) => key(x.file, x.path.join(" › "));
const tests = rows.filter((x) => x.kind !== "suite"), problems = [];
// A failure counts as known only when its test is listed and its message holds the entry's expected text. A parent that
// fails only because a subtest failed adds nothing: the subtest is the failure.
const failures = rows.filter((x) => x.status === "fail" && !x.todo && x.failureType !== "subtestsFailed"), known = [], new_failures = [];
for (const f of failures) (list.some((x) => key(x.file, x.test) === full(f) && f.message.includes(x.expect)) ? known : new_failures).push(full(f));
const listed_not_failing = list.map((x) => key(x.file, x.test)).filter((k) => !known.includes(k));
problems.push(...new_failures.map((k) => `new failure: ${k}`), ...listed_not_failing.map((k) => `listed in known-red but did not fail as expected (trim or fix the list): ${k}`));
for (const x of rows) if (x.skip || x.todo) problems.push(`${x.skip ? "skipped" : "todo"}: ${full(x)}`);
if (!tests.length) problems.push("no tests ran");
// G2: node exits 1 when a test fails; that is explained only when every failure is known-red. Any other exit is not. A
// signal needs no check of its own: spawnSync then gives status null, which is not 1.
if (r.status !== 0 && !(r.status === 1 && known.length && !new_failures.length)) problems.push(`node exited ${r.status ?? r.signal}, which only exit 1 with every failure known-red explains`);
// G3: a full path names one test or suite: a path that occurs twice in a run is a failure, whatever the results.
const seen = new Map(); for (const x of rows) seen.set(full(x), (seen.get(full(x)) ?? 0) + 1);
problems.push(...[...seen].filter(([, n]) => n > 1).map(([k]) => `repeated full path (a test path must be unique): ${k}`));
// Rule 62: the names that ran are exactly the committed ones, per file, each once; a listed file that is gone did not run.
const ran = {}; for (const x of tests) (ran[normalize(x.file)] ??= new Set()).add(x.path.join(" › "));
if (argv.includes("--write-names")) writeFileSync(namesFile, `${JSON.stringify(Object.fromEntries(Object.keys(ran).sort().map((f) => [f, [...ran[f]].sort()])), null, 1)}\n`);
let names; try { names = JSON.parse(readFileSync(namesFile, "utf8")); } catch (e) { stop(`test names ${namesFile} are not readable JSON (write them with --write-names): ${e.message}`); }
for (const [f, list] of Object.entries(names)) for (const [i, n] of list.entries()) if (list.indexOf(n) !== i) stop(`test names ${namesFile} list a path twice (each path must be unique): ${key(f, n)}`);
for (const f of new Set([...Object.keys(names), ...Object.keys(ran)])) {
  for (const n of ran[f] ?? []) if (!names[f]?.includes(n)) problems.push(`not in test-names.json: ${key(f, n)}`);
  for (const n of names[f] ?? []) if (!ran[f]?.has(n)) problems.push(`did not run: ${key(f, n)}`);
}
console.log(JSON.stringify({ suite_ok: problems.length === 0, tests: tests.length, pass: tests.filter((x) => x.status === "pass" && !x.skip && !x.todo).length, fail: failures.length, known_red: list.length, new_failures, listed_not_failing, problems }));
// Version 3: the exit code is set, not forced. process.exit() would drop what a pipe (make test's tee) has not taken yet: past
// 64 KiB of output, the rest and the JSON line were lost.
process.exitCode = problems.length ? 1 : 0;
