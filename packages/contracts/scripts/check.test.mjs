// The check must fail on planted drift and pass when clean (REQ-1108/1109).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as lib from "./lib.mjs";
import { readContract } from "../../../scripts/contracts/model.ts";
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
// VD-713.05: an answer that shows a drama, by a card or by episodes to play, says whether AI made it.
test("VD-713.05 an answer that shows a drama and leaves out whether AI made it fails the check", () => {
  const walk = (node, each) => { if (typeof node !== "object" || node === null) return; each(node); for (const part of Object.values(node)) walk(part, each); };
  const places = (doc) => { const found = []; walk(doc.paths, (s) => { if (s.properties?.ai_made && s.required?.includes("ai_made")) found.push(s); }); return found; };
  const read = () => JSON.parse(readFileSync(join(ROOT, "openapi.json"), "utf8"));
  const all = places(read()).length;
  assert.ok(all >= 20, `${all} answers say it`);
  assert.deepEqual(lib.unlabelled(read()), []);
  for (let n = 0; n < all; n++) {
    const doc = read(); const place = places(doc)[n];
    place.required = place.required.filter((name) => name !== "ai_made");
    assert.equal(lib.unlabelled(doc).length, 1, JSON.stringify(place).slice(0, 200));
    if (n > 0) continue;
    const d = copy(); writeFileSync(join(d, "openapi.json"), JSON.stringify(doc));
    const r = run(d); assert.equal(r.status, 1); assert.match(r.stdout, /shows a drama and does not say whether AI made it: POST \/api\/v1\/dramas/);
  }
});
// VD-714.04: a new name answers 200, or 202 while a person has to look at it; both hold the channel.
test("VD-714.04 a second good answer is one with the first when both hold the same, and is refused otherwise", () => {
  const doc = JSON.parse(readFileSync(join(ROOT, "openapi.json"), "utf8"));
  const { responses } = doc.paths["/api/v1/me/channel"].patch;
  responses["202"] = responses["200"];
  assert.doesNotThrow(() => readContract(doc));
  responses["202"] = { description: "Another", content: { "application/json": { schema: { type: "object", properties: {} } } } };
  assert.throws(() => readContract(doc), /editChannel: the answers 200,202/);
});
