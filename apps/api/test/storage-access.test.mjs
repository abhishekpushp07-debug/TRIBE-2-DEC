import assert from "node:assert/strict";
import { test } from "node:test";
import * as storage from "../dist/src/suppliers/storage.js";

// TEST-DOUBLE(provider=spaces, paid=yes) Offline grants, actor changes and delayed permissions.
const bucket = "grant-fixture";
const key = "c3".repeat(16);
const uploadId = "fixture";
const target = { bucket, key, uploadId };
const bytes = 5 * 1024 * 1024;
const digest = Buffer.alloc(32, 5).toString("base64");
const listing = { truncated: false, parts: [] };
const record = { key, uploadId, bytes, checksums: [digest], listing };
const query = new URLSearchParams({
  uploadId,
  partNumber: "1",
  "X-Amz-SignedHeaders": "content-length;host;x-amz-checksum-sha256",
  "X-Amz-Expires": "300",
  "X-Amz-Signature": "fixture",
});
const url = "https://" + bucket + ".blr1.digitaloceanspaces.com/" + key + "?" + query.toString();
const list = () => Promise.resolve({ ...target, ...listing });

/** @param {{kind: string}} reply */
function withheld(reply) {
  assert.equal(reply.kind, "unavailable");
  assert.deepEqual(reply, { kind: "unavailable" });
}

test("P002-A.STORE the same immutable request reaches both checks and the signer", async () => {
  /** @type {unknown[]} */
  const seen = [];
  /** @type {string[]} */
  const calls = [];
  const session = storage.privateParts(bucket, record, {
    current(request) {
      seen.push(request);
      calls.push("check");
      return Promise.resolve(true);
    },
    sign(request) {
      seen.push(request);
      calls.push("sign");
      return Promise.resolve(url);
    },
  });
  assert.equal(session.kind, "parts");
  const reply = await session.grant(1, digest);
  assert.deepEqual(calls, ["check", "sign", "check"]);
  assert.equal(reply.kind, "private-part");
  assert.deepEqual(seen[0], {
    ...target,
    partNumber: 1,
    expiresIn: 300,
    headers: { "content-length": String(bytes), "x-amz-checksum-sha256": digest },
  });
  assert.equal(seen[0], seen[1]);
  assert.equal(seen[1], seen[2]);
  assert.ok(Object.isFrozen(seen[0]));
  assert.ok(Object.isFrozen(reply.headers));
});

test("P002-A.STORE an account switch during listing blocks signing after the last page", async () => {
  let actor = "owner";
  let signed = 0;
  let checked = 0;
  const upload = { ...record, bytes: bytes + 1, checksums: [digest, digest] };
  const source = {
    current() {
      checked++;
      return Promise.resolve(actor === "owner");
    },
    sign() {
      signed++;
      return Promise.resolve(url);
    },
    /** @param {{after: number}} page */
    list({ after }) {
      if (after === 0) {
        const parts = [{ number: 1, bytes, checksum: digest }];
        return Promise.resolve({ ...target, truncated: true, next: 1, parts });
      }
      actor = "second";
      source.current = () => Promise.resolve(true);
      return list();
    },
  };
  const session = await storage.loadPrivateParts(bucket, upload, source);
  assert.equal(session.kind, "parts");
  assert.equal(checked, 0);
  withheld(await session.grant(2, digest));
  assert.equal(signed, 0);
  assert.equal(checked, 1);
});

test("P002-A.STORE invalid requests skip access and retries check fresh quota", async () => {
  let quota = true;
  let checks = 0;
  let signed = 0;
  const session = await storage.loadPrivateParts(bucket, record, {
    list,
    current() {
      checks++;
      return Promise.resolve(quota);
    },
    sign() {
      signed++;
      return Promise.resolve(url);
    },
  });
  assert.equal(session.kind, "parts");
  assert.equal((await session.grant(2, digest)).kind, "invalid");
  assert.equal((await session.grant(1, "bad")).kind, "invalid");
  assert.deepEqual([checks, signed], [0, 0]);
  assert.equal((await session.grant(1, digest)).kind, "private-part");
  quota = false;
  withheld(await session.grant(1, digest));
  assert.deepEqual([checks, signed], [3, 1]);
});

test("P002-A.STORE revocation during signing withholds the part link", async () => {
  let revision = 1;
  const session = await storage.loadPrivateParts(bucket, record, {
    list,
    current: () => Promise.resolve(revision === 1),
    sign() {
      revision++;
      return Promise.resolve(url);
    },
  });
  assert.equal(session.kind, "parts");
  withheld(await session.grant(1, digest));
  assert.equal(revision, 2);
});

/** @param {unknown} outcome @param {number} allowed */
async function uncertain(outcome, allowed) {
  let checks = 0;
  let signed = 0;
  const source = {
    list,
    current: () => Promise.resolve(false),
    sign() {
      signed++;
      return Promise.resolve(url);
    },
  };
  // Exercise a missing or malformed decision across the JavaScript boundary.
  if (outcome === undefined && allowed === 0) Reflect.deleteProperty(source, "current");
  else {
    Reflect.set(source, "current", () => {
      if (++checks <= allowed) return Promise.resolve(true);
      if (outcome instanceof Error) return Promise.reject(outcome);
      return Promise.resolve(outcome);
    });
  }
  const session = await storage.loadPrivateParts(bucket, record, source);
  assert.equal(session.kind, "parts");
  withheld(await session.grant(1, digest));
  assert.equal(signed, allowed);
}

test("P002-A.STORE unclear access before or after signing releases no grant", async () => {
  const outcomes = [null, undefined, "allowed", 1, new Error("private reason")];
  await Promise.all(outcomes.flatMap((outcome) => [uncertain(outcome, 0), uncertain(outcome, 1)]));
});
