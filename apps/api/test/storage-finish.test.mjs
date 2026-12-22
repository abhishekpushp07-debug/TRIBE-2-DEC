import assert from "node:assert/strict";
import { test } from "node:test";
import * as storage from "../dist/src/suppliers/storage.js";

// TEST-DOUBLE(provider=spaces, paid=yes) Normalized receipts. No SDK or object transfer.
const bucket = "private-fixture";
const key = "d1".repeat(16);
const uploadId = "local+/=";
const target = { bucket, key, uploadId };
const bytes = 5 * 1024 * 1024;
const a = Buffer.alloc(32, 7).toString("base64");
const b = Buffer.alloc(32, 8).toString("base64");
const record = { key, uploadId, bytes: bytes + 1, checksums: [a, b] };
const head = { number: 1, bytes, checksum: a, etag: '"first"' };
const tail = { number: 2, bytes: 1, checksum: b, etag: '"second-2"' };
const first = { ...target, truncated: true, next: 1, parts: [head] };
const last = { ...target, truncated: false, parts: [tail] };

test("P002-A.STORE completion snapshots the upload and its expected checksums", async () => {
  assert.equal(typeof storage.preparePrivateCompletion, "function");
  const upload = structuredClone(record);
  const part = { ...head };
  /** @type {unknown[]} */
  const requests = [];
  const result = await storage.preparePrivateCompletion(bucket, upload, (request) => {
    requests.push(request);
    if (requests.length === 1) {
      upload.uploadId = "other";
      upload.key = "00".repeat(16);
      upload.checksums[1] = a;
      return Promise.resolve({ ...first, parts: [part] });
    }
    part.etag = "changed";
    return Promise.resolve(last);
  });
  assert.deepEqual(requests, [
    { ...target, after: 0 },
    { ...target, after: 1 },
  ]);
  assert.deepEqual(result, {
    kind: "manifest",
    ...target,
    parts: [
      { partNumber: 1, etag: head.etag },
      { partNumber: 2, etag: tail.etag },
    ],
  });
});

test("P002-A.STORE completion refuses incomplete server records before I/O", async () => {
  assert.equal(typeof storage.preparePrivateCompletion, "function");
  let reads = 0;
  const list = () => {
    reads++;
    return Promise.resolve(last);
  };
  for (const change of [
    { key: "other" },
    { uploadId: "" },
    { bytes: 8 },
    { checksums: [a] },
    { checksums: [a, b, b] },
    { checksums: [a, "broken"] },
    { checksums: [a, b.slice(0, -1)] },
  ]) {
    assert.deepEqual(
      await storage.preparePrivateCompletion(bucket, { ...record, ...change }, list),
      { kind: "invalid" },
    );
  }
  assert.equal(reads, 0);
});

test("P002-A.STORE completion requires each checksum and opaque receipt", async () => {
  assert.equal(typeof storage.preparePrivateCompletion, "function");
  for (const change of [
    { checksum: a },
    { checksum: undefined },
    { etag: undefined },
    { etag: "   " },
    { etag: "broken\nline" },
    { bytes: 2 },
  ]) {
    const list = () => Promise.resolve({ ...last, parts: [head, { ...tail, ...change }] });
    assert.deepEqual(await storage.preparePrivateCompletion(bucket, record, list), {
      kind: "unavailable",
    });
  }
});

test("P002-A.STORE completion returns no manifest for a broken or incomplete listing", async () => {
  assert.equal(typeof storage.preparePrivateCompletion, "function");
  for (const page of [
    last,
    { ...last, parts: [head] },
    { ...last, parts: [head, head] },
    { ...last, parts: [tail, head] },
    { ...last, parts: [head, tail], uploadId: "other" },
    { ...last, parts: [head, tail], truncated: true },
    null,
  ]) {
    let reads = 0;
    const list = () => {
      if (page) return Promise.resolve(page);
      if (++reads === 1) return Promise.resolve(first);
      return Promise.reject(new Error("private detail"));
    };
    assert.deepEqual(await storage.preparePrivateCompletion(bucket, record, list), {
      kind: "unavailable",
    });
  }
});

test("P002-A.STORE completion permits a single full part", async () => {
  assert.equal(typeof storage.preparePrivateCompletion, "function");
  const upload = { key, uploadId, bytes, checksums: [a] };
  const list = () => Promise.resolve({ ...last, parts: [head] });
  assert.deepEqual(await storage.preparePrivateCompletion(bucket, upload, list), {
    kind: "manifest",
    ...target,
    parts: [{ partNumber: 1, etag: head.etag }],
  });
});
