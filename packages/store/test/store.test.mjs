// VD-201: the store adapter against the strict double, or against a real S3 server named by STORE_TEST_ENDPOINT.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { NetworkInTransaction, inScope } from "@tribe/policy";
import { front, slowStore } from "../dist/test/front.js";

const MIB = 1024 * 1024;
/** @type {import("../dist/src/index.js").Store} */
let store;
/** @type {typeof import("../dist/src/index.js")} */
let api;
/** @type {import("../dist/test/front.js").Front} */
let door;
/** @type {string} */
let folder;

before(async () => {
  assert.ok(
    existsSync(new URL("../dist/src/index.js", import.meta.url)),
    "the store adapter exists",
  );
  api = await import("../dist/src/index.js");
  door = await front();
  const opened = api.openStore(door.env);
  assert.ok(opened);
  store = opened;
  folder = await mkdtemp("/tmp/store-");
});
after(async () => {
  door.close();
  await rm(folder, { recursive: true });
});

/** @param {Buffer} body */
const sha = (body) => createHash("sha256").update(body).digest("base64");
/** fetch() sets the length itself from the body. @param {Record<string, string>} headers */
const sent = (headers) => Object.entries(headers).filter(([name]) => name !== "content-length");
/** @param {{ url: string, headers: Record<string, string> }} grant @param {Buffer} body */
async function send({ url, headers }, body) {
  const reply = await fetch(url, {
    method: "PUT",
    headers: sent(headers),
    body: new Uint8Array(body),
  });
  return { status: reply.status, text: await reply.text() };
}
/** @param {{ key: string, uploadId: string, number: number }} part @param {Buffer} body */
const grantFor = (part, body) =>
  store.signPart({ ...part, bytes: body.length, checksum: sha(body) });

test("VD-201 a file comes back byte for byte; a missing one is null, not an error", async () => {
  const [from, to] = [folder + "/a", folder + "/b"];
  await writeFile(from, "one segment");
  await store.put("p/drama/pack/1.m4s", from, "video/mp4");
  assert.equal((await store.head("p/drama/pack/1.m4s"))?.bytes, 11);
  await store.get("p/drama/pack/1.m4s", to);
  assert.equal(await readFile(to, "utf8"), "one segment");
  assert.equal(await store.head("p/drama/pack/2.m4s"), null);
  await assert.rejects(store.get("p/drama/pack/2.m4s", to), api.StoreUnavailable);
});

test("VD-201 list and remove by prefix work past one page and touch nothing beside it", async () => {
  const file = folder + "/small";
  await writeFile(file, "x");
  const names = Array.from({ length: 1001 }, (_, i) => `p/drama/many/${i}`);
  await store.put("p/drama/many-more/0", file, "text/plain");
  await Promise.all(names.map((name) => store.put(name, file, "text/plain")));
  assert.equal((await store.list("p/drama/many/")).length, 1001);
  await store.remove("p/drama/many/");
  assert.deepEqual(await store.list("p/drama/many/"), []);
  assert.equal((await store.list("p/drama/many-more/")).length, 1);
  await assert.rejects(store.remove("p/"), /one folder/u);
  await assert.rejects(store.remove(""), /one folder/u);
});

test("VD-201 VD-204 parts signed with their checksum arrive, and the finish carries every checksum", async () => {
  const key = "m/drama/film";
  const [first, last] = [Buffer.alloc(8 * MIB, 1), Buffer.from("the end")];
  const uploadId = await store.open(key, "video/mp4");
  assert.deepEqual(await store.parts(key, uploadId), []);
  const grant = await grantFor({ key, uploadId, number: 1 }, first);
  const query = new URL(grant.url).searchParams;
  assert.equal(query.get("X-Amz-Expires"), "900");
  assert.equal(query.get("X-Amz-SignedHeaders"), "content-length;host;x-amz-checksum-sha256");
  assert.equal((await send(grant, first)).status, 200);
  const early = await store.parts(key, uploadId);
  assert.deepEqual(
    early?.map(({ number, bytes, checksum }) => ({ number, bytes, checksum })),
    [{ number: 1, bytes: first.length, checksum: sha(first) }],
  );
  assert.equal((await send(await grantFor({ key, uploadId, number: 2 }, last), last)).status, 200);
  const all = await store.parts(key, uploadId);
  assert.ok(all);
  assert.equal(all.length, 2);
  await store.complete(key, uploadId, all);
  assert.equal((await store.head(key))?.bytes, first.length + last.length);
  assert.equal(await store.parts(key, uploadId), null, "the finished upload is no longer open");
});

test("VD-204 a changed byte, another length and another checksum are all refused by the store", async () => {
  const key = "m/drama/changed";
  const good = Buffer.alloc(1000, 7);
  const bad = Buffer.from(good);
  bad[500] = 8;
  const uploadId = await store.open(key, "video/mp4");
  const grant = await grantFor({ key, uploadId, number: 1 }, good);
  const changed = await send(grant, bad);
  assert.deepEqual([changed.status, /<Code>(\w+)</u.exec(changed.text)?.[1]], [400, "BadDigest"]);
  assert.equal((await send(grant, good.subarray(1))).status, 403);
  const forged = { ...grant, headers: { ...grant.headers, "x-amz-checksum-sha256": sha(bad) } };
  assert.equal((await send(forged, bad)).status, 403);
  assert.deepEqual(await store.parts(key, uploadId), []);
  await store.abandon(key);
});

test("VD-202 a cover is one signed address for one exact picture", async () => {
  const key = "m/drama/cover";
  const body = Buffer.from("a small picture");
  const ask = { key, bytes: body.length, checksum: sha(body), type: "image/png" };
  const grant = await store.signPut(ask);
  const other = { ...grant, headers: { ...grant.headers, "content-type": "text/html" } };
  assert.equal((await send(other, body)).status, 403);
  assert.equal((await send(grant, Buffer.from("A small picture"))).status, 400);
  assert.equal((await send(grant, body)).status, 200);
  assert.deepEqual(await store.head(key), { bytes: body.length, checksum: sha(body) });
});

test("VD-205 abandon removes every open upload and the object of one key, and can be repeated", async () => {
  const key = "m/drama/dead";
  const ids = await Promise.all([store.open(key, "video/mp4"), store.open(key, "video/mp4")]);
  const beside = await store.open(key + "2", "video/mp4");
  const file = folder + "/dead";
  await writeFile(file, "x");
  await store.put(key, file, "video/mp4");
  await store.abandon(key);
  assert.deepEqual(await Promise.all(ids.map((id) => store.parts(key, id))), [null, null]);
  assert.equal(await store.head(key), null);
  await store.abandon(key);
  assert.deepEqual(await store.parts(key + "2", beside), []);
  await store.abandon(key + "2");
});

test("VD-201 two hundred calls at once on a slow store wait their turn and none of them fails", async () => {
  const slow = await slowStore();
  const far = api.openStore({ ...door.env, STORE_ENDPOINT: slow.url });
  assert.ok(far);
  const asked = Array.from({ length: 200 }, (_, i) => far.head(`p/drama/pack/${i}`));
  const found = await Promise.allSettled(asked);
  slow.close();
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
