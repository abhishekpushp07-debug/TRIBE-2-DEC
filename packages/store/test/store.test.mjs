// VD-201: the store adapter against the strict double, or against a real S3 server named by STORE_TEST_ENDPOINT.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { after, before, mock, test } from "node:test";
import { front } from "../dist/test/front.js";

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

/** Puts one small file. @param {string} key @param {string} text */
async function plant(key, text) {
  const file = folder + "/plant-" + key.replaceAll("/", "-");
  await writeFile(file, text);
  await store.put(key, file, "video/mp4");
}

/** Puts the same small file under each name, eight at a time. @param {string[]} names */
async function plantAll(names) {
  const file = folder + "/small";
  await writeFile(file, "x");
  for (let i = 0; i < names.length; i += 8) {
    await Promise.all(names.slice(i, i + 8).map((name) => store.put(name, file, "text/plain")));
  }
}

test("VD-201 files of 0, 1 and 8 MiB + 1 bytes come back byte for byte; a missing one is null", async () => {
  const [from, to] = [folder + "/a", folder + "/b"];
  const bodies = [0, 1, 8 * MIB + 1].map((size) => Buffer.alloc(size, 7));
  for (const [i, body] of bodies.entries()) {
    const key = `p/drama/sizes/${i}`;
    await writeFile(from, body);
    await store.put(key, from, "video/mp4");
    assert.equal((await store.head(key))?.bytes, body.length);
    await store.get(key, to);
    assert.ok(body.equals(await readFile(to)));
  }
  const listed = await store.list("p/drama/sizes/");
  assert.deepEqual(
    listed.map(({ key, bytes }) => [key, bytes]),
    bodies.map((body, i) => [`p/drama/sizes/${i}`, body.length]),
  );
  assert.ok(listed.every(({ at }) => Math.abs(at.getTime() - Date.now()) < 120_000));
  assert.equal(await store.head("p/drama/pack/2.m4s"), null);
  await assert.rejects(store.get("p/drama/pack/2.m4s", to), api.StoreUnavailable);
});

test("VD-208 a long read ends when its caller stops it", async () => {
  await plant("p/drama/stopped/1", "abc");
  const stop = AbortSignal.abort();
  await assert.rejects(store.get("p/drama/stopped/1", folder + "/never", stop));
});

test("VD-201 list and remove by prefix work past one page and touch nothing beside it", async () => {
  const names = Array.from({ length: 1001 }, (_, i) => `p/drama/many/${i}`);
  await plantAll(["p/drama/many-more/0", ...names]);
  assert.equal((await store.list("p/drama/many/")).length, 1001);
  await store.remove("p/drama/many");
  assert.deepEqual(await store.list("p/drama/many/"), []);
  assert.equal((await store.list("p/drama/many-more/")).length, 1);
  await plantAll(["c/drama/cover/640.jpg"]);
  await assert.doesNotReject(
    store.remove("c/drama/cover/"),
    "the pictures everybody may see go too",
  );
  assert.deepEqual(await store.list("c/"), []);
  const calls = door.calls.length;
  for (const short of ["", "m/", "p/x", "p/x/", "c/x", "outside/a/b", "x/y/z"]) {
    await assert.rejects(store.remove(short), /one folder/u);
  }
  assert.equal(door.calls.length, calls, "refused before the store is called");
});

test("VD-201 bulk work takes eight files at a time, so it never waits in its own line, and stops at a failure", async (t) => {
  const other = await front();
  t.after(other.close);
  const second = api.openStore(other.env);
  assert.ok(second);
  const pack = "p/drama/bulk";
  await plantAll(Array.from({ length: 40 }, (_, i) => `${pack}/${i}`));
  const digest = await store.digest(pack);
  /** The most calls at once during this work. @param {() => Promise<unknown>} work */
  const most = async (work) => {
    const fast = door.slow(50);
    await work();
    return fast();
  };
  const calls = door.calls.length;
  const heal = door.plant((req) => req.method === "DELETE", "<Error><Code>Teapot</Code></Error>");
  await assert.rejects(store.remove(pack), api.StoreUnavailable);
  heal();
  assert.ok(door.calls.length - calls < 20, "forty files, and the first refusal ends the work");
  const seen = {
    digest: await most(() => store.digest(pack)),
    copyTo: await most(() => store.copyTo(second, pack, digest)),
    remove: await most(() => store.remove(pack)),
  };
  assert.deepEqual(seen, { digest: 8, copyTo: 8, remove: 8 });
  assert.deepEqual(await store.list(pack), []);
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
  const sums = Buffer.concat([first, last].map((body) => Buffer.from(sha(body), "base64")));
  const whole = { bytes: first.length + last.length, checksum: sha(sums) + "-2" };
  assert.deepEqual(await store.head(key), whole);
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
  assert.equal((await send({ ...grant, headers: {} }, good)).status, 403, "no checksum named");
  assert.deepEqual(await store.parts(key, uploadId), []);
  await store.abandon(key);
});

test("VD-203 an address is dead 15 minutes and 1 second after it was signed", async () => {
  const key = "m/drama/late";
  const body = Buffer.from("late");
  const ask = { key, bytes: body.length, checksum: sha(body), type: "image/png" };
  /** @param {number} seconds */
  const signedAgo = async (seconds) => {
    mock.timers.enable({ apis: ["Date"], now: Date.now() - seconds * 1000 });
    const grant = await store.signPut(ask).finally(() => {
      mock.timers.reset();
    });
    return (await send(grant, body)).status;
  };
  assert.equal(await signedAgo(901), 403);
  assert.equal(await store.head(key), null);
  assert.equal(await signedAgo(880), 200);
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

test("VD-201 a package copied to a second store has the same digest there; a changed copy is refused", async (t) => {
  const other = await front();
  t.after(other.close);
  const second = api.openStore(other.env);
  assert.ok(second);
  const pack = "p/drama/sealed/";
  const files = { "1.m4s": "one", "2.m4s": "two", "list/index.m3u8": "#EXTM3U" };
  for (const [name, text] of Object.entries(files)) await plant(pack + name, text);
  await plant("p/drama/sealed-not/1.m4s", "a neighbour");
  const lines = Object.entries(files).map(
    ([name, text]) => `${name}:${createHash("sha256").update(text).digest("hex")}`,
  );
  const digest = createHash("sha256").update(lines.sort().join("\n")).digest("hex");
  assert.equal(await store.digest(pack), digest);
  assert.equal(await store.digest("p/drama/sealed"), digest, "with or without its last slash");
  await store.copyTo(second, pack, digest);
  await store.copyTo(second, pack, digest);
  assert.equal(await second.digest(pack), digest);
  assert.equal((await second.list("p/")).length, 3);

  // One file of the first store is damaged later: the proven copy is left alone.
  await plant(pack + "2.m4s", "tWo");
  await assert.doesNotReject(store.copyTo(second, pack, digest));
  assert.equal(await second.digest(pack), digest);
  // The same damage before the first copy: it is refused and does not stay.
  await second.remove(pack);
  await assert.rejects(store.copyTo(second, pack, digest), api.CopyDiffers);
  assert.deepEqual(await second.list(pack), []);
  await store.remove(pack + "2.m4s");
  await assert.rejects(store.copyTo(second, pack, digest), api.CopyDiffers, "one file is missing");
});
