// VD-307: what a takedown needs from the store: a copy that the store makes itself, and a small list that no cache keeps long.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { test } from "node:test";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { openStore, StoreUnavailable } from "../dist/src/index.js";
import { front } from "../dist/test/front.js";

test("VD-307 a copy inside the store keeps bytes, type and cache rule; the list is asked for again after seconds", async (t) => {
  const door = await front();
  t.after(door.close);
  const folder = await mkdtemp("/tmp/store-");
  t.after(() => rm(folder, { recursive: true }));
  const store = openStore(door.env);
  assert.ok(store);
  const [Bucket, id, secret] = [
    door.env.STORE_BUCKET,
    door.env.STORE_KEY_ID,
    door.env.STORE_SECRET,
  ];
  const client = new S3Client({
    endpoint: door.env.STORE_ENDPOINT,
    region: door.env.STORE_REGION,
    credentials: { accessKeyId: id, secretAccessKey: secret },
    forcePathStyle: true,
  });
  /** @param {string} Key */
  const look = async (Key) => {
    const r = await client.send(new GetObjectCommand({ Bucket, Key }));
    return [await r.Body?.transformToString(), r.ContentType, r.CacheControl];
  };
  await writeFile(folder + "/a", "abc");
  await store.put("p/drama/one/a.m4s", folder + "/a", "video/iso.segment");
  await store.copy("p/drama/one/a.m4s", "p/drama/two/a.m4s");
  // A name never gets other bytes, so whoever has a file never asks for it again.
  const rule = "public, max-age=31536000, immutable";
  assert.deepEqual(await look("p/drama/two/a.m4s"), ["abc", "video/iso.segment", rule]);
  await store.putJson("edge/blocked.json", '{"a":1}', 5);
  assert.deepEqual(await look("edge/blocked.json"), ['{"a":1}', "application/json", "max-age=5"]);
  await store.copy("edge/blocked.json", "edge/copy.json");
  assert.deepEqual(await look("edge/copy.json"), ['{"a":1}', "application/json", "max-age=5"]);
  await assert.rejects(store.copy("p/drama/one/b.m4s", "p/drama/two/b.m4s"), StoreUnavailable);
  client.destroy();
});
