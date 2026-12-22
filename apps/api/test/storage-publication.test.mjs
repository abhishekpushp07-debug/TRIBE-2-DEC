import assert from "node:assert/strict";
import { test } from "node:test";
import { readdir } from "node:fs/promises";

// TEST-DOUBLE(provider=spaces, paid=yes) No file data or network in these supplier receipts.
const built = new URL("../dist/src/suppliers/", import.meta.url);
const config = { publicBucket: "public-fixture", privateBucket: "private-fixture" };
const key = "0a".repeat(16);
const other = "f".repeat(32);
const checksum = Buffer.alloc(32, 1).toString("base64");
const output = Buffer.alloc(32, 2).toString("base64");
const asset = { key, revision: 3, checksum, visibility: "public" };
const job = { ...asset, operationKey: "publish-avatar" };
const live = { ...asset, authorized: true };
const unavailable = { kind: "unavailable" };
const reconcile = { kind: "reconcile" };
const lost = () => Promise.reject(new Error("supplier details"));
/** @typedef {typeof import("../dist/src/suppliers/publication.js").publicImagePublication} Factory */
/** @typedef {Parameters<ReturnType<Factory>>[1]} Source */

/** @param {(record: object) => void} [track] */
async function fixture(track) {
  assert.ok(
    (await readdir(built)).includes("publication.js"),
    "public image supplier must be built",
  );
  const { publicImagePublication: factory } = await import("../dist/src/suppliers/publication.js");
  /** @type {string[]} */
  const seen = [];
  /** @param {string} step @param {object} record */
  function observe(step, record) {
    track?.(record);
    seen.push(step);
  }
  const proof = { stripped: true, reencoded: true, verified: true, output };
  /** @type {Source} */
  const source = {
    claim: (record) => {
      observe("claim", record);
      return Promise.resolve("dispatch");
    },
    current: (record) => {
      observe("current", record);
      return Promise.resolve(live);
    },
    prepare: (request) => {
      observe("prepare", request);
      return Promise.resolve({ ...request, kind: "prepared", ...proof });
    },
    reserve: (record) => {
      observe("reserve", record);
      return Promise.resolve(true);
    },
    expose: (request) => {
      observe("expose", request);
      return Promise.resolve({ ...request, kind: "public", extra: "omit" });
    },
    attach: (record) => {
      observe("attach", record);
      return Promise.resolve(true);
    },
  };
  return { source, seen, factory, run: factory(config) };
}

test("P002-A.STORE publication rejects invalid sources and shared buckets", async () => {
  const { run, source, seen, factory } = await fixture();
  for (const bad of ["a", "x/y", "x".repeat(64), "bucket_", [config.publicBucket]]) {
    for (const name of ["publicBucket", "privateBucket"]) {
      const buckets = { ...config };
      Reflect.set(buckets, name, bad);
      assert.throws(() => factory(buckets), { message: "Distinct storage buckets required" });
    }
  }
  assert.throws(() => factory({ ...config, publicBucket: config.privateBucket }));
  for (const patch of [
    { key: key.toUpperCase() },
    { key: key.slice(1) },
    { key: [key] },
    { revision: 0 },
    { revision: 1.5 },
    { revision: 2 ** 53 },
    { operationKey: "bad" },
    { checksum: "abc" },
    { visibility: "paid" },
    { visibility: "members" },
    { visibility: "private" },
  ]) {
    const input = { ...job };
    Object.assign(input, patch);
    assert.deepEqual(await run(input, source), { kind: "invalid" });
  }
  assert.deepEqual(seen, []);
});

test("P002-A.STORE publication reserves a fresh private derivative before exposure", async () => {
  const input = {
    ...job,
    target: other,
    acl: "public-read",
    bytes: "discard",
    filename: "discard",
  };
  /** @type {unknown[]} */
  const records = [];
  const { run, source, seen } = await fixture((record) => {
    records.push(record);
    assert.ok(Object.isFrozen(record));
    input.key = other;
  });
  const result = await run(input, source);
  assert.equal(result.kind, "published");
  const target = result.key;
  assert.match(target, /^[0-9a-f]{32}$/u);
  assert.notEqual(target, key);
  assert.notEqual(target, other);
  assert.deepEqual(result, { kind: "published", key: target });
  assert.deepEqual(seen, ["claim", "current", "prepare", "reserve", "current", "expose", "attach"]);
  const record = { ...job, ...config, target };
  const release = { ...record, output };
  const request = { ...config, key, checksum, revision: 3, target, acl: "private" };
  const grant = { bucket: config.publicBucket, key: target, checksum: output, acl: "public-read" };
  assert.deepEqual(records, [record, record, request, release, record, grant, release]);
  const again = await run({ ...job, operationKey: "new-photo" }, (await fixture()).source);
  assert.equal(again.kind, "published");
  assert.notEqual(again.key, target);
});

test("P002-A.STORE only one committed claim can start an image transformation", async () => {
  const { run, source, seen } = await fixture();
  let first = true;
  source.claim = () => {
    const dispatch = first;
    first = false;
    return Promise.resolve(dispatch ? "dispatch" : "pending");
  };
  const results = await Promise.all([run(job, source), run(job, source)]);
  assert.deepEqual(
    results.map((r) => r.kind),
    ["published", "pending"],
  );
  assert.equal(seen.filter((s) => s === "prepare").length, 1);
  seen.length = 0;
  for (const state of /** @type {const} */ ([
    "existing",
    "pending",
    "conflict",
    "reconcile",
    "denied",
  ])) {
    source.claim = () => Promise.resolve(state);
    assert.deepEqual(await run(job, source), state === "denied" ? unavailable : { kind: state });
  }
  source.claim = lost;
  assert.deepEqual(await run(job, source), unavailable);
  assert.deepEqual(seen, []);
});

test("P002-A.STORE a private or replaced revision cannot start or become public", async () => {
  const { source, run, seen } = await fixture();
  for (const patch of [
    { visibility: "private" },
    { visibility: "paid" },
    { visibility: "members" },
    { authorized: false },
    { authorized: 1 },
    { key: other },
    { checksum: output },
    { revision: 4 },
  ]) {
    const stale = { ...live };
    Object.assign(stale, patch);
    source.current = () => Promise.resolve(stale);
    assert.deepEqual(await run(job, source), unavailable);
    assert.deepEqual(seen.splice(0), ["claim"]);
    source.current = () => Promise.resolve(seen.includes("reserve") ? stale : live);
    assert.deepEqual(await run(job, source), reconcile);
    assert.deepEqual(seen.splice(0), ["claim", "prepare", "reserve"]);
  }
  source.current = lost;
  assert.deepEqual(await run(job, source), unavailable);
  assert.deepEqual(seen, ["claim"]);
});

test("P002-A.STORE incomplete or misdirected transformation cannot advance", async () => {
  const { source, run, seen } = await fixture();
  const good = source.prepare;
  for (const patch of [
    { kind: "unknown" },
    { key: other },
    { target: other },
    { checksum: output },
    { publicBucket: "elsewhere" },
    { privateBucket: "elsewhere" },
    { revision: 4 },
    { acl: "public-read" },
    { stripped: false },
    { verified: 1 },
    { reencoded: false },
    { output: "bad" },
  ]) {
    source.prepare = async (request) => Object.assign(await good(request), patch);
    assert.deepEqual(await run(job, source), reconcile);
    assert.deepEqual(seen.splice(0), ["claim", "current", "prepare"]);
  }
  source.prepare = lost;
  assert.deepEqual(await run(job, source), reconcile);
  assert.deepEqual(seen, ["claim", "current"]);
});

test("P002-A.STORE a failed reservation for exposure leaves the derivative private", async () => {
  const { run, source, seen } = await fixture();
  for (const reserve of [() => Promise.resolve(false), lost]) {
    source.reserve = reserve;
    assert.deepEqual(await run(job, source), reconcile);
    assert.deepEqual(seen.splice(0), ["claim", "current", "prepare"]);
  }
  Reflect.set(source, "reserve", () => Promise.resolve(1));
  assert.deepEqual(await run(job, source), reconcile);
  assert.deepEqual(seen.splice(0), ["claim", "current", "prepare"]);
  source.reserve = () => Promise.resolve(true);
  source.current = () => (seen.includes("prepare") ? lost() : Promise.resolve(live));
  assert.deepEqual(await run(job, source), reconcile);
  assert.deepEqual(seen, ["claim", "prepare"]);
});

test("P002-A.STORE uncertain public acknowledgement cannot release a link", async () => {
  const { source, run, seen } = await fixture();
  const good = source.expose;
  for (const patch of [
    { kind: "unknown" },
    { bucket: config.privateBucket },
    { key: other },
    { acl: "private" },
    { checksum },
  ]) {
    source.expose = async (request) => Object.assign(await good(request), patch);
    assert.deepEqual(await run(job, source), reconcile);
    assert.equal(seen.at(-1), "expose");
    seen.length = 0;
  }
  source.expose = lost;
  assert.deepEqual(await run(job, source), reconcile);
  assert.equal(seen.at(-1), "current");
});

test("P002-A.STORE a stale final commit withholds the public key", async () => {
  const { source, run, seen } = await fixture();
  for (const attach of [() => Promise.resolve(false), lost]) {
    source.attach = attach;
    assert.deepEqual(await run(job, source), reconcile);
    assert.equal(seen.at(-1), "expose");
    seen.length = 0;
  }
  Reflect.set(source, "attach", () => Promise.resolve(1));
  assert.deepEqual(await run(job, source), reconcile);
});
