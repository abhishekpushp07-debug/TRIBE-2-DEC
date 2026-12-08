// P005 X (Q-1401): the planted-failure suite catches all seven planted faults.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
const S = join(import.meta.dirname, "..");
test("X planted failures: overlap missing, import-error red log, skipped test, unlabelled number, planted secret, planted email, code before red: all caught", () => {
  const e = { ...process.env }; delete e.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, [join(S, "planted.mjs")], { encoding: "utf8", env: e, timeout: 120_000 });
  assert.equal(r.status, 0, JSON.stringify(String(r.stdout + r.stderr).slice(0, 400)));
  const j = JSON.parse(r.stdout.trim().split("\n").pop());
  assert.deepEqual(j.rows.map((x) => x.fault), ["overlap missing", "import-error red log", "skipped test", "unlabelled number", "planted secret", "planted email", "code before red", "secret in the repo fails make scans"]);
  assert.equal(j.not_caught, 0); assert.ok(j.rows.every((x) => x.caught === true));
});
