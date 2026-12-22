import assert from "node:assert/strict";
import { test } from "node:test";
import * as storage from "../dist/src/suppliers/storage.js";

// TEST-DOUBLE(provider=spaces, paid=yes) Offline grants. No bucket is contacted.
const bucket = "tribe-local-test";
const key = "cf".repeat(16);
const uploadId = "fixture+/=&%2B";
const size = 5 * 1024 * 1024;
const digest = Buffer.alloc(32, 7).toString("base64");
const other = Buffer.alloc(32, 9).toString("base64");
const current = () => Promise.resolve(true);
const bound = "content-length;host;x-amz-checksum-sha256";
const record = {
  key,
  uploadId,
  bytes: size * 2 + 3,
  checksums: [digest, other, digest],
  listing: { truncated: false, parts: [{ number: 2, bytes: size, checksum: other }] },
};

/** @param {number} number */
function queryFor(number) {
  return new URLSearchParams({
    uploadId,
    partNumber: String(number),
    "X-Amz-SignedHeaders": bound,
    "X-Amz-Expires": "300",
    "X-Amz-Signature": "fixture",
  });
}

/** @param {URLSearchParams} query @param {string} [target] */
function link(query, target = key) {
  return "https://" + bucket + ".blr1.digitaloceanspaces.com/" + target + "?" + query.toString();
}

test("P002-A.STORE missing part grants use the original key and exact byte counts", async () => {
  assert.equal(typeof storage.privateParts, "function");
  /** @type {unknown[]} */
  const requests = [];
  const snapshot = { ...record };
  const session = storage.privateParts(bucket, snapshot, {
    current,
    sign(request) {
      requests.push(request);
      return Promise.resolve(link(queryFor(request.partNumber)));
    },
  });
  assert.equal(session.kind, "parts");
  snapshot.key = "ef".repeat(16);
  snapshot.uploadId = "replacement";
  const numbers = [3, 1, 3];
  const replies = await Promise.all(numbers.map((number) => session.grant(number, digest)));
  assert.equal(requests.length, numbers.length);
  for (const [i, partNumber] of numbers.entries()) {
    const headers = {
      "content-length": String(partNumber === 3 ? 3 : size),
      "x-amz-checksum-sha256": digest,
    };
    assert.deepEqual(requests[i], { bucket, key, uploadId, partNumber, expiresIn: 300, headers });
    assert.deepEqual(replies[i], {
      kind: "private-part",
      url: link(queryFor(partNumber)),
      headers,
    });
  }
});

test("P002-A.STORE missing part grants never sign present, invalid or unlisted requests", async () => {
  assert.equal(typeof storage.privateParts, "function");
  let calls = 0;
  function sign() {
    calls++;
    return Promise.resolve(link(queryFor(1)));
  }
  for (const bad of [{ key: "user" }, { uploadId: " " }, { uploadId: "abc\n" }, { bytes: 0 }]) {
    assert.deepEqual(storage.privateParts(bucket, { ...record, ...bad }, { sign, current }), {
      kind: "invalid",
    });
  }
  const listing = { truncated: true, parts: [] };
  assert.deepEqual(storage.privateParts(bucket, { ...record, listing }, { sign, current }), {
    kind: "unavailable",
  });
  const session = storage.privateParts(bucket, record, { sign, current });
  assert.equal(session.kind, "parts");
  const refused = await Promise.all([
    ...[0, 2, 4, 1.5, NaN].map((n) => session.grant(n, digest)),
    session.grant(2, other),
    session.grant(1, "bad"),
  ]);
  for (const reply of refused) assert.deepEqual(reply, { kind: "invalid" });
  assert.equal(calls, 0);
});

test("P002-A.STORE missing part grants require exactly the signed multipart operation", async () => {
  assert.equal(typeof storage.privateParts, "function");
  const urls = [
    link(queryFor(1), "ab".repeat(16)),
    link(queryFor(1)).replace(".blr1.", ".blr1.cdn."),
  ];
  for (const [name, value] of Object.entries({
    uploadId: "other",
    partNumber: "01",
    "X-Amz-Expires": "301",
    "X-Amz-Signature": "",
    "X-Amz-SignedHeaders": "content-length;host",
  })) {
    const query = queryFor(1);
    query.append(name, value);
    urls.push(link(query));
    query.set(name, value);
    urls.push(link(query));
    query.delete(name);
    urls.push(link(query));
  }
  const replies = await Promise.all(
    [...urls, null].map((url) => {
      const session = storage.privateParts(bucket, record, {
        current,
        sign: () => (url === null ? Promise.reject(new Error("offline")) : Promise.resolve(url)),
      });
      assert.equal(session.kind, "parts");
      return session.grant(1, digest);
    }),
  );
  for (const reply of replies) assert.deepEqual(reply, { kind: "unavailable" });
});

test("P002-A.STORE single uploads refuse part coordinates", async () => {
  for (const field of ["uploadId", "partNumber"]) {
    const upload = storage.privateUploads(bucket, ({ key: target }) => {
      const query = queryFor(1);
      query.set("X-Amz-SignedHeaders", "content-length;host;x-amz-acl;x-amz-checksum-sha256");
      query.delete(field);
      return Promise.resolve(link(query, target));
    });
    assert.deepEqual(await upload(1, digest), { kind: "unavailable" });
  }
});

test("P002-A.STORE complete inventory rejects conflicting receipts before signing", () => {
  const sign = () => Promise.reject(new Error("unexpected signer call"));
  for (const checksum of [undefined, digest]) {
    const listing = { truncated: false, parts: [{ number: 2, bytes: size, checksum }] };
    assert.deepEqual(storage.privateParts(bucket, { ...record, listing }, { sign, current }), {
      kind: "unavailable",
    });
  }
  assert.deepEqual(storage.privateParts(bucket, { ...record, checksums: [] }, { sign, current }), {
    kind: "invalid",
  });
});

test("P002-A.STORE complete inventory pins the digest for each retry", async () => {
  const upload = structuredClone(record);
  let calls = 0;
  const session = storage.privateParts(bucket, upload, {
    current,
    sign({ partNumber }) {
      calls++;
      return Promise.resolve(link(queryFor(partNumber)));
    },
  });
  assert.equal(session.kind, "parts");
  upload.checksums[0] = other;
  const wrong = await session.grant(1, other);
  assert.equal(calls, 0);
  assert.deepEqual(wrong, { kind: "invalid" });
  const replies = await Promise.all([session.grant(1, digest), session.grant(1, digest)]);
  assert.equal(calls, 2);
  for (const reply of replies) assert.equal(reply.kind, "private-part");
});
