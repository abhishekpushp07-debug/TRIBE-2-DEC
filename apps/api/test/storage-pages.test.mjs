import assert from "node:assert/strict";
import { test } from "node:test";
import * as storage from "../dist/src/suppliers/storage.js";

// TEST-DOUBLE(provider=spaces, paid=yes) Local normalized part pages.
const bucket = "local-parts";
const key = "b6".repeat(16);
const uploadId = "fixture+/=&%2B";
const identity = { bucket, key, uploadId };
const unit = 5 * 1024 * 1024;
const digest = Buffer.alloc(32, 6).toString("base64");
const other = Buffer.alloc(32, 3).toString("base64");
const record = { key, uploadId, bytes: 3 * unit + 9, checksums: [digest, other, digest, other] };
const first = {
  ...identity,
  truncated: true,
  next: 1,
  parts: [{ number: 1, bytes: unit, checksum: digest }],
};
const last = { ...identity, truncated: false, parts: [{ number: 4, bytes: 9, checksum: other }] };
const current = () => Promise.resolve(true);
const sign = () => Promise.reject(new Error("unexpected signer call"));

test("P002-A.STORE paged resume snapshots identity and grants only gaps", async () => {
  assert.equal(typeof storage.loadPrivateParts, "function");
  const upload = { ...record };
  const part = { number: 1, bytes: unit, checksum: digest };
  /** @type {unknown[]} */
  const requests = [];
  const result = await storage.loadPrivateParts(bucket, upload, {
    current,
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
    { parts: [{ number: 4, bytes: 9, checksum: other }], next: 4 },
  ]) {
    let reads = 0;
    const list = () => Promise.resolve(++reads === 1 ? { ...first, ...bad } : last);
    assert.deepEqual(await storage.loadPrivateParts(bucket, record, { list, sign, current }), {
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
        { number: 3, bytes: unit, checksum: digest },
        { number: 2, bytes: unit, checksum: other },
      ],
    },
    { parts: [{ number: 4, bytes: unit, checksum: other }] },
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
    assert.deepEqual(await storage.loadPrivateParts(bucket, record, { list, sign, current }), {
      kind: "unavailable",
    });
    assert.equal(reads, 2);
  }
});

const stored = { bytes: unit, checksum: digest };

test("P002-A.STORE paged resume bounds work before the first and last read", async () => {
  assert.equal(typeof storage.loadPrivateParts, "function");
  let reads = 0;
  const list = () => {
    const start = reads++ * 1000;
    const parts = Array.from({ length: 1000 }, (_, i) => ({ ...stored, number: start + i + 1 }));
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
      await storage.loadPrivateParts(bucket, { ...record, ...bad }, { list, sign, current }),
      { kind: "invalid" },
    );
  }
  assert.equal(reads, 0);
  const upload = {
    ...record,
    bytes: unit * 10000,
    checksums: Array.from({ length: 10000 }, () => digest),
  };
  const full = await storage.loadPrivateParts(bucket, upload, { list, sign, current });
  assert.equal(full.kind, "parts");
  assert.deepEqual(full.missing, []);
  assert.equal(reads, 10);
  const empty = await storage.loadPrivateParts(bucket, record, {
    sign,
    current,
    list: () => Promise.resolve({ ...last, parts: [] }),
  });
  assert.equal(empty.kind, "parts");
  assert.deepEqual(empty.missing, [1, 2, 3, 4]);
});

test("P002-A.STORE paged grants validate every expected digest before any listing", async () => {
  let reads = 0;
  const list = () => {
    reads++;
    return Promise.resolve(last);
  };
  const missing = { ...record };
  Reflect.deleteProperty(missing, "checksums");
  const sparse = [...record.checksums];
  Reflect.deleteProperty(sparse, 1);
  const inputs = [
    missing,
    { ...record, checksums: sparse },
    { ...record, checksums: [digest, other, digest] },
    { ...record, checksums: [...record.checksums, other] },
    { ...record, checksums: [digest, other, digest, "broken"] },
  ];
  const replies = await Promise.all(
    inputs.map((upload) => storage.loadPrivateParts(bucket, upload, { list, sign, current })),
  );
  assert.equal(reads, 0);
  for (const reply of replies) assert.deepEqual(reply, { kind: "invalid" });
});

test("P002-A.STORE paged grants stop at the first conflicting checksum", async () => {
  let reads = 0;
  const list = () => {
    reads++;
    return Promise.resolve({ ...first, parts: [{ number: 1, bytes: unit, checksum: other }] });
  };
  const bad = await storage.loadPrivateParts(bucket, record, { list, sign, current });
  assert.equal(reads, 1);
  assert.deepEqual(bad, { kind: "unavailable" });
  const tail = () => Promise.resolve({ ...last, parts: [{ number: 4, bytes: 9 }] });
  assert.deepEqual(await storage.loadPrivateParts(bucket, record, { list: tail, sign, current }), {
    kind: "unavailable",
  });
});

test("P002-A.STORE paged grants retain each digest across reads and retries", async () => {
  const upload = structuredClone(record);
  /** @type {string[]} */
  const digests = [];
  const session = await storage.loadPrivateParts(bucket, upload, {
    current,
    list({ after }) {
      upload.checksums[1] = digest;
      upload.checksums[3] = digest;
      return Promise.resolve(after === 0 ? first : last);
    },
    sign({ headers }) {
      digests.push(headers["x-amz-checksum-sha256"]);
      return Promise.reject(new Error("offline"));
    },
  });
  assert.equal(session.kind, "parts");
  assert.deepEqual(session.missing, [2, 3]);
  assert.deepEqual(await session.grant(2, digest), { kind: "invalid" });
  assert.deepEqual(await session.grant(3, other), { kind: "invalid" });
  assert.deepEqual(digests, []);
  const requests = [session.grant(2, other), session.grant(3, digest), session.grant(2, other)];
  for (const reply of await Promise.all(requests)) assert.deepEqual(reply, { kind: "unavailable" });
  assert.deepEqual(digests, [other, digest, other]);
});
