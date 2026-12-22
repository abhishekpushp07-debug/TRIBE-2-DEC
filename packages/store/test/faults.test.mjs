// VD-201: a store that is slow, silent, angry or not there, and what the callers learn of it.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { after, test } from "node:test";
import { inspect } from "node:util";
import { NetworkInTransaction, inScope } from "@tribe/policy";
import * as api from "../dist/src/index.js";
import { front, slowStore } from "../dist/test/front.js";

const door = await front();
const store = api.openStore(door.env);
assert.ok(store);
const folder = await mkdtemp("/tmp/store-");
after(async () => {
  door.close();
  await rm(folder, { recursive: true });
});

test("VD-201 two hundred calls at once on a slow store wait their turn and none of them fails", async (t) => {
  const slow = await slowStore(1000);
  t.after(slow.close);
  const far = api.openStore({ ...door.env, STORE_ENDPOINT: slow.url });
  assert.ok(far);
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
  const far = api.openStore({ ...door.env, STORE_ENDPOINT: silent.url });
  assert.ok(far);
  const key = "m/drama/film";
  const began = Date.now();
  const ends = await Promise.allSettled([
    far.head(key),
    far.open(key, "video/mp4"),
    far.parts(key, "id"),
    far.complete(key, "id", []),
    far.abort(key, "id"),
    far.abandon(key),
  ]);
  for (const end of ends) {
    assert.ok(end.status === "rejected" && end.reason instanceof api.StoreUnavailable);
  }
  assert.ok(Date.now() - began < 10_000, `${Date.now() - began} ms`);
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
  const dead = api.openStore({ ...door.env, STORE_ENDPOINT: "http://127.0.0.1:1" });
  assert.ok(dead);
  await assert.rejects(dead.head("m/drama/film"), (error) => {
    assert.ok(error instanceof api.StoreUnavailable);
    assert.doesNotMatch(`${error.message} ${error.stack ?? ""}`, /127\.0\.0\.1|film|Signature/u);
    return true;
  });
});
