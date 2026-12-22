// VD-201: a store that is slow, silent, angry or not there, and what the callers learn of it.
import assert from "node:assert/strict";
import { mkdtemp, readdir, readlink, rm, writeFile } from "node:fs/promises";
import { after, mock, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { inspect } from "node:util";
import { NetworkInTransaction, inScope } from "@tribe/policy";
import * as api from "../dist/src/index.js";
import { front, slowStore } from "../dist/test/front.js";

const door = await front();
const store = api.openStore(door.env);
assert.ok(store);
const folder = await mkdtemp("/tmp/store-");
/** This bucket at another address. @param {string} url */
function at(url) {
  const far = api.openStore({ ...door.env, STORE_ENDPOINT: url });
  assert.ok(far);
  return far;
}
const DEAD = "http://127.0.0.1:1";
/** How a call ended, or that it had not after 10 seconds. @param {Promise<unknown>} call */
const fate = (call) =>
  Promise.race([
    call.then(
      () => "done",
      (/** @type {unknown} */ error) =>
        error instanceof api.StoreUnavailable ? error.name : String(error),
    ),
    pause(10_000, "late", { ref: false }),
  ]);
after(async () => {
  door.close();
  await rm(folder, { recursive: true });
});

test("VD-201 two hundred calls at once on a slow store wait their turn and none of them fails", async (t) => {
  const slow = await slowStore(1000);
  t.after(slow.close);
  const far = at(slow.url);
  const asked = Array.from({ length: 200 }, (_, i) => far.head(`p/drama/pack/${i}`));
  const found = await Promise.allSettled(asked);
  assert.equal(found.filter((f) => f.status === "rejected").length, 0);
  assert.equal(slow.most(), 40, "never more than this at once");
});

test("VD-201 no store call starts inside a database transaction", async () => {
  const before = door.calls.length;
  await assert.rejects(
    inScope(() => store.head("m/drama/film")),
    NetworkInTransaction,
  );
  assert.equal(door.calls.length, before);
});

test("VD-201 a store that never answers ends every call within 10 seconds", async (t) => {
  const silent = await slowStore();
  t.after(silent.close);
  const far = at(silent.url);
  const [key, file] = ["m/drama/film", folder + "/tiny"];
  await writeFile(file, "x");
  const calls = {
    head: far.head(key),
    open: far.open(key, "video/mp4"),
    parts: far.parts(key, "id"),
    complete: far.complete(key, "id", []),
    abort: far.abort(key, "id"),
    abandon: far.abandon(key),
    uploads: far.openUploads(key),
    list: far.list(key),
    remove: far.remove(key),
    digest: far.digest(key),
    get: far.get(key, folder + "/none"),
    put: far.put(key, file, "video/mp4"),
    copyTo: store.copyTo(far, key, "digest"),
  };
  const ends = Object.entries(calls).map(async ([name, call]) => `${name} ${await fate(call)}`);
  assert.deepEqual(
    await Promise.all(ends),
    Object.keys(calls).map((name) => `${name} StoreUnavailable`),
  );
});

test("VD-201 two hundred calls on a silent store all end within 10 seconds and hold no place after it", async (t) => {
  const silent = await slowStore();
  t.after(silent.close);
  const far = at(silent.url);
  const crowd = Array.from({ length: 200 }, (_, i) => fate(far.head(`p/drama/pack/${i}`)));
  assert.deepEqual(new Set(await Promise.all(crowd)), new Set(["StoreUnavailable"]));
  const next = await Promise.allSettled(
    Array.from({ length: 40 }, () => far.head("p/drama/pack/1")),
  );
  for (const end of next) {
    assert.ok(end.status === "rejected");
    assert.match(
      String(end.reason),
      /TimeoutError|AbortError/u,
      "it had a place and reached the store",
    );
  }
});

test("VD-201 a put that fails closes its file", async () => {
  const dead = at(DEAD);
  const file = folder + "/kept-open";
  await writeFile(file, "x".repeat(300_000));
  const tries = Array.from({ length: 10 }, () => fate(dead.put("m/drama/film", file, "video/mp4")));
  assert.deepEqual(new Set(await Promise.all(tries)), new Set(["StoreUnavailable"]));
  await pause(200);
  const open = (await readdir("/proc/self/fd")).map((fd) => readlink("/proc/self/fd/" + fd));
  const names = await Promise.allSettled(open);
  const kept = names.filter((name) => name.status === "fulfilled" && name.value === file);
  assert.equal(kept.length, 0);
});

test("VD-201 a second store that dies during a copy never blocks the first one", async () => {
  const second = at(DEAD);
  // It still answered when the copy asked what lies there.
  mock.method(second, "digest", () => Promise.resolve("nothing"));
  const [pack, file] = ["p/drama/unlucky", folder + "/piece"];
  await writeFile(file, "x".repeat(400_000));
  const names = Array.from({ length: 60 }, (_, i) => `${pack}/${i}`);
  await Promise.all(names.map((name) => store.put(name, file, "video/mp4")));
  assert.equal(await fate(store.copyTo(second, pack, "digest")), "StoreUnavailable");
  const answer = store.head(pack + "/1").then((found) => found?.bytes);
  assert.equal(await Promise.race([answer.catch(String), pause(2000, "blocked")]), 400_000);
});

test("VD-201 no error of the store carries its message, a key, an address or a secret", async () => {
  const [key, file] = ["m/drama/hidden-film", folder + "/plant"];
  await writeFile(file, "x");
  const told = `<Error><Code>Teapot</Code><Message>${key}?X-Amz-Signature=1 ${door.env.STORE_SECRET}</Message></Error>`;
  const heal = door.plant(() => true, told);
  const ends = await Promise.allSettled([
    store.get(key, folder + "/none"),
    store.put(key, file, "video/mp4"),
    store.head(key),
    store.list(key),
    store.remove(key),
    store.open(key, "video/mp4"),
    store.parts(key, "id"),
    store.complete(key, "id", []),
    store.abort(key, "id"),
    store.abandon(key),
    store.digest(key + "/"),
    store.openUploads(key),
  ]);
  heal();
  assert.equal(ends.length, 12);
  for (const end of ends) {
    assert.ok(end.status === "rejected" && end.reason instanceof api.StoreUnavailable);
    const seen = inspect(end.reason, { depth: 9, showHidden: true });
    assert.doesNotMatch(seen, /X-Amz|hidden-film|localtest|127\.0\.0\.1/u);
  }
});

test("VD-201 a missing setting switches the store off; a dead store fails without naming an address", async () => {
  assert.equal(api.openStore({ ...door.env, STORE_SECRET: "" }), null);
  const dead = at(DEAD);
  await assert.rejects(dead.head("m/drama/film"), (error) => {
    assert.ok(error instanceof api.StoreUnavailable);
    assert.doesNotMatch(`${error.message} ${error.stack ?? ""}`, /127\.0\.0\.1|film|Signature/u);
    return true;
  });
});
