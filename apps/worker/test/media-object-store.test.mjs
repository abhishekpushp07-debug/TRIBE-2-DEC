// VD-201, VD-207: the media role on the object store itself, as it runs in production. The folder is only for local work.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { openStore } from "../../../packages/store/dist/src/index.js";
import { front } from "../../../packages/store/dist/test/front.js";
import { clip, openShop } from "../dist/test/media/shop.js";

const MAIN = new URL("../dist/src/main.js", import.meta.url).pathname;
/** The worker with these settings; `ended` answers with its exit code. @param {Record<string, string>} env */
function start(env) {
  const uncaged = process.getuid?.() === 0 ? "" : "1";
  const child = spawn(process.execPath, [MAIN], {
    env: { PATH: process.env.PATH, WORKER_ID: "bucket", MEDIA_UNCAGED: uncaged, ...env },
  });
  const told = { text: "" };
  for (const pipe of [child.stdout, child.stderr])
    pipe.setEncoding("utf8").on("data", (/** @type {string} */ part) => (told.text += part));
  return { child, told, ended: new Promise((ok) => child.on("exit", ok)) };
}

test("VD-201, VD-207 with the store's settings the media role reads and writes there and needs no folder", async (t) => {
  const { root, url, shop, put, row, stored } = await openShop("bucket", dbs);
  const door = await front();
  t.after(door.close);
  const store = openStore(door.env);
  assert.ok(store);
  const film = await clip(`${root}/film.mp4`, { seconds: 1, size: "540x960" });
  const s = await put(film);
  await store.put(s.key, film, "video/mp4");
  const work = { WORKER_ROLE: "media", MEDIA_WORK_DIR: shop.root, MEDIA_KEEP_FREE: "1" };
  const { child, told, ended } = start({ DATABASE_URL: url, ...work, ...door.env });
  const done = async () => (await row(s)).job === "done";
  for (const end = Date.now() + 60_000; !(await done()) && child.exitCode === null;)
    assert.ok(Date.now() < end, told.text.slice(-500));
  assert.equal(child.exitCode, null, told.text.slice(-500));
  const { package: made } = await row(s);
  const files = (await store.list(`p/${s.drama}/${String(made)}/`)).map(({ key }) => key);
  assert.ok(
    files.some((key) => key.endsWith("/master.m3u8")),
    files.join(),
  );
  assert.deepEqual(await stored("p"), [], "nothing was written to a folder");
  child.kill("SIGTERM");
  assert.equal(await ended, 0);
});
