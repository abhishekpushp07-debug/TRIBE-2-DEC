import assert from "node:assert/strict";
import { test } from "node:test";
import { privateUploads } from "../dist/src/suppliers/storage.js";

// TEST-DOUBLE(provider=spaces, paid=yes) The paid object store stays offline.
const bucket = "tribe-local-test";
const key = "abcd".repeat(8);
const base = "https://" + bucket + ".blr1.digitaloceanspaces.com/";
const digest = Buffer.alloc(32, 1).toString("base64");
const multipart = 5 * 1024 * 1024;
const bound = "content-length;host;x-amz-acl;x-amz-checksum-sha256";

/** @param {string} object */
function putUrl(object) {
  const query = new URLSearchParams({
    "X-Amz-SignedHeaders": bound,
    "X-Amz-Expires": "300",
    "X-Amz-Signature": "fixture",
  });
  return base + object + "?" + query.toString();
}

test("P002-A.STORE single PUT binds private ACL, length and checksum to a fresh target", async () => {
  /** @type {unknown[]} */
  const requests = [];
  const upload = privateUploads(bucket, (request) => {
    requests.push(request);
    return Promise.resolve(putUrl(request.key));
  });
  const sizes = [1, multipart - 1];
  const results = await Promise.all(sizes.map((bytes) => upload(bytes, digest)));
  const keys = new Set();
  for (const [index, result] of results.entries()) {
    assert.equal(result.kind, "private-upload");
    const headers = {
      "content-length": String(sizes[index]),
      "x-amz-acl": "private",
      "x-amz-checksum-sha256": digest,
    };
    const object = result.key;
    assert.match(object, /^[0-9a-f]{32}$/u);
    keys.add(object);
    assert.deepEqual(requests[index], { bucket, key: object, headers, expiresIn: 300 });
    assert.deepEqual(result, { kind: "private-upload", key: object, url: putUrl(object), headers });
  }
  assert.equal(keys.size, 2);
  assert.equal(requests.length, 2);
});

test("P002-A.STORE single PUT refuses invalid lengths and digests before signing", async () => {
  let calls = 0;
  const upload = privateUploads(bucket, (request) => {
    calls++;
    return Promise.resolve(putUrl(request.key));
  });
  const counts = [0, -1, 1.1, NaN, Infinity, multipart, multipart + 1];
  const digests = [
    "",
    "1".repeat(64),
    Buffer.alloc(31).toString("base64"),
    digest.slice(0, -1),
    digest + " ",
    digest.slice(0, -2) + "F=",
    "?" + digest.slice(1),
  ];
  const refused = await Promise.all([
    ...counts.map((n) => upload(n, digest)),
    ...digests.map((checksum) => upload(12, checksum)),
  ]);
  for (const result of refused) assert.deepEqual(result, { kind: "invalid" });
  assert.equal(calls, 0);
  assert.throws(() => privateUploads("bucket.cdn", () => Promise.resolve(putUrl(key))), {
    message: "Invalid private bucket",
  });
});

test("P002-A.STORE single PUT rejects unsigned fields and foreign targets", async () => {
  const omitted = bound.split(";").map((name) =>
    encodeURIComponent(
      bound
        .split(";")
        .filter((s) => s !== name)
        .join(";"),
    ),
  );
  const broken = [
    ...omitted.map((headers) => putUrl(key).replace(encodeURIComponent(bound), headers)),
    putUrl(key).replace(".blr1.", ".blr1.cdn."),
    putUrl(key).replace("300", "301"),
    putUrl(key).replace("fixture", ""),
    putUrl(key) + "&X-Amz-SignedHeaders=host",
    putUrl(key) + "&X-Amz-Expires=900",
    putUrl(key) + "#fragment",
  ];
  const refused = broken.map((url) => {
    const upload = privateUploads(bucket, ({ key: object }) =>
      Promise.resolve(url.replace(key, object)),
    );
    return upload(4, digest);
  });
  const other = privateUploads(bucket, () => Promise.resolve(putUrl(key)));
  const down = privateUploads(bucket, () =>
    Promise.reject(new Error("fixture storage unavailable")),
  );
  const results = await Promise.all([...refused, other(4, digest), down(4, digest)]);
  for (const result of results) assert.deepEqual(result, { kind: "unavailable" });
});
