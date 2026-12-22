// P005 K, N/V, O, T, U and the CPU quota (REQ-1411, 1412, 1415, 1416, 1420): evidence-hygiene tools on planted inputs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, openSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const S = join(import.meta.dirname, "..");
const tmp = () => mkdtempSync(join(tmpdir(), "tools-"));
// One shared file descriptor for stdout and stderr, like `> file 2>&1`.
const fds = new Map(); const require_fd = (f) => { if (!fds.has(f)) fds.set(f, openSync(f, "w")); return fds.get(f); };
const run = (script, args, env = {}) => spawnSync(process.execPath, [join(S, script), ...args], { encoding: "utf8", env: { ...process.env, ...env } });

test("N suite-check: a skipped, todo or .only test fails verify", () => {
  const d = tmp(); writeFileSync(join(d, "out.log"), "ℹ tests 5\nℹ pass 4\nℹ fail 0\nℹ skipped 1\nℹ todo 0\n");
  // Built from pieces so this file does not itself trip the focused/skip scan it is testing.
  const dot = "."; writeFileSync(join(d, "a.test.ts"), `test${dot}only("x", () => {});\n`); writeFileSync(join(d, "b.test.ts"), `test("y", { ${"skip"}: true }, () => {});\n`);
  const r = run("suite-check.mjs", [join(d, "out.log"), d]); assert.equal(r.status, 1);
  for (const re of [/skipped 1/, /a\.test\.ts.*only/, /b\.test\.ts.*skip/]) assert.match(r.stdout, re);
  writeFileSync(join(d, "ok.log"), "ℹ tests 5\nℹ pass 5\nℹ fail 0\nℹ skipped 0\nℹ todo 0\n"); const e = tmp();
  assert.equal(run("suite-check.mjs", [join(d, "ok.log"), e]).status, 0);
});
test("K numbers-lint: a number with a unit and no measured/inferred/guessed label fails, naming the line", () => {
  const d = tmp(); writeFileSync(join(d, "report.md"), "p95 was 120 ms [measured]\nthroughput 900 jobs/s\nabout 3 s [guessed]\n");
  const r = run("numbers-lint.mjs", [join(d, "report.md")]); assert.equal(r.status, 1); assert.match(r.stdout, /report\.md:2/); assert.doesNotMatch(r.stdout, /report\.md:1|report\.md:3/);
});
test("T scan-logs: planted email, phone, token and signed link in a log are found and named", () => {
  const d = tmp(); writeFileSync(join(d, "x.log"), '{"msg":"ok"}\n{"to":"priya.planted@example.com"}\n{"p":"+919876543210"}\n{"a":"Bearer abcdefghijklmnop123"}\n{"u":"https://m.example/x?sig=abc123def"}\n');
  const r = run("scan-logs.mjs", [d]); assert.equal(r.status, 1); for (const k of ["email", "phone", "bearer", "signed_link"]) assert.match(r.stdout, new RegExp(k));
  const c = tmp(); writeFileSync(join(c, "y.log"), '{"msg":"clean","correlationId":"11111111-2222-4333-8444-123456789012"}\n'); assert.equal(run("scan-logs.mjs", [c]).status, 0);
});
test("U secret-scan: a planted private key or provider-looking key in tracked files is found", () => {
  const r = spawnSync("bash", [join(S, "secret-scan.sh"), "--selftest"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /selftest: planted 3, found 3/);
});
test("O strikes: the third failure of the same point writes one visit item", () => {
  const d = tmp(); const v = join(d, "VISIT.md"); writeFileSync(v, "| V-1 | x |\n");
  for (let i = 0; i < 3; i++) run("strikes.mjs", ["fail", "P005-E", "emulator boot"], { STRIKES_FILE: join(d, "s.json"), VISIT_FILE: v });
  const t = readFileSync(v, "utf8"); assert.equal((t.match(/emulator boot/g) ?? []).length, 1); assert.match(t, /\| V-2 \| .*3 strikes/);
});
test("CPU quota: reads the cgroup quota and labels a throughput number with it", () => {
  const d = tmp(); writeFileSync(join(d, "cpu.max"), "400000 100000\n");
  const r = run("cpu-quota.mjs", [], { CPU_MAX_FILE: join(d, "cpu.max") }); assert.equal(r.status, 0); assert.deepEqual(JSON.parse(r.stdout), { cpu_quota: 4, label: "4-CPU quota (cgroup cpu.max 400000/100000)" });
});

test("N suite-check names every failing test and counts warnings as failures", () => {
  const d = tmp(); writeFileSync(join(d, "f.log"), "✖ alpha breaks (3ms)\n✖ beta breaks (1ms)\nℹ tests 3\nℹ pass 1\nℹ fail 2\n\n✖ failing tests:\n\ntest at x.js:1:1\n✖ alpha breaks (3ms)\n\ntest at x.js:9:1\n✖ beta breaks (1ms)\n");
  const f = run("suite-check.mjs", [join(d, "f.log")]); assert.notEqual(f.status, 0); assert.match(f.stdout, /failed: alpha breaks/); assert.match(f.stdout, /failed: beta breaks/);
  writeFileSync(join(d, "w.log"), "(node:123) ExperimentalWarning: something\n✔ ok (1ms)\nℹ tests 1\nℹ pass 1\nℹ fail 0\n");
  const w = run("suite-check.mjs", [join(d, "w.log")]); assert.notEqual(w.status, 0); assert.match(w.stdout, /1 warning/);
});

test("B one command per layer (api-unit, api-integration, worker, mobile-unit, harness), and make verify runs them all", () => {
  const pkg = JSON.parse(readFileSync(join(S, "..", "package.json"), "utf8")).scripts; const mk = readFileSync(join(S, "..", "Makefile"), "utf8");
  for (const l of ["api-unit", "api-integration", "worker", "mobile-unit", "harness"]) { assert.ok(pkg[`test:${l}`], `npm run test:${l} exists`); assert.match(mk, new RegExp(`^LAYERS := .*\\b${l}\\b`, "m"), `make verify runs test:${l}`); }
  for (const t of ["gate", "suite", "numbers", "scans"]) assert.match(mk, new RegExp(`^${t}:`, "m"), `make has a ${t} target`);
  assert.match(mk, /^verify: .*\bgate\b.*\btest\b.*\bsuite\b/m);
});

test("REQ-1420 the performance meters stamp every line with the measured CPU quota", () => {
  const src = readFileSync(join(S, "p004-meters.mjs"), "utf8");
  assert.match(src, /cpu-quota\.mjs/, "p004-meters reads the quota through scripts/cpu-quota.mjs");
  assert.match(src, /cpu_quota/, "every meter line carries cpu_quota");
});

test("O the third strike marks the pocket blocked: the strike output says so and status exits 1", () => {
  const d = tmp(); writeFileSync(join(d, "VISIT.md"), "| V-1 | x |\n"); const env = { STRIKES_FILE: join(d, "s.json"), VISIT_FILE: join(d, "VISIT.md") };
  for (let i = 1; i <= 2; i++) assert.equal(JSON.parse(run("strikes.mjs", ["fail", "PX-Q", "same point"], env).stdout).blocked, false);
  assert.equal(JSON.parse(run("strikes.mjs", ["fail", "PX-Q", "same point"], env).stdout).blocked, true);
  const st = run("strikes.mjs", ["status", "PX-Q"], env); assert.equal(st.status, 1); assert.equal(JSON.parse(st.stdout).blocked, true);
  assert.equal(run("strikes.mjs", ["status", "PX-OTHER"], env).status, 0);
});

test("T scan-logs also reads reports (.md) and catches raw provider tokens and key=value secrets", () => {
  const d = tmp(); writeFileSync(join(d, "report.md"), "# Report\nwrite to asha.planted@gmail.com\nAuthorization: Bearer abcdefghijklmnop123\n");
  const r = run("scan-logs.mjs", [d]); assert.equal(r.status, 1); assert.match(r.stdout, /report\.md:2: email/); assert.match(r.stdout, /report\.md:3: bearer/);
  const g = "gh" + "p_"; const e = tmp(); writeFileSync(join(e, "raw.log"), `token ${g}${"a1B2".repeat(9)}\napi_token=${"Zx9".repeat(8)}\n`);
  const t = run("scan-logs.mjs", [e]); assert.equal(t.status, 1); assert.match(t.stdout, /raw\.log:1: provider_token/); assert.match(t.stdout, /raw\.log:2: key_value_secret/);
});

test("U secret-scan catches raw provider tokens, and never truncates the log it is written into", () => {
  const g = "gh" + "p_", x = "xo" + "xb-"; const d = tmp(); writeFileSync(join(d, "conf.txt"), `GITHUB=${g}${"a1B2".repeat(9)}\nSLACK=${x}1234567890-abcdefghij\n`);
  const r = spawnSync("bash", [join(S, "secret-scan.sh"), d], { encoding: "utf8" }); assert.notEqual(r.status, 0); assert.match(r.stdout, /provider token: 1 file/);
  const c = tmp(); writeFileSync(join(c, "ok.txt"), "nothing here\n"); const out = join(tmp(), "verify.log");
  spawnSync("bash", ["-c", `echo BEFORE-THE-SCAN; bash ${join(S, "secret-scan.sh")} ${c}; echo AFTER-THE-SCAN`], { encoding: "utf8", stdio: ["ignore", require_fd(out), require_fd(out)] });
  const log = readFileSync(out, "utf8"); assert.match(log, /BEFORE-THE-SCAN/, "the earlier output survives"); assert.match(log, /AFTER-THE-SCAN/);
});

test("U secret-scan scans the repository it lives in (a fresh clone), not a fixed /app path", () => {
  const d = tmp(); mkdirSync(join(d, "scripts")); writeFileSync(join(d, "scripts", "secret-scan.sh"), readFileSync(join(S, "secret-scan.sh")));
  assert.equal(spawnSync("git", ["init", "-q", d]).status, 0);
  writeFileSync(join(d, "leak.txt"), `KEY=AKIA${"ZXCVBNMASDFGHJKL"}\n`);
  const r = spawnSync("bash", [join(d, "scripts", "secret-scan.sh")], { cwd: tmpdir(), encoding: "utf8" });
  assert.notEqual(r.status, 0, JSON.stringify(r.stdout.slice(-300))); assert.match(r.stdout, /AWS-style access key: 1 file/);
});

test("T scan-logs: 13-digit epoch-millisecond timestamps are not card numbers; real card numbers still are", () => {
  const d = tmp(); writeFileSync(join(d, "ts.log"), '{"t":1796696417494,"u":1796696517004}\n'); assert.equal(run("scan-logs.mjs", [d]).status, 0, "timestamps pass");
  const e = tmp(); writeFileSync(join(e, "card.log"), "card 4222222222222\nvisa 4111 1111 1111 1111\n"); const r = run("scan-logs.mjs", [e]);
  assert.equal(r.status, 1); assert.match(r.stdout, /card\.log:1: card/); assert.match(r.stdout, /card\.log:2: card/);
});

test("T scan-logs skips only the paths in an explicit allowlist (D-147), and says what it skipped", () => {
  const d = tmp(); mkdirSync(join(d, "kept")); mkdirSync(join(d, "planted")); writeFileSync(join(d, "kept", "a.log"), "ok line\n"); writeFileSync(join(d, "planted", "p.log"), "to: asha.planted@gmail.com\n");
  writeFileSync(join(d, "allow.json"), JSON.stringify({ skip: [{ path: join(d, "planted"), reason: "planted on purpose" }] }));
  const r = run("scan-logs.mjs", ["--allowlist", join(d, "allow.json"), d]); assert.equal(r.status, 0, r.stdout); assert.match(r.stdout, /"skipped":\[.*planted on purpose/);
  const r2 = run("scan-logs.mjs", [d]); assert.equal(r2.status, 1, "without the allowlist the planted email is found");
});

test("T scan-logs: in markdown, a number in backticks is a quoted value (bytes, ids), not a phone; a bare one still is", () => {
  const d = tmp(); writeFileSync(join(d, "r.md"), "the cgroup limit is 8 GiB (`8589934592`)\n"); assert.equal(run("scan-logs.mjs", [d]).status, 0);
  const e = tmp(); writeFileSync(join(e, "r.md"), "call 9876543210 now\n"); assert.equal(run("scan-logs.mjs", [e]).status, 1);
});

test("T scan-logs allowlist paths match however they are written (./relative or absolute)", () => {
  const d = tmp(); mkdirSync(join(d, "planted")); writeFileSync(join(d, "planted", "p.log"), "to: asha.planted@gmail.com\n");
  writeFileSync(join(d, "allow.json"), JSON.stringify({ skip: [{ path: "./planted", reason: "planted" }] }));
  const r = spawnSync(process.execPath, [join(S, "scan-logs.mjs"), "--allowlist", join(d, "allow.json"), join(d, "planted")], { cwd: d, encoding: "utf8" }); assert.equal(r.status, 0, r.stdout);
});
