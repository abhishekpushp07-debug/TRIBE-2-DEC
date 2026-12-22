import assert from "node:assert/strict";
import { test } from "node:test";
import * as storage from "../dist/src/suppliers/storage.js";

const min = 5 * 1024 * 1024;
const max = 5_000_000_000_000;
const empty = { truncated: false, parts: [] };

test("P002-A.STORE multipart plan covers the bytes through 5 TB within 10000 parts", () => {
  assert.equal(typeof storage.resumeUpload, "function");
  for (const bytes of [min - 1, max + 1, 1.5 * min + 0.5, NaN, Infinity]) {
    assert.deepEqual(storage.resumeUpload(bytes, empty), { kind: "invalid" });
  }
  for (const bytes of [min, min + 1, min * 2, min * 10000, min * 10000 + 1, max]) {
    const plan = storage.resumeUpload(bytes, empty);
    assert.equal(plan.kind, "parts");
    const { partBytes, lastBytes, totalParts, missing } = plan;
    assert.equal(partBytes, bytes <= min * 10000 ? min : Math.ceil(bytes / 10000));
    assert.ok(totalParts >= 1 && totalParts <= 10000);
    assert.ok(lastBytes > 0 && lastBytes <= partBytes);
    assert.equal((totalParts - 1) * partBytes + lastBytes, bytes);
    assert.deepEqual(
      missing,
      Array.from({ length: totalParts }, (_, i) => i + 1),
    );
  }
});

test("P002-A.STORE multipart resume keeps only gaps in a complete listing", () => {
  assert.equal(typeof storage.resumeUpload, "function");
  const parts = Object.freeze([
    { number: 4, bytes: 7 },
    { number: 2, bytes: min },
  ]);
  const bytes = min * 3 + 7;
  const expected = { kind: "parts", partBytes: min, lastBytes: 7, totalParts: 4 };
  assert.deepEqual(storage.resumeUpload(bytes, { truncated: false, parts }), {
    ...expected,
    missing: [1, 3],
  });
  const full = [...parts, { number: 3, bytes: min }, { number: 1, bytes: min }];
  assert.deepEqual(storage.resumeUpload(bytes, { truncated: false, parts: full }), {
    ...expected,
    missing: [],
  });
  const huge = storage.resumeUpload(max, {
    truncated: false,
    parts: [{ number: 10000, bytes: 500_000_000 }],
  });
  assert.equal(huge.kind, "parts");
  assert.equal(huge.missing.length, 9999);
  assert.equal(huge.missing.at(-1), 9999);
});

test("P002-A.STORE multipart resume refuses a partial or inconsistent listing", () => {
  assert.equal(typeof storage.resumeUpload, "function");
  const part = { number: 1, bytes: min };
  const bytes = min + 1;
  const unavailable = { kind: "unavailable" };
  assert.deepEqual(storage.resumeUpload(bytes, { parts: [] }), unavailable);
  assert.deepEqual(storage.resumeUpload(bytes, { truncated: true, parts: [part] }), unavailable);
  for (const parts of [
    [part, part],
    [part, part, part],
    [{ number: 1, bytes: min - 1 }],
    [{ number: 2, bytes: min }],
    [{ number: 2, bytes: 0 }],
    [{ number: 2, bytes: 2 }],
    ...[0, -1, 3, 1.5, NaN].map((number) => [{ number, bytes: min }]),
  ]) {
    assert.deepEqual(storage.resumeUpload(bytes, { truncated: false, parts }), unavailable);
  }
});
