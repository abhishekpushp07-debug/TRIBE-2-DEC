import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { AuthStartInput, AuthCallbackInput, RecoveryInput, validate } from "@tribe/validators";
import document from "../openapi.json" with { type: "json" };

const root = join(import.meta.dirname, "..");
const startBody = document.paths["/api/v1/auth/start"].post.requestBody;
const callbackBody = document.paths["/api/v1/auth/callback"].post.requestBody;
const recoveryBody = document.paths["/api/v1/recovery-requests"].post.requestBody;

test("P002-A.F account bodies come from the three strict input schemas", () => {
  const cases = /** @type {const} */ ([
    [startBody, AuthStartInput],
    [callbackBody, AuthCallbackInput],
    [recoveryBody, RecoveryInput],
  ]);
  for (const [request, input] of cases) {
    assert.equal(request.required, true);
    const expected = input.toJSONSchema({ io: "input" });
    delete expected.$schema;
    assert.equal(expected.additionalProperties, false);
    assert.deepEqual(request.content["application/json"].schema, expected);
  }
});

test("P002-A.F shared devices and login hints are optional with strict wire types", () => {
  const start = startBody.content["application/json"].schema;
  const callback = callbackBody.content["application/json"].schema;
  assert.deepEqual(callback.properties.shared, { type: "boolean" });
  assert.deepEqual(callback.required, ["state", "code", "codeVerifier"]);
  assert.deepEqual(start.required, [
    "clientId",
    "returnRoute",
    "codeChallenge",
    "codeChallengeMethod",
  ]);
  assert.deepEqual(start.properties.loginHint, { type: "string", maxLength: 80 });
  assert.equal(start.properties.codeChallengeMethod.const, "S256");
  const valid = { state: "s".repeat(16), code: "c".repeat(8), codeVerifier: "v".repeat(43) };
  for (const extra of [{}, { shared: true }, { shared: false }]) {
    assert.ok(AuthCallbackInput.safeParse({ ...valid, ...extra }).success);
  }
  for (const extra of [{ shared: "true" }, { shared: null }, { unknown: false }]) {
    assert.equal(AuthCallbackInput.safeParse({ ...valid, ...extra }).success, false);
  }
});

test("P002-A.F an obsolete callback request fails drift even with unchanged clients", (t) => {
  /** @param {string} directory */
  function check(directory) {
    return spawnSync(process.execPath, [join(root, "scripts/check.mjs")], {
      env: { ...process.env, CONTRACT_DIR: directory },
      encoding: "utf8",
    });
  }
  const clean = check(root);
  assert.equal(clean.status, 0, clean.stdout);
  assert.equal(clean.stdout.trim(), "[]");
  const dir = mkdtempSync(join(tmpdir(), "body-drift-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const older = structuredClone(document);
  const request = older.paths["/api/v1/auth/callback"].post.requestBody;
  Reflect.deleteProperty(request.content["application/json"].schema.properties, "shared");
  writeFileSync(join(dir, "openapi.json"), JSON.stringify(older, null, 2));
  cpSync(join(root, "src"), join(dir, "src"), { recursive: true });
  const drift = check(dir);
  assert.equal(drift.status, 1, drift.stderr);
  assert.match(drift.stdout, /^\["openapi\.json differs[^"]+"\]\s*$/u);
});

test("P002-A.H recovery notes preserve all storable Unicode at the 500 point boundary", () => {
  const field = recoveryBody.content["application/json"].schema.properties.note;
  assert.equal(field.maxLength, 500);
  const input = { email: "sample@example.test" };
  for (const note of ["x\u0000y", "\ud800", "x\udc00", "\ud800\ud800"]) {
    assert.deepEqual(validate(RecoveryInput, { ...input, note }), {
      ok: false,
      issues: [{ path: "note", code: "invalid_format" }],
    });
  }
  const full = "क".repeat(499) + "📖";
  for (const note of ["", "  नमस्ते\n🌼 � ", full]) {
    const value = { ...input, note };
    assert.deepEqual(validate(RecoveryInput, value), { ok: true, value });
  }
  assert.deepEqual(validate(RecoveryInput, { ...input, note: full + "क" }), {
    ok: false,
    issues: [{ path: "note", code: "too_big" }],
  });
});
