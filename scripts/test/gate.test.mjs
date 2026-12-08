// P005 B/M (REQ-1409, REQ-1410, D-145): the tests-first gate, tested in a throwaway git repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const S = join(import.meta.dirname, "..");
function repo() {
  const d = mkdtempSync(join(tmpdir(), "gate-")); const g = (...a) => execFileSync("git", a, { cwd: d, encoding: "utf8" });
  g("init", "-q"); g("config", "user.email", "t@t"); g("config", "user.name", "t");
  mkdirSync(join(d, "src")); mkdirSync(join(d, "test")); writeFileSync(join(d, "src", "old.ts"), "export const a = 1;\n");
  g("add", "."); g("commit", "-qm", "base");
  writeFileSync(join(d, "gate.config.json"), JSON.stringify({ phase: "PX", base: g("rev-parse", "HEAD").trim(), production: ["src/"], ledger: "redlogs" })); g("add", "."); g("commit", "-qm", "cfg");
  return { d, g };
}
const run = (d, script, args) => spawnSync(process.execPath, [join(S, script), ...args], { cwd: d, encoding: "utf8", env: { ...process.env, GATE_ROOT: d } });
const failing = (d, name, body) => { writeFileSync(join(d, "test", name), `import { test } from "node:test"; import assert from "node:assert/strict";\n${body}\n`); return `node --test test/${name}`; };

test("M a red log that is only an import error is rejected", () => {
  const { d } = repo();
  const r = run(d, "redlog.mjs", ["record", "PX-B", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "imp.test.mjs", 'import "./missing.mjs"; test("t", () => {});')]);
  assert.equal(r.status, 1); assert.match(r.stderr, /rejected: .*(import|setup)/);
});
test("M an assertion red log is recorded with time, HEAD and the uncommitted files", () => {
  const { d } = repo(); writeFileSync(join(d, "notes.txt"), "wip");
  const r = run(d, "redlog.mjs", ["record", "PX-B", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "a.test.mjs", 'test("t", () => assert.equal(1, 2));')]);
  assert.equal(r.status, 0, r.stderr); const e = JSON.parse(r.stdout);
  assert.match(e.recorded_at, /^\d{4}-\d{2}-\d{2}T/); assert.match(e.head, /^[0-9a-f]{40}$/); assert.ok(e.uncommitted.some((l) => l.includes("notes.txt")));
  assert.deepEqual(e.covers, [{ path: "src/new.ts", at_base: null, at_record: null }]);
});
test("B the gate passes when the covered file is created after its red log", () => {
  const { d } = repo();
  assert.equal(run(d, "redlog.mjs", ["record", "PX-B", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "a.test.mjs", 'test("t", () => assert.equal(1, 2));')]).status, 0);
  writeFileSync(join(d, "src", "new.ts"), "export const b = 2;\n");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, r.stdout + r.stderr);
});
test("B the gate fails and names a covered file that was written before its red log", () => {
  const { d } = repo(); writeFileSync(join(d, "src", "new.ts"), "export const b = 2;\n");
  run(d, "redlog.mjs", ["record", "PX-B", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "a.test.mjs", 'test("t", () => assert.equal(1, 2));')]);
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 1); assert.match(r.stdout, /src\/new\.ts.*before its red log/);
});
test("B the gate fails and names a production file changed since the phase base with no red log at all", () => {
  const { d } = repo(); writeFileSync(join(d, "src", "old.ts"), "export const a = 3;\n");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 1); assert.match(r.stdout, /src\/old\.ts.*no red log/);
});

test("B a later pocket may add a red log for a file an earlier pocket already brought under test-first", () => {
  const { d } = repo();
  assert.equal(run(d, "redlog.mjs", ["record", "PX-1", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "a.test.mjs", 'test("t", () => assert.equal(1, 2));')]).status, 0);
  writeFileSync(join(d, "src", "new.ts"), "export const b = 2;\n");
  assert.equal(run(d, "redlog.mjs", ["record", "PX-2", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "b.test.mjs", 'test("t2", () => assert.equal(3, 4));')]).status, 0);
  writeFileSync(join(d, "src", "new.ts"), "export const b = 3;\n");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, JSON.stringify(r.stdout));
});

test("B code under src/testing/ is production (imported by the app) and needs a red log; only test/ folders and .test. files are exempt", () => {
  const { d } = repo(); mkdirSync(join(d, "src", "testing")); writeFileSync(join(d, "src", "testing", "probe.ts"), "export const p = 1;\n");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 1, JSON.stringify(r.stdout)); assert.match(r.stdout, /src\/testing\/probe\.ts: production file changed/);
});

test("B a deleted production file needs no red log (nothing was written), an added or edited one still does", () => {
  const { d, g } = repo(); g("rm", "-q", "src/old.ts"); g("commit", "-qm", "remove old");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, JSON.stringify(r.stdout));
  mkdirSync(join(d, "src"), { recursive: true }); writeFileSync(join(d, "src", "fresh.ts"), "export const f = 1;\n"); const r2 = run(d, "gate.mjs", ["check"]); assert.equal(r2.status, 1); assert.match(r2.stdout, /src\/fresh\.ts/);
});

test("M a covered path that does not exist yet (even with [brackets]) is recorded as absent, so creating it after the red log passes", () => {
  const { d } = repo(); mkdirSync(join(d, "src", "item"), { recursive: true });
  assert.equal(run(d, "redlog.mjs", ["record", "PX-BR", "--covers", "src/item/[id].ts", "--", "bash", "-c", failing(d, "br.test.mjs", 'test("t", () => assert.equal(1, 2));')]).status, 0);
  const led = JSON.parse(readFileSync(join(d, "redlogs", "PX-BR.json"), "utf8")); assert.equal(led.covers[0].at_base, null); assert.equal(led.covers[0].at_record, null);
  writeFileSync(join(d, "src", "item", "[id].ts"), "export const x = 1;\n"); const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, JSON.stringify(r.stdout));
});

test("B a base file that was deleted, then red-logged while absent, then written again passes: its new content came after the red log", () => {
  const { d, g } = repo(); g("rm", "-q", "src/old.ts"); mkdirSync(join(d, "src"), { recursive: true });
  assert.equal(run(d, "redlog.mjs", ["record", "PX-RE", "--covers", "src/old.ts", "--", "bash", "-c", failing(d, "re.test.mjs", 'test("t", () => assert.equal(1, 2));')]).status, 0);
  writeFileSync(join(d, "src", "old.ts"), "export const a = 2;\n"); const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, JSON.stringify(r.stdout));
});
