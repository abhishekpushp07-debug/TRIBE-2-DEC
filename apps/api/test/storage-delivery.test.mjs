import assert from "node:assert/strict";
import { test } from "node:test";
import * as storage from "../dist/src/suppliers/storage.js";

// TEST-DOUBLE(provider=spaces, paid=yes) Local claims, inventory and completion receipts.
const bucket = "local-complete";
const key = "df".repeat(16);
const uploadId = "fixture";
const operationKey = "operation_8";
const target = { bucket, key, uploadId };
const bytes = 5 * 1024 * 1024;
const digest = Buffer.alloc(32, 7).toString("base64");
const job = { key, uploadId, operationKey, bytes, checksums: [digest] };
const part = { number: 1, bytes, checksum: digest, etag: '"one"' };
const page = { ...target, truncated: false, parts: [part] };
const deliver = storage.completePrivateUpload;

/** @returns {Parameters<typeof storage.completePrivateUpload>[2]} */
function fixture() {
  assert.equal(typeof deliver, "function");
  return {
    claim: () => Promise.resolve("dispatch"),
    list: () => Promise.resolve(page),
    current: () => Promise.resolve(true),
    complete: () => Promise.resolve({ kind: "confirmed", bucket, key }),
  };
}

test("P002-A.STORE invalid completion commands never claim or list", async () => {
  const source = fixture();
  let calls = 0;
  source.claim = () => {
    calls++;
    return Promise.resolve("dispatch");
  };
  source.list = () => {
    calls++;
    return Promise.resolve(page);
  };
  const changes = [
    { operationKey: "short" },
    { operationKey: "no spaces" },
    { key: "bad" },
    { uploadId: "" },
    { bytes: 0 },
    { checksums: [] },
  ];
  const replies = await Promise.all(
    changes.map((change) => deliver(bucket, { ...job, ...change }, source)),
  );
  for (const reply of replies) assert.deepEqual(reply, { kind: "invalid" });
  assert.equal(calls, 0);
});

test("P002-A.STORE a duplicate waits and replays without listing a consumed upload", async () => {
  const source = fixture();
  let claims = 0;
  let reads = 0;
  let sent = 0;
  source.claim = (bound) => {
    if (bound.uploadId !== uploadId) return Promise.resolve("conflict");
    if (sent > 0) return Promise.resolve("complete");
    return Promise.resolve(++claims === 1 ? "dispatch" : "pending");
  };
  source.list = () => {
    reads++;
    return Promise.resolve(page);
  };
  source.complete = () => {
    sent++;
    return Promise.resolve({ kind: "confirmed", bucket, key });
  };
  const pair = await Promise.all([deliver(bucket, job, source), deliver(bucket, job, source)]);
  assert.deepEqual(pair, [{ kind: "complete" }, { kind: "pending" }]);
  assert.deepEqual(await deliver(bucket, job, source), { kind: "complete" });
  assert.deepEqual(await deliver(bucket, { ...job, uploadId: "different" }, source), {
    kind: "conflict",
  });
  assert.deepEqual([claims, reads, sent], [2, 1, 1]);
});

test("P002-A.STORE ambiguous and rejected claims cannot dispatch", async () => {
  const source = fixture();
  let calls = 0;
  source.list = () => {
    calls++;
    return Promise.resolve(page);
  };
  const answers = [true, undefined, "other", new Error("internal")];
  const replies = await Promise.all(
    answers.map((answer) => {
      const copy = { ...source };
      Reflect.set(copy, "claim", () =>
        answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer),
      );
      return deliver(bucket, job, copy);
    }),
  );
  for (const reply of replies) assert.deepEqual(reply, { kind: "unavailable" });
  assert.equal(calls, 0);
});

test("P002-A.STORE authorization and completion share one immutable verified manifest", async () => {
  const source = fixture();
  const upload = structuredClone(job);
  /** @type {unknown[]} */
  const seen = [];
  source.claim = (request) => {
    seen.push(request, Object.isFrozen(request), Object.isFrozen(request.checksums));
    upload.checksums[0] = "changed";
    upload.key = "changed";
    upload.uploadId = "changed";
    upload.operationKey = "changed";
    return Promise.resolve("dispatch");
  };
  source.list = (request) => {
    seen.push(request);
    return Promise.resolve(page);
  };
  source.current = (manifest) => {
    seen.push(
      manifest,
      Object.isFrozen(manifest),
      Object.isFrozen(manifest.parts),
      Object.isFrozen(manifest.parts[0]),
    );
    return Promise.resolve(true);
  };
  source.complete = (manifest) => {
    seen.push(manifest);
    return Promise.resolve({ kind: "confirmed", bucket, key });
  };
  assert.deepEqual(await deliver(bucket, upload, source), { kind: "complete" });
  assert.deepEqual(seen.slice(0, 4), [{ ...job, bucket }, true, true, { ...target, after: 0 }]);
  assert.deepEqual(seen[4], {
    kind: "manifest",
    ...target,
    parts: [{ partNumber: 1, etag: part.etag }],
  });
  assert.deepEqual(seen.slice(5, 8), [true, true, true]);
  assert.equal(seen[8], seen[4]);
});

test("P002-A.STORE changed access or incomplete inventory prevents completion", async () => {
  const source = fixture();
  let owner = "first";
  let calls = 0;
  source.current = () => Promise.resolve(owner === "first");
  source.list = () => {
    owner = "second";
    source.current = () => Promise.resolve(true);
    return Promise.resolve(page);
  };
  source.complete = () => {
    calls++;
    return Promise.resolve({ kind: "confirmed", bucket, key });
  };
  const unavailable = { kind: "unavailable" };
  assert.deepEqual(await deliver(bucket, job, source), unavailable);
  source.list = () => Promise.resolve({ ...page, parts: [] });
  assert.deepEqual(await deliver(bucket, job, source), unavailable);
  source.list = () => Promise.resolve(page);
  source.current = () => Promise.reject(new Error("private"));
  assert.deepEqual(await deliver(bucket, job, source), unavailable);
  Reflect.set(source, "current", () => Promise.resolve(1));
  assert.deepEqual(await deliver(bucket, job, source), unavailable);
  assert.equal(calls, 0);
});

test("P002-A.STORE uncertain completion is reconciled before another attempt", async () => {
  const confirmed = { kind: "confirmed", bucket, key };
  const outcomes = [
    new Error("lost reply"),
    undefined,
    { ...confirmed, kind: "unknown" },
    { ...confirmed, bucket: "wrong" },
    { ...confirmed, key: "wrong" },
  ];
  await Promise.all(
    outcomes.map(async (outcome) => {
      const source = fixture();
      let sends = 0;
      Reflect.set(source, "complete", () => {
        sends++;
        return outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome);
      });
      assert.deepEqual(await deliver(bucket, job, source), { kind: "reconcile" });
      source.claim = () => Promise.resolve("reconcile");
      assert.deepEqual(await deliver(bucket, job, source), { kind: "reconcile" });
      assert.equal(sends, 1);
    }),
  );
});
