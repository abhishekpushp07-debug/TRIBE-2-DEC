// P005 J, L, P, Q, R, S (REQ-1408, 1416–1418): doubles report, evidence pack, contract diff, rehearsal report,
// founder-check generator and tester-briefing check. Tools run as child processes, so a missing tool is a failed assertion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ROOT = new URL("../..", import.meta.url).pathname;
const run = (args, env = {}) => { const e = { ...process.env, ...env }; delete e.NODE_TEST_CONTEXT; const r = spawnSync("node", args, { cwd: ROOT, encoding: "utf8", env: e }); return { code: r.status, out: (r.stdout || "") + (r.stderr || "") }; };
// Child output goes into failure messages on one line, so a red log shows our assertion, not the child's stack (P005 M).
const one = (s) => JSON.stringify(String(s).slice(0, 400));
const tmp = () => mkdtempSync(join(tmpdir(), "p005-ev-"));
const spec = (paths) => JSON.stringify({ openapi: "3.1.0", info: { title: "t", version: "1" }, paths, components: { schemas: {} } });

test("P contract diff: added, removed and changed operations are listed; identical specs give an empty diff", () => {
  const d = tmp(); writeFileSync(join(d, "a.json"), spec({ "/api/health": { get: { responses: { 200: {} } } }, "/api/old": { post: { responses: { 201: {} } } } }));
  writeFileSync(join(d, "b.json"), spec({ "/api/health": { get: { responses: { 200: {}, 503: {} } } }, "/api/notes": { post: { responses: { 201: {} } } } }));
  const r = run(["scripts/contract-diff.mjs", join(d, "a.json"), join(d, "b.json")]); assert.equal(r.code, 0, one(r.out));
  assert.match(r.out, /^\+ POST \/api\/notes$/m); assert.match(r.out, /^- POST \/api\/old$/m); assert.match(r.out, /^~ GET \/api\/health: responses \+503$/m);
  const same = run(["scripts/contract-diff.mjs", join(d, "a.json"), join(d, "a.json")]); assert.equal(same.code, 0); assert.match(same.out, /^\(no contract change\)$/m);
  const ref = run(["scripts/contract-diff.mjs", "ref:HEAD", "packages/contracts/openapi.json"]); assert.equal(ref.code, 0, one(ref.out));
});

test("Q rehearsal report: up, down, up with row counts per table, as markdown", () => {
  const d = tmp(); writeFileSync(join(d, "r.json"), JSON.stringify({ ok: true, non_empty_diffs: 0, steps: [{ step: "up all", row_counts: { "app.audit_log": 0 } }, { step: "down 0003 + up with seeded rows", schema_diff_lines: 0, row_counts: { "_spine_probe.notes": 4 } }, { step: "down all", schema_diff_lines: 0, row_counts: {} }, { step: "up all again", schema_diff_lines: 0, row_counts: { "app.audit_log": 0 } }] }));
  const r = run(["scripts/rehearsal-report.mjs", join(d, "r.json")]); assert.equal(r.code, 0, one(r.out));
  assert.match(r.out, /^# Migration rehearsal: OK/m); assert.match(r.out, /\| down 0003 \+ up with seeded rows \| 0 \| _spine_probe\.notes=4 \|/);
  const src = readFileSync(join(ROOT, "db/rehearse.mjs"), "utf8"); assert.match(src, /row_counts/, "rehearse.mjs records row counts at every step");
});

test("R founder check: six steps, two phones and pass boxes, generated from a Product page", () => {
  const r = run(["scripts/founder-check.mjs", "A01"]); assert.equal(r.code, 0, one(r.out));
  assert.equal((r.out.match(/^\| [1-6] \|/gm) || []).length, 6, one(r.out)); assert.equal((r.out.match(/\[ \] pass/g) || []).length, 6);
  assert.match(r.out, /Phone A/); assert.match(r.out, /Phone B/); assert.match(r.out, /^# A01 founder check/m);
  const bad = run(["scripts/founder-check.mjs", "NOPE"]); assert.notEqual(bad.code, 0);
});

test("S tester briefing: at most 8 criteria per run, with seed facts and deviations", () => {
  const d = tmp(); const ok = "# Briefing\n## Criteria\n" + [1, 2, 3].map((i) => `${i}. c${i}`).join("\n") + "\n## Seed facts\n- x\n## Deviations\n- none\n";
  writeFileSync(join(d, "ok.md"), ok); writeFileSync(join(d, "nine.md"), ok.replace("3. c3", Array.from({ length: 7 }, (_, i) => `${i + 3}. c`).join("\n")));
  writeFileSync(join(d, "noseed.md"), ok.replace("## Seed facts", "## Other"));
  assert.equal(run(["scripts/briefing-check.mjs", join(d, "ok.md")]).code, 0);
  const nine = run(["scripts/briefing-check.mjs", join(d, "nine.md")]); assert.notEqual(nine.code, 0); assert.match(nine.out, /9 criteria/);
  assert.notEqual(run(["scripts/briefing-check.mjs", join(d, "noseed.md")]).code, 0);
  assert.equal(run(["scripts/briefing-check.mjs", "memory/product/try/tools/TESTER-BRIEFING.md"]).code, 0, "the template passes its own check");
});

test("J test doubles only for paid providers: every double is marked, and the report lists them", () => {
  const r = run(["scripts/doubles.mjs"]); assert.equal(r.code, 0, one(r.out)); const rep = JSON.parse(r.out);
  assert.ok(rep.doubles.length >= 2 && rep.doubles.every((x) => x.paid === "yes"), one(r.out)); assert.ok(rep.ports.includes("TestClock"));
  const d = tmp(); writeFileSync(join(d, "x.ts"), "// a test double for the database\nexport const fakeDb = {};\n");
  const bad = run(["scripts/doubles.mjs", d]); assert.notEqual(bad.code, 0); assert.match(bad.out, /x\.ts:1/);
});

test("L evidence pack: the six files for a feature, refusing a green log with failures", () => {
  const d = tmp(); const out = join(d, "evidence");
  writeFileSync(join(d, "red.log"), "✖ x\nAssertionError [ERR_ASSERTION]: expected\nℹ tests 1\nℹ fail 1\n"); writeFileSync(join(d, "green.log"), "✔ x\nℹ tests 1\nℹ pass 1\nℹ fail 0\n");
  writeFileSync(join(d, "bad.log"), "ℹ tests 2\nℹ pass 1\nℹ fail 1\n");
  const r = run(["scripts/evidence-pack.mjs", "F999", "--base", "HEAD", "--red", join(d, "red.log"), "--green", join(d, "green.log"), "--device", "none: no device surface"], { EVIDENCE_DIR: out });
  assert.equal(r.code, 0, one(r.out));
  assert.deepEqual(readdirSync(join(out, "F999")).sort(), ["contract.diff", "device.md", "green.log", "red.log", "restore.md", "scope.md"]);
  const bad = run(["scripts/evidence-pack.mjs", "F998", "--base", "HEAD", "--red", join(d, "red.log"), "--green", join(d, "bad.log"), "--device", "none"], { EVIDENCE_DIR: out });
  assert.notEqual(bad.code, 0); assert.ok(!existsSync(join(out, "F998")), "nothing is written when the green log is not green");
});

test("L evidence pack: a green log with any failing run is refused; scope and restore include new (untracked or committed) files", () => {
  const d = tmp(); const out = join(d, "evidence");
  writeFileSync(join(d, "red.log"), "✖ x\nAssertionError [ERR_ASSERTION]: expected\nℹ tests 1\nℹ fail 1\n");
  writeFileSync(join(d, "mixed.log"), "ℹ tests 1\nℹ pass 1\nℹ fail 0\nℹ tests 2\nℹ pass 1\nℹ fail 1\n"); writeFileSync(join(d, "green.log"), "ℹ tests 1\nℹ pass 1\nℹ fail 0\n");
  const mixed = run(["scripts/evidence-pack.mjs", "F997", "--base", "2e02d2a", "--red", join(d, "red.log"), "--green", join(d, "mixed.log"), "--device", "none"], { EVIDENCE_DIR: out });
  assert.notEqual(mixed.code, 0, "one failing run among several is not green"); assert.ok(!existsSync(join(out, "F997")));
  const ok = run(["scripts/evidence-pack.mjs", "F996", "--base", "2e02d2a", "--red", join(d, "red.log"), "--green", join(d, "green.log"), "--device", "none"], { EVIDENCE_DIR: out });
  assert.equal(ok.code, 0, one(ok.out));
  assert.match(readFileSync(join(out, "F996", "restore.md"), "utf8"), /db\/migrations\/0004_key_sweep\.sql/); assert.match(readFileSync(join(out, "F996", "scope.md"), "utf8"), /scripts\/gate\.mjs/);
});

test("R founder check keeps the two columns apart: what to do, and what you should see", () => {
  const r = run(["scripts/founder-check.mjs", "A01"]); assert.equal(r.code, 0, one(r.out));
  assert.match(r.out, /^\| # \| Do this \| You should see \| Pass\? \|$/m);
  assert.match(r.out, /^\| 1 \| On phone A, open a shared public reel link with no account\. \| Poster, title, creator and a Sign up to continue button\. No comment box\. \| \[ \] pass \|$/m);
  assert.match(r.out, /^\| 3 \| On phone B, sign in, open the link, then withdraw the work on the creator side\. \| Reloading the link shows This link is no longer available\. \| \[ \] pass \|$/m);
});
