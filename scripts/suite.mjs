// P001-A.SUITE R1, R2 (Rule 62): run the harness suite and judge it against the known-red list, so "add no new failure"
// is a machine check. Exit 0: every failure is listed and every listed test failed. Exit 1: a failure not listed, a listed
// test that did not fail (trim the list), a skipped or todo test, or no tests. Exit 2: the list or the build is not usable.
//   node scripts/suite.mjs [--dir scripts/test] [--list scripts/test/known-red.json] [--no-build]
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, normalize } from "node:path";
const argv = process.argv.slice(2); const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const dir = opt("--dir", "scripts/test"), listFile = opt("--list", join(dir, "known-red.json"));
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
  if (!x || ![x.file, x.test, x.owner, x.reason].every((v) => typeof v === "string" && v.trim())) stop(`known-red entry needs file, test, owner and reason: ${JSON.stringify(x)}`);
  if (normalize(x.test) === normalize(x.file)) stop(`known-red entry names a whole file, not a test (a file that fails to load hides its tests): ${x.file}`);
}
const files = readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => join(dir, f));
const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
const r = files.length ? spawnSync(process.execPath, ["--test", "--test-reporter=spec", ...files], { encoding: "utf8", env, maxBuffer: 256 << 20 }) : { stdout: "", stderr: "" };
const out = `${r.stdout}${r.stderr}`; process.stdout.write(out);
const count = (k) => Number(out.match(new RegExp(`^ℹ ${k} (\\d+)$`, "m"))?.[1] ?? 0);
// Node lists every failed, timed-out or cancelled test at the end: "test at <file>:<line>:<col>", then "✖ <name> (<time>)".
const tail = out.split(/^✖ failing tests:$/m)[1] ?? "", located = (tail.match(/^test at /gm) ?? []).length;
const found = [...tail.matchAll(/^test at (.+?):\d+:\d+\n✖ (.+?) \(\d[\d.]*m?s\)$/gm)]; const failed = new Set(found.map((m) => key(m[1], m[2])));
const listed = new Set(list.map((x) => key(x.file, x.test)));
const new_failures = [...failed].filter((k) => !listed.has(k)), listed_not_failing = [...listed].filter((k) => !failed.has(k));
const problems = [...new_failures.map((k) => `new failure: ${k}`), ...listed_not_failing.map((k) => `listed in known-red but did not fail (trim the list): ${k}`)];
for (const k of ["skipped", "todo"]) if (count(k) > 0) problems.push(`${k} ${count(k)}`);
if (count("tests") === 0) problems.push("no tests ran");
// A failure that is not read by name (a name with a line break, or a new output format) must not pass as listed or absent.
if (found.length < located || (count("fail") + count("cancelled") > 0 && !located)) problems.push("a failing test could not be read by name");
console.log(JSON.stringify({ suite_ok: problems.length === 0, tests: count("tests"), pass: count("pass"), fail: count("fail"), known_red: list.length, new_failures, listed_not_failing, problems }));
process.exit(problems.length ? 1 : 0);
