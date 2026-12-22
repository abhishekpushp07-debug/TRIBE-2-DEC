// VD-711.12: what was released before the matcher is printed beside the daily work, also when workers die on the way.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, symlink } from "node:fs/promises";
import { after, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import * as dbs from "../../../db/testdb.mjs";
import { clip, one, openShop } from "../dist/test/media/shop.js";

const { root, admin, url, shop, at, put, next, row } = await openShop("reprint", dbs);
const main = new URL("../dist/src/main.js", import.meta.url).pathname;
/** @type {Set<import("node:child_process").ChildProcess>} */
const running = new Set();
after(() => {
  for (const child of running) child.kill("SIGKILL");
});
const count = async (/** @type {string} */ sql) =>
  Number((await one(admin, `select count(*)::int as n from ${sql}`)).n);
const printed = () => count("app.fingerprints where sound is not null");

/** A real media worker of its own process. @param {string} id */
function start(id) {
  const uncaged = process.getuid?.() === 0 ? "" : "1";
  const env = { PATH: process.env.PATH, DATABASE_URL: url, WORKER_ID: id, WORKER_ROLE: "media" };
  const media = { MEDIA_WORK_DIR: shop.root, MEDIA_STORE_DIR: at, MEDIA_UNCAGED: uncaged };
  const child = spawn(process.execPath, [main], { env: { ...env, ...media }, stdio: "ignore" });
  running.add(child);
  return child;
}
/** @param {number} n */
async function until(n) {
  for (let i = 0; i < 1200 && (await printed()) < n; i++) await pause(50);
  const now = await printed();
  assert.ok(now >= n, `${String(now)} of ${String(n)} are printed`);
}
/** Makes one real episode and 499 more live ones with the same package, all from before the matcher. */
async function live() {
  const s = await put(await clip(`${root}/film.mp4`, { seconds: 3, picture: "smptebars" }));
  assert.equal(await next(), "ready");
  const { package: whole } = await row(s);
  const copy = `with d as (select drama_id, owner_id from app.episodes where id = $1),
      e as (insert into app.episodes (drama_id, owner_id, number) select drama_id, owner_id, n from d, generate_series(2, 500) n returning id, drama_id, owner_id)
    insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
      select owner_id, drama_id, id, 'episode', 1, '{x}', 'm/' || id, 'ready', encode(sha256(id::text::bytea), 'hex'), replace(id::text, '-', ''), repeat('b', 64), '{}' from e
      returning package`;
  const { rows } = await admin.query(copy, [s.episode]);
  await mkdir(`${at}/p/${s.drama}`, { recursive: true });
  for (const { package: name } of rows)
    await symlink(`${at}/p/${s.drama}/${String(whole)}`, `${at}/p/${s.drama}/${String(name)}`);
  await admin.query(
    "update app.episodes e set media_id = m.id from app.media_assets m where m.episode_id = e.id and e.media_id is null",
  );
  await admin.query("delete from app.fingerprints");
}

test("VD-711.12 five hundred live episodes without prints, two workers killed: each is printed once", async () => {
  await live();
  for (const [id, enough] of /** @type {const} */ ([
    ["one", 60],
    ["two", 160],
  ])) {
    const [a, b] = [start(id), start(`${id}-b`)];
    await until(enough);
    a.kill("SIGKILL");
    b.kill("SIGTERM");
    await admin.query("update app.print_tasks set leased_until = now()"); // the time of a lease later
  }
  start("three");
  start("four");
  await until(500);
  await pause(300);
  assert.equal(await printed(), 500);
  assert.equal(await count("app.print_tasks"), 0, "nothing is left to do");
  assert.equal(await count("app.fingerprints where seconds = 3 and length(hashes) = 72"), 500);
});
