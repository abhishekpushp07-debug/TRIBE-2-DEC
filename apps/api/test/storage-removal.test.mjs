import assert from "node:assert/strict";
import { test } from "node:test";
import * as storage from "../dist/src/suppliers/storage.js";

// TEST-DOUBLE(provider=spaces, paid=yes) Local origin and purge receipts only.
const factory = storage.publicCopyRemoval;
const bucket = "public-fixture";
const config = { publicBucket: bucket, privateBucket: "private-fixture" };
const key = "0a".repeat(16);
const job = { operationKey: "remove-copy", key };
const record = { ...job, bucket };
const origin = { bucket, key };
const cdn = { bucket, path: "/" + key };
const other = "b".repeat(32);
const unavailable = { kind: "unavailable" };
const accepted = { kind: "purge-accepted" };
const lost = () => Promise.reject(new Error("private details"));
/** @typedef {Parameters<ReturnType<typeof factory>>[1]} Source */

function fixture() {
  assert.equal(typeof factory, "function");
  /** @type {unknown[]} */
  const seen = [];
  /** @type {Source} */
  const source = {
    claim: (copy) => {
      seen.push(["claim", copy]);
      return Promise.resolve("remove");
    },
    retired: (copy) => {
      seen.push(["retired", copy]);
      return Promise.resolve(true);
    },
    remove: (target) => {
      seen.push(["remove", target]);
      return Promise.resolve({ kind: "removed", ...target });
    },
    advance: (copy) => {
      seen.push(["advance", copy]);
      return Promise.resolve(true);
    },
    purge: (target) => {
      seen.push(["purge", target]);
      return Promise.resolve({ kind: "accepted", ...target, extra: "discard" });
    },
  };
  return { source, seen, run: factory(config) };
}

test("P002-A.STORE public removal requires separate buckets and canonical keys", async () => {
  const { run, source, seen } = fixture();
  for (const invalid of [bucket, " ", "xx", "bad/path", "x".repeat(64)]) {
    assert.throws(() => factory({ ...config, privateBucket: invalid }));
    assert.throws(() =>
      factory({ ...config, publicBucket: invalid === bucket ? config.privateBucket : invalid }),
    );
  }
  for (const bad of [
    "*",
    key.slice(1),
    key + "a",
    key.toUpperCase(),
    "/" + key,
    key + "?all",
    "%2f" + key,
    [key],
  ]) {
    const input = { ...job };
    Reflect.set(input, "key", bad);
    assert.deepEqual(await run(input, source), {
      kind: "invalid",
    });
  }
  assert.deepEqual(await run({ ...job, operationKey: "bad" }, source), { kind: "invalid" });
  assert.deepEqual(seen, []);
});

test("P002-A.STORE retirement pins the old target through replacement", async () => {
  const { source, seen, run } = fixture();
  const input = { ...job, bucket: "private-fixture", path: "/*" };
  source.claim = (copy) => {
    seen.push(Object.isFrozen(copy), copy);
    input.key = other;
    source.purge = lost;
    return Promise.resolve("remove");
  };
  assert.deepEqual(await run(input, source), accepted);
  assert.deepEqual(seen, [
    true,
    record,
    ["retired", record],
    ["remove", origin],
    ["advance", record],
    ["retired", record],
    ["purge", cdn],
  ]);
});

test("P002-A.STORE replay and rejected claims make no provider calls", async () => {
  const { source, seen, run } = fixture();
  for (const kind of /** @type {const} */ ([
    "purge-accepted",
    "pending",
    "conflict",
    "reconcile-origin",
    "reconcile-purge",
  ])) {
    source.claim = () => Promise.resolve(kind);
    assert.deepEqual(await run(job, source), { kind });
  }
  for (const decision of ["denied", "other", null]) {
    Reflect.set(source, "claim", () => Promise.resolve(decision));
    assert.deepEqual(await run(job, source), unavailable);
  }
  source.claim = lost;
  assert.deepEqual(await run(job, source), unavailable);
  assert.deepEqual(seen, []);
});

test("P002-A.STORE each dispatch requires fresh retirement", async () => {
  for (const decision of [false, 1, null, "yes", new Error()]) {
    for (const stage of ["remove", "purge", "second"]) {
      const { run, source, seen } = fixture();
      if (stage === "purge") source.claim = () => Promise.resolve("purge");
      let checks = 0;
      Reflect.set(source, "retired", () => {
        if (++checks === 1 && stage === "second") return Promise.resolve(true);
        if (decision instanceof Error) return lost();
        return Promise.resolve(decision);
      });
      assert.deepEqual(await run(job, source), unavailable);
      /** @type {unknown[]} */
      const start = [["claim", record]];
      if (stage === "second") start.push(["remove", origin], ["advance", record]);
      assert.deepEqual(seen, stage === "purge" ? [] : start);
    }
  }
});

test("P002-A.STORE uncertain origin or stage commit cannot purge", async () => {
  const uncertain = { kind: "reconcile-origin" };
  const before = [
    ["claim", record],
    ["retired", record],
  ];
  for (const reply of [
    { kind: "unknown" },
    { kind: "removed", ...origin, key: other },
    { kind: "absent", ...origin, bucket: config.privateBucket },
    { ...origin, kind: "404" },
    null,
  ]) {
    const { run, source, seen } = fixture();
    Reflect.set(source, "remove", () => Promise.resolve(reply));
    assert.deepEqual(await run(job, source), uncertain);
    assert.deepEqual(seen, before);
  }
  const { run, source, seen } = fixture();
  source.remove = lost;
  assert.deepEqual(await run(job, source), uncertain);
  assert.deepEqual(seen, before);
  for (const advance of [lost, () => Promise.resolve(false), () => Promise.resolve(1)]) {
    const f = fixture();
    Reflect.set(f.source, "advance", advance);
    assert.deepEqual(await f.run(job, f.source), uncertain);
    assert.deepEqual(f.seen, [...before, ["remove", origin]]);
  }
});

test("P002-A.STORE confirmed absence advances before purge and a retry skips deletion", async () => {
  const { run, source, seen } = fixture();
  source.remove = () => Promise.resolve({ kind: "absent", ...origin });
  assert.deepEqual(await run(job, source), accepted);
  assert.deepEqual(seen, [
    ["claim", record],
    ["retired", record],
    ["advance", record],
    ["retired", record],
    ["purge", cdn],
  ]);
  seen.length = 0;
  source.claim = () => Promise.resolve("purge");
  assert.deepEqual(await run(job, source), accepted);
  assert.deepEqual(seen, [
    ["retired", record],
    ["purge", cdn],
  ]);
});

test("P002-A.STORE an unconfirmed purge stays distinct from origin failure", async () => {
  for (const reply of [
    null,
    { kind: "unknown" },
    { kind: "accepted", ...cdn, path: "/*" },
    { kind: "accepted", ...cdn, bucket: config.privateBucket },
    { kind: "queued", ...cdn },
    new Error(),
  ]) {
    const { run, source, seen } = fixture();
    let attempts = 0;
    Reflect.set(source, "purge", () => {
      attempts++;
      return reply instanceof Error ? lost() : Promise.resolve(reply);
    });
    assert.deepEqual(await run(job, source), { kind: "reconcile-purge" });
    assert.equal(attempts, 1);
    assert.equal(seen.length, 5);
  }
});
