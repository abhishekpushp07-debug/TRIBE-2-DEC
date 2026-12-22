import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { TestClock } from "@tribe/policy";
import { log } from "../dist/src/log.js";

async function load() {
  assert.ok(existsSync(new URL("../src/suppliers/storage.ts", import.meta.url)), "storage adapter");
  return import("../dist/src/suppliers/storage.js");
}

const bucket = "tribe-local-test";
const key = "abcd".repeat(8);
const base = "https://" + bucket + ".blr1.digitaloceanspaces.com/";
const grant =
  base +
  key +
  "?" +
  new URLSearchParams({
    "X-Amz-Expires": "120",
    "X-Amz-SignedHeaders": "host",
    "X-Amz-Signature": "fixture",
    "x-id": "GetObject",
  }).toString();

// TEST-DOUBLE(provider=spaces, paid=yes) Offline fixture for the paid object store.
function signed() {
  return Promise.resolve(grant);
}

test("P002-A.STORE issues fresh opaque targets and a two minute private read", async () => {
  const { newObjectKey, privateReads } = await load();
  const keys = new Set(Array.from({ length: 128 }, () => newObjectKey()));
  assert.equal(keys.size, 128);
  for (const ref of keys) assert.match(ref, /^[0-9a-f]{32}$/u);
  /** @type {unknown[]} */
  const requests = [];
  const read = privateReads(
    bucket,
    (request) => {
      requests.push(request);
      return signed();
    },
    { log },
  );
  for (const bad of ["", "user/asset", "../" + key, key + "?", key.slice(1), key + "a"]) {
    assert.deepEqual(await read(bad), { kind: "unavailable" });
  }
  assert.deepEqual(await read(key), { kind: "private-read", url: grant });
  assert.deepEqual(requests, [{ bucket, key, expiresIn: 120 }]);
});

test("P002-A.STORE releases only an exact private origin and object", async () => {
  const { privateReads } = await load();
  for (const wrong of [
    grant.replace("https:", "http:"),
    grant.replace(".blr1.", ".blr1.cdn."),
    grant.replace(bucket, "different"),
    base + "another?fixture=only",
    grant.replace(key, "ef".repeat(16)),
    base + key,
    base + key + "?",
    grant + "#extra",
    grant + " bad",
    grant + "<",
    "not a URL",
    grant.replace(key, "temp/../" + key),
  ]) {
    const read = privateReads(bucket, () => Promise.resolve(wrong), { log });
    assert.deepEqual(await read(key), { kind: "unavailable" });
  }
  for (const bad of ["", "a.b", "user@other", "a/b", "a?b", "Mixed", "-bad"]) {
    assert.throws(() => privateReads(bad, signed, { log }), { message: "Invalid private bucket" });
  }
});

test("P002-A.STORE alerts on the 400th successful mint across a second boundary", async () => {
  const { privateReads } = await load();
  const clock = new TestClock("2026-01-01T00:00:00.999Z");
  /** @type {unknown[]} */
  const alerts = [];
  const read = privateReads(bucket, signed, {
    log,
    notify: (event) => {
      alerts.push(event);
    },
    clock,
  });
  const next = () => read(key);
  await Promise.all(Array.from({ length: 399 }, next));
  assert.equal(alerts.length, 0);
  clock.advance(1);
  assert.equal((await next()).kind, "private-read");
  assert.deepEqual(alerts, [{ kind: "private-read-rate", count: 400, windowMs: 1000 }]);
  await Promise.all(Array.from({ length: 400 }, next));
  assert.equal(alerts.length, 1);
  clock.advance(999);
  await next();
  assert.equal(alerts.length, 1);
  clock.advance(1);
  await next();
  assert.equal(alerts.length, 1);
  await Promise.all(Array.from({ length: 398 }, next));
  assert.equal(alerts.length, 2);
  clock.advance(60000);
  await next();
  assert.equal(alerts.length, 2);
});

test("P002-A.STORE failed grants and other buckets cannot trigger an alert", async () => {
  const { privateReads } = await load();
  let warnings = 0;
  let succeed = false;
  const clock = new TestClock("2026-01-01T00:00:00Z");
  const read = privateReads(
    bucket,
    () => {
      if (!succeed) return Promise.reject(new Error("fixture provider unavailable"));
      return signed();
    },
    {
      log,
      notify: () => {
        warnings++;
        throw new Error("fixture alert unavailable");
      },
      clock,
    },
  );
  const other = privateReads(
    "second-bucket",
    () => Promise.resolve(grant.replace(bucket, "second-bucket")),
    { log, clock },
  );
  assert.deepEqual(await read(key), { kind: "unavailable" });
  succeed = true;
  assert.equal((await other(key)).kind, "private-read");
  await Promise.all(Array.from({ length: 399 }, () => read(key)));
  assert.equal(warnings, 0);
  assert.equal((await read(key)).kind, "private-read");
  assert.equal(warnings, 1);
});

test("P002-A.STORE counts completed reads while the alert sink is busy", async () => {
  const { privateReads } = await load();
  const clock = new TestClock("2026-01-01T00:00:00Z");
  const signer = Promise.withResolvers();
  /** @type {PromiseWithResolvers<void>} */
  const sink = Promise.withResolvers();
  let waiting = true;
  let warnings = 0;
  const read = privateReads(bucket, () => (waiting ? signer.promise : signed()), {
    log,
    notify: () => {
      warnings++;
      return sink.promise;
    },
    clock,
  });
  const late = read(key);
  clock.advance(2000);
  waiting = false;
  await Promise.all(Array.from({ length: 399 }, () => read(key)));
  assert.equal(warnings, 0);
  signer.resolve(grant);
  assert.equal((await late).kind, "private-read");
  assert.equal(warnings, 1);
  clock.advance(500);
  await Promise.all(Array.from({ length: 401 }, () => read(key)));
  clock.advance(500);
  assert.equal((await read(key)).kind, "private-read");
  assert.equal(warnings, 2);
  sink.resolve();
});

test("P002-A.STORE logs only aggregate rate data", async () => {
  const program = `
    import { TestClock } from "@tribe/policy";
    import { log } from "./log.js";
    import { privateReads } from "./suppliers/storage.js";
    const clock = new TestClock("2026-01-01T00:00:00Z");
    const read = privateReads("${bucket}", () => Promise.resolve("${grant}"), {log, clock});
    await Promise.all(Array.from({length: 400}, () => read("${key}")));
  `;
  const { stdout, stderr } = await promisify(execFile)(
    process.execPath,
    ["--input-type=module", "-e", program],
    { cwd: new URL("../dist/src/", import.meta.url) },
  );
  assert.equal(stderr, "");
  assert.match(
    stdout,
    /^\{"t":"[0-9T:Z.-]+","msg":"storage_private_read_rate","count":400,"windowMs":1000\}\n$/u,
  );
});

test("P002-A.STORE reports a failed log on the next alert without losing reads", async () => {
  const { privateReads } = await load();
  const clock = new TestClock("2026-01-01T00:00:00Z");
  /** @type {unknown[]} */
  const entries = [];
  const read = privateReads(bucket, signed, {
    clock,
    log: (message, fields) => {
      entries.push({ message, fields });
      if (entries.length === 1) throw new Error("log unavailable");
    },
  });
  for (let i = 0; i < 3; i++) {
    const results = await Promise.all(Array.from({ length: 400 }, () => read(key)));
    assert.ok(results.every((result) => result.kind === "private-read"));
    clock.advance(1000);
  }
  const event = { message: "storage_private_read_rate", fields: { count: 400, windowMs: 1000 } };
  assert.deepEqual(entries, [event, { ...event, fields: { ...event.fields, missed: 1 } }, event]);
});

test("P002-A.STORE reads check the returned expiry and host binding before counting", async () => {
  const { privateReads } = await load();
  const clock = new TestClock("2026-01-01T00:00:00.999Z");
  const bad = [base + key + "?fixture=only", grant + "&partNumber=1", grant + "&uploadId=other"];
  for (const [name, value] of Object.entries({
    "X-Amz-Expires": "121",
    "X-Amz-SignedHeaders": "host;range",
    "X-Amz-Signature": "",
  })) {
    const url = new URL(grant);
    url.searchParams.append(name, value);
    bad.push(url.href);
    url.searchParams.set(name, value);
    bad.push(url.href);
    url.searchParams.delete(name);
    bad.push(url.href);
  }
  let alerts = 0;
  const read = privateReads(bucket, () => Promise.resolve(bad.shift() ?? grant), {
    clock,
    log: () => {
      alerts++;
    },
  });
  const refused = await Promise.all(Array.from({ length: bad.length }, () => read(key)));
  for (const reply of refused) assert.equal(reply.kind, "unavailable");
  await Promise.all(Array.from({ length: 399 }, () => read(key)));
  assert.equal(alerts, 0);
  assert.deepEqual(await read(key), { kind: "private-read", url: grant });
  assert.equal(alerts, 1);
});
