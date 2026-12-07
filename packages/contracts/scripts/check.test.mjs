// The check must fail on planted drift and pass when clean (REQ-1108/1109).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ROOT = join(import.meta.dirname, "..");
const run = (dir) => spawnSync(process.execPath, [join(ROOT, "scripts", "check.mjs")], { env: { ...process.env, CONTRACT_DIR: dir }, encoding: "utf8" });
const copy = () => { const d = mkdtempSync(join(tmpdir(), "contract-")); cpSync(join(ROOT, "openapi.json"), join(d, "openapi.json")); cpSync(join(ROOT, "src"), join(d, "src"), { recursive: true }); return d; };
test("contract check: clean prints [] and exits 0", () => { const r = run(ROOT); assert.equal(r.stdout.trim(), "[]"); assert.equal(r.status, 0); });
test("contract check: a planted operation in openapi.json is named and fails", () => {
  const d = copy(); const doc = JSON.parse(readFileSync(join(d, "openapi.json"), "utf8"));
  doc.paths["/api/planted"] = { get: { operationId: "getPlanted", responses: {} } };
  writeFileSync(join(d, "openapi.json"), JSON.stringify(doc));
  const r = run(d); assert.equal(r.status, 1); assert.match(r.stdout, /in openapi.json, not in code: GET \/api\/planted getPlanted/);
});
test("contract check: a hand-edited client fails", () => {
  const d = copy(); writeFileSync(join(d, "src", "client.gen.ts"), readFileSync(join(d, "src", "client.gen.ts"), "utf8") + "\n// edit\n");
  const r = run(d); assert.equal(r.status, 1); assert.match(r.stdout, /client.gen.ts is not generated/);
});
