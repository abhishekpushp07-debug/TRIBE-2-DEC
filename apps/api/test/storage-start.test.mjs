import assert from "node:assert/strict";
import { test } from "node:test";
import * as storage from "../dist/src/suppliers/storage.js";

// TEST-DOUBLE(provider=spaces, paid=yes) The claim and origin live in this process only.
const start = storage.startPrivateUpload;
const bucket = "fixture-private";
const uploadId = "opaque+/=";
const bytes = 5 * 1024 * 1024 + 1;
const checksums = [1, 2].map((n) => Buffer.alloc(32, n).toString("base64"));
const injected = { key: "0".repeat(32), acl: "public-read", uploadId: "injected" };
const noSigning = { current: () => Promise.resolve(false), sign: () => Promise.resolve("") };
const input = { operationKey: "open-upload", bytes, checksums };

/** @returns {Parameters<typeof storage.startPrivateUpload>[2]} */
function origin() {
  assert.equal(typeof start, "function");
  return {
    claim: () => Promise.resolve("dispatch"),
    current: () => Promise.resolve(true),
    create: ({ key }) => Promise.resolve({ kind: "created", bucket, key, uploadId }),
  };
}

test("P002-A.STORE a fresh private start feeds the same verified record into resume", async () => {
  const source = origin();
  const incoming = { ...structuredClone(input), ...injected };
  /** @type {unknown[]} */
  const seen = [];
  source.claim = (record) => {
    seen.push(record, Object.isFrozen(record), Object.isFrozen(record.checksums));
    incoming.checksums[0] = "different";
    incoming.bytes = 1;
    return Promise.resolve("dispatch");
  };
  source.current = (record) => {
    seen.push(record);
    return Promise.resolve(true);
  };
  source.create = (request) => {
    seen.push(request);
    return Promise.resolve({ ...request, kind: "created", uploadId, extra: "discard" });
  };
  const result = await start(bucket, incoming, source);
  assert.equal(result.kind, "created");
  const { key } = result;
  assert.match(key, /^[0-9a-f]{32}$/u);
  assert.notEqual(key, incoming.key);
  assert.deepEqual(result, { kind: "created", key, uploadId, bytes, checksums });
  assert.deepEqual(seen.slice(0, 3), [{ ...input, bucket, key }, true, true]);
  assert.equal(seen[0], seen[3]);
  assert.deepEqual(seen[4], { bucket, key, acl: "private" });
  const empty = { ...result, listing: { truncated: false, parts: [] } };
  const session = storage.privateParts(bucket, empty, noSigning);
  assert.equal(session.kind, "parts");
  assert.deepEqual(session.missing, [1, 2]);
  const again = await start(bucket, input, origin());
  assert.equal(again.kind, "created");
  assert.notEqual(again.key, key);
});

test("P002-A.STORE invalid starts never reserve a target", async () => {
  const source = origin();
  let claimed = 0;
  source.claim = () => {
    claimed++;
    return Promise.resolve("dispatch");
  };
  const invalid = [
    { operationKey: "bad" },
    { operationKey: "open upload" },
    { bytes: 0 },
    { bytes: bytes - 2, checksums: checksums.slice(0, 1) },
    { checksums: [] },
    { checksums: [checksums[0] ?? "", "bad"] },
  ];
  const out = await Promise.all(
    invalid.map((value) => start(bucket, { ...input, ...value }, source)),
  );
  for (const result of out) assert.deepEqual(result, { kind: "invalid" });
  await assert.rejects(start("cdn.invalid", input, source), { message: "Invalid private bucket" });
  assert.equal(claimed, 0);
});

test("P002-A.STORE duplicate and uncertain starts cannot send another request", async () => {
  const source = origin();
  let calls = 0;
  source.current = () => {
    calls++;
    return Promise.resolve(true);
  };
  const states = ["pending", "existing", "conflict", "reconcile"];
  const denied = { kind: "unavailable" };
  const answers = [...states, "denied", null, true, new Error("private")];
  const outcomes = await Promise.all(
    answers.map((state) => {
      const callbacks = { ...source };
      Reflect.set(callbacks, "claim", () =>
        state instanceof Error ? Promise.reject(state) : Promise.resolve(state),
      );
      return start(bucket, input, callbacks);
    }),
  );
  assert.deepEqual(outcomes, [...states.map((kind) => ({ kind })), denied, denied, denied, denied]);
  assert.equal(calls, 0);
});

test("P002-A.STORE only a current actor can use a committed start", async () => {
  const source = origin();
  let actor = "first";
  let sent = 0;
  source.current = () => Promise.resolve(actor === "first");
  source.claim = () => {
    actor = "second";
    source.current = () => Promise.resolve(true);
    return Promise.resolve("dispatch");
  };
  source.create = ({ key }) => {
    sent++;
    return Promise.resolve({ kind: "created", bucket, key, uploadId });
  };
  const denied = { kind: "unavailable" };
  assert.deepEqual(await start(bucket, input, source), denied);
  source.current = () => Promise.reject(new Error("private"));
  assert.deepEqual(await start(bucket, input, source), denied);
  Reflect.set(source, "current", () => Promise.resolve(1));
  assert.deepEqual(await start(bucket, input, source), denied);
  assert.equal(sent, 0);
});

test("P002-A.STORE uncertain starts require reconciliation without a second attempt", async () => {
  const changes = [
    undefined,
    new Error("lost"),
    { kind: "unknown" },
    { bucket: "elsewhere" },
    { key: "other" },
    { uploadId: 1 },
    { uploadId: " " },
    { uploadId: "bad\nid" },
  ];
  await Promise.all(
    changes.map(async (change) => {
      const source = origin();
      let sent = 0;
      /** @param {{key:string}} request */
      function create({ key }) {
        sent++;
        if (change instanceof Error) return Promise.reject(change);
        return Promise.resolve(
          change === undefined ? undefined : { kind: "created", bucket, key, uploadId, ...change },
        );
      }
      Reflect.set(source, "create", create);
      assert.deepEqual(await start(bucket, input, source), { kind: "reconcile" });
      assert.equal(sent, 1);
    }),
  );
});
