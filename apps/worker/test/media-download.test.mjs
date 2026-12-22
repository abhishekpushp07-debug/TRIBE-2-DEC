// The master is read into a private folder and trusted only when its size and every part's checksum match the upload.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { before, test } from "node:test";
import { scratch } from "../dist/test/media/files.js";

const PART = 8 * 1024 * 1024;
const key = "m/drama/file";
const root = await scratch("download");
before(() => {
  assert.ok(
    existsSync(new URL("../src/media/download.ts", import.meta.url)),
    "the download exists",
  );
});

/** @param {Buffer} b @param {"hex" | "base64"} [as] */
const sha = (b, as = "hex") => createHash("sha256").update(b).digest(as);

/** A store holding `bytes`, and the asset row that promised `promised`. @param {Buffer} bytes @param {Buffer} promised */
async function stored(bytes, promised) {
  const { folderStore } = await import("../dist/src/media/store.js");
  const { download } = await import("../dist/src/media/download.js");
  const store = folderStore(await mkdtemp(join(root, "store-")));
  const file = join(root, "upload");
  await writeFile(file, bytes);
  await store.put(key, file, "video/mp4");
  const parts = [];
  for (let at = 0; at < promised.length; at += PART)
    parts.push(sha(promised.subarray(at, at + PART), "base64"));
  const asset = { object_key: key, bytes: promised.length, checksums: parts };
  const dir = await mkdtemp(join(root, "work-"));
  return { store, dir, run: () => download(store, asset, dir) };
}

test("VD-206 a file of three parts arrives whole, with its SHA-256", async () => {
  const bytes = Buffer.alloc(2 * PART + 77, 7);
  bytes[PART + 1] = 9;
  const { run } = await stored(bytes, bytes);
  const { file, sha256 } = await run();
  assert.equal(sha256, sha(bytes));
  assert.deepEqual(await readFile(file), bytes);
});

test("VD-206 a changed byte in the second part, a short or missing object: refused before any tool opens it", async () => {
  const promised = Buffer.alloc(2 * PART + 77, 7);
  const changed = Buffer.from(promised);
  changed[PART + 5] = 8;
  await assert.rejects((await stored(changed, promised)).run(), /part 2 .* checksum/);
  await assert.rejects((await stored(promised.subarray(1), promised)).run(), /size/);
  const gone = await stored(promised, promised);
  await gone.store.remove("m/");
  await assert.rejects(gone.run(), /size/);
});

test("VD-206 a full disk stops the download before the first byte", async () => {
  const { store, dir } = await stored(Buffer.from("x"), Buffer.from("x"));
  const { download } = await import("../dist/src/media/download.js");
  const huge = { object_key: key, bytes: 2 ** 60, checksums: [] };
  const lying = { ...store, head: () => Promise.resolve({ bytes: 2 ** 60 }) };
  await assert.rejects(download(lying, huge, dir), /disk/);
});

test("the folder store lists, counts and removes by prefix, and never leaves its folder", async () => {
  const { store, dir } = await stored(Buffer.from("x"), Buffer.from("x"));
  const file = join(dir, "a");
  await writeFile(file, "abc");
  await store.put("p/d/one/a.m4s", file, "video/iso.segment");
  await store.put("p/d/one/360/b.m4s", file, "video/iso.segment");
  await store.put("p/d/two/a.m4s", file, "video/iso.segment");
  const listed = await store.list("p/d/one/");
  assert.deepEqual(listed.map((x) => [x.key, x.bytes]).sort(), [
    ["p/d/one/360/b.m4s", 3],
    ["p/d/one/a.m4s", 3],
  ]);
  await store.remove("p/d/one/");
  assert.deepEqual(await store.list("p/d/one/"), []);
  assert.deepEqual(await store.head("p/d/two/a.m4s"), { bytes: 3 });
  await assert.rejects(store.get("../../etc/hostname", file), /key/);
  assert.equal((await stat(file)).size, 3);
});
