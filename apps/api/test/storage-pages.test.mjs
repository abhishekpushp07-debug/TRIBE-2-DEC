import assert from "node:assert/strict";
import { test } from "node:test";
import * as storage from "../dist/src/suppliers/storage.js";

// TEST-DOUBLE(provider=spaces, paid=yes) Local normalized part pages.
const bucket = "local-parts";
const key = "b6".repeat(16);
const uploadId = "fixture+/=&%2B";
const identity = { bucket, key, uploadId };
const unit = 5 * 1024 * 1024;
const record = { key, uploadId, bytes: 3 * unit + 9 };
const first = { ...identity, truncated: true, next: 1, parts: [{ number: 1, bytes: unit }] };
const last = { ...identity, truncated: false, parts: [{ number: 4, bytes: 9 }] };
const sign = () => Promise.reject(new Error("unexpected signer call"));

test("P002-A.STORE paged resume snapshots identity and grants only gaps", async () => {
  assert.equal(typeof storage.loadPrivateParts, "function");
  const upload = { ...record };
  const part = { number: 1, bytes: unit };
  /** @type {unknown[]} */
  const requests = [];
  const result = await storage.loadPrivateParts(bucket, upload, {
    list(request) {
      requests.push(request);
      upload.key = "ef".repeat(16);
      upload.uploadId = "changed";
      upload.bytes = 0;
      if (requests.length === 1) return Promise.resolve({ ...first, parts: [part] });
      part.number = 2;
      return Promise.resolve(last);
    },
    sign(request) {
      requests.push(request);
      return Promise.reject(new Error("offline"));
    },
  });
  assert.deepEqual(requests, [
    { ...identity, after: 0 },
    { ...identity, after: 1 },
  ]);
  assert.equal(result.kind, "parts");
  assert.deepEqual(result.missing, [2, 3]);
  const digest = Buffer.alloc(32, 6).toString("base64");
  for (const number of [1, 4])
    assert.deepEqual(await result.grant(number, digest), { kind: "invalid" });
  assert.equal(requests.length, 2);
  assert.deepEqual(await result.grant(3, digest), { kind: "unavailable" });
  assert.equal(requests.length, 3);
  assert.deepEqual(requests.at(-1), {
    ...identity,
    partNumber: 3,
    expiresIn: 300,
    headers: { "content-length": String(unit), "x-amz-checksum-sha256": digest },
  });
});

test("P002-A.STORE paged resume rejects broken and mixed responses immediately", async () => {
  assert.equal(typeof storage.loadPrivateParts, "function");
  for (const bad of [
    { key: "cd".repeat(16) },
    { uploadId: "different" },
    { bucket: "elsewhere" },
    { next: 0 },
    { next: 2 },
    { next: undefined },
    { truncated: undefined },
    { truncated: false },
    { parts: [] },
    { parts: [], next: 0 },
    { parts: [{ number: 1, bytes: 8 }] },
    { parts: [{ number: 1.5, bytes: unit }], next: 1.5 },
    { parts: [{ number: 4, bytes: 9 }], next: 4 },
  ]) {
    let reads = 0;
    const list = () => Promise.resolve(++reads === 1 ? { ...first, ...bad } : last);
    assert.deepEqual(await storage.loadPrivateParts(bucket, record, { list, sign }), {
      kind: "unavailable",
    });
    assert.equal(reads, 1);
  }
});

test("P002-A.STORE paged resume discards partial work on a bad second page", async () => {
  assert.equal(typeof storage.loadPrivateParts, "function");
  for (const bad of [
    { parts: first.parts },
    { parts: [{ number: 5, bytes: unit }] },
    {
      parts: [
        { number: 3, bytes: unit },
        { number: 2, bytes: unit },
      ],
    },
    { parts: [{ number: 4, bytes: unit }] },
    { truncated: undefined },
    { uploadId: "different" },
    null,
  ]) {
    let reads = 0;
    const list = () => {
      if (++reads === 1) return Promise.resolve(first);
      if (bad === null) return Promise.reject(new Error("private provider detail"));
      return Promise.resolve({ ...last, ...bad });
    };
    assert.deepEqual(await storage.loadPrivateParts(bucket, record, { list, sign }), {
      kind: "unavailable",
    });
    assert.equal(reads, 2);
  }
});

test("P002-A.STORE paged resume bounds work before the first and last read", async () => {
  assert.equal(typeof storage.loadPrivateParts, "function");
  let reads = 0;
  const list = () => {
    const start = reads++ * 1000;
    const parts = Array.from({ length: 1000 }, (_, i) => ({ number: start + i + 1, bytes: unit }));
    if (reads >= 10) return Promise.resolve({ ...last, parts });
    return Promise.resolve({ ...first, parts, next: start + 1000 });
  };
  for (const bad of [
    { key: "bad" },
    { uploadId: " " },
    { bytes: 1 },
    { bytes: 5_000_000_000_001 },
  ]) {
    assert.deepEqual(
      await storage.loadPrivateParts(bucket, { ...record, ...bad }, { list, sign }),
      { kind: "invalid" },
    );
  }
  assert.equal(reads, 0);
  const upload = { ...record, bytes: unit * 10000 };
  const full = await storage.loadPrivateParts(bucket, upload, { list, sign });
  assert.equal(full.kind, "parts");
  assert.deepEqual(full.missing, []);
  assert.equal(reads, 10);
  const empty = await storage.loadPrivateParts(bucket, record, {
    sign,
    list: () => Promise.resolve({ ...last, parts: [] }),
  });
  assert.equal(empty.kind, "parts");
  assert.deepEqual(empty.missing, [1, 2, 3, 4]);
});
