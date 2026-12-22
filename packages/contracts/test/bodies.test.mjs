import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  NumberChangeInput,
  PinChangeInput,
  PinResetInput,
  RecoveryInput,
  SignInInput,
  SignUpInput,
  StartInput,
  validate,
  VerifyInput,
} from "@tribe/validators";
import document from "../openapi.json" with { type: "json" };

const root = join(import.meta.dirname, "..");
const paths = document.paths;
const signUpBody = paths["/api/v1/auth/sign-up"].post.requestBody;

test("P002-A.F account bodies come from the strict input schemas", () => {
  const cases = /** @type {const} */ ([
    [paths["/api/v1/auth/start"].post, StartInput],
    [paths["/api/v1/auth/verify"].post, VerifyInput],
    [paths["/api/v1/auth/sign-up"].post, SignUpInput],
    [paths["/api/v1/auth/sign-in"].post, SignInInput],
    [paths["/api/v1/auth/pin-reset"].post, PinResetInput],
    [paths["/api/v1/me/pin"].post, PinChangeInput],
    [paths["/api/v1/me/number"].post, NumberChangeInput],
    [paths["/api/v1/recovery-requests"].post, RecoveryInput],
  ]);
  for (const [{ requestBody }, input] of cases) {
    assert.equal(requestBody.required, true);
    const expected = input.toJSONSchema({ io: "input" });
    delete expected.$schema;
    assert.deepEqual(requestBody.content["application/json"].schema, expected);
  }
});

test("P002-A.F a sign-up says the birth date and the terms it saw; nothing extra is accepted", () => {
  const { schema } = signUpBody.content["application/json"];
  assert.deepEqual(schema.required, ["challengeId", "device", "pin", "birthDate", "termsVersion"]);
  assert.equal(schema.additionalProperties, false);
  const valid = {
    challengeId: crypto.randomUUID(),
    device: "d".repeat(43),
    pin: "480913",
    birthDate: "1990-05-14",
    termsVersion: "2026-12",
  };
  for (const extra of [{}, { shared: true }, { deviceName: "Redmi 12" }]) {
    assert.ok(SignUpInput.safeParse({ ...valid, ...extra }).success);
  }
  const refused = [
    { birthDate: "14-05-1990" },
    { birthDate: "1990-02-30" },
    { birthDate: undefined },
    { adult: true },
    { termsVersion: "2020-01" },
    { pin: "48091" },
    { deviceName: "a\u0000b" },
    { accountId: "x" },
  ];
  for (const extra of refused) {
    assert.equal(SignUpInput.safeParse({ ...valid, ...extra }).success, false);
  }
  const bound = { kind: "bound", phone: "+919000000002", device: valid.device, pin: valid.pin };
  assert.ok(SignInInput.safeParse(bound).success);
  assert.equal(SignInInput.safeParse({ ...bound, shared: true }).success, false);
});

test("P002-A.F an obsolete sign-up request fails drift even with unchanged clients", (t) => {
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
  const request = older.paths["/api/v1/auth/sign-up"].post.requestBody;
  Reflect.deleteProperty(request.content["application/json"].schema.properties, "shared");
  writeFileSync(join(dir, "openapi.json"), JSON.stringify(older, null, 2));
  cpSync(join(root, "src"), join(dir, "src"), { recursive: true });
  const drift = check(dir);
  assert.equal(drift.status, 1, drift.stderr);
  assert.match(drift.stdout, /^\["openapi\.json differs[^"]+"\]\s*$/u);
});

test("VD-121.02 one number typed in any form is one number, and only Indian mobiles are taken", () => {
  const { device } = { device: "d".repeat(43) };
  const typed = (/** @type {string} */ phone) =>
    validate(StartInput, { phone, device, purpose: "sign_in" });
  const forms = ["98765 43210", "09876543210", "+91 9876543210", "919876543210", "९८७६५४३२१०"];
  for (const form of forms) {
    assert.partialDeepStrictEqual(typed(form), { ok: true, value: { phone: "+919876543210" } });
  }
  for (const wrong of ["98765", "011 2345 6789", "+1 987 654 3210", "+919876543210000", ""]) {
    assert.partialDeepStrictEqual(typed(wrong), { ok: false, issues: [{ path: "phone" }] });
  }
});
