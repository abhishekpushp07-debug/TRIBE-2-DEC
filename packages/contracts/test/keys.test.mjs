import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import document from "../openapi.json" with { type: "json" };

const commands = [
  document.paths["/api/v1/auth/start"],
  document.paths["/api/v1/auth/callback"],
  document.paths["/api/v1/me/sessions/revoke"],
  document.paths["/api/v1/me/session/end"],
  document.paths["/api/v1/recovery-requests"],
  document.paths["/api/v1/me/draft-probes"],
];
const pattern = "^[A-Za-z0-9_-]+$";

test("P002-A.H all six command inputs publish the API header rule", async () => {
  const expected = {
    name: "Idempotency-Key",
    in: "header",
    required: true,
    schema: { type: "string", minLength: 8, maxLength: 128, pattern },
  };
  for (const item of commands) {
    assert.deepEqual(
      item.post.parameters.filter((p) => p.name === expected.name),
      [expected],
    );
  }
  const { idempotencyHeader } = await import("../../../apps/api/src/inputs/api.ts");
  assert.deepEqual(idempotencyHeader, expected);
});

test("P002-A.H the API validates original values without coercion or trimming", async () => {
  const schema = document.paths["/api/v1/me/session/end"].post.parameters[0]?.schema;
  assert.ok(schema && "pattern" in schema);
  const { isIdempotencyKey } = await import("../../../apps/api/src/inputs/api.ts");
  for (const key of ["Aa39_-cz", "x".repeat(128)]) assert.ok(isIdempotencyKey(key));
  for (const value of [
    undefined,
    null,
    12345678,
    ["Aa39_-cz"],
    {},
    "",
    "x".repeat(7),
    "x".repeat(129),
    " abcdefgh",
    "abcdefgh ",
    "abcdefgh\n",
    "abcdefgh,xyz",
    "नमस्ते-०१",
    "abcdefgh/xyz",
  ]) {
    assert.equal(isIdempotencyKey(value), false);
  }
});

test("P002-A.H the Kotlin validator is generated from consistent command headers", async () => {
  const file = new URL("../src/kotlin/IdempotencyKey.kt", import.meta.url);
  const source = await readFile(file, "utf8").catch(() => {
    assert.fail("Generate the Kotlin header validator");
  });
  const { generateKeyValidator } = await import("../../../scripts/contracts/kotlin.ts");
  assert.equal(generateKeyValidator(document), source);
  const changed = structuredClone(document);
  const header = changed.paths["/api/v1/me/session/end"].post.parameters[0];
  assert.ok(header);
  header.schema.maxLength = 300;
  assert.throws(() => generateKeyValidator(changed), {
    message: "Inconsistent or unsupported Idempotency-Key header contract.",
  });
});
