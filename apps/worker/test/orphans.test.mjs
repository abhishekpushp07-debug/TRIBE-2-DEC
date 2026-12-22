// VD-205.05: masters that no row knows leave the store after two days, and a run that would delete too much deletes nothing.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import pg from "pg";
import { adminClient, cloneDb } from "../../../db/testdb.mjs";
import { openStore } from "../../../packages/store/dist/src/index.js";
import { front } from "../../../packages/store/dist/test/front.js";
import { clearOrphans } from "../dist/src/media/orphans.js";

/** @type {Awaited<ReturnType<typeof cloneDb>>} */
let d;
/** @type {Awaited<ReturnType<typeof adminClient>>} */
let admin;
/** @type {pg.Pool} */
let pool;
/** @type {import("../../../packages/store/dist/test/front.js").Front} */
let door;
/** @type {import("../../../packages/store/dist/src/index.js").Store} */
let store;
/** @type {string} */
let folder;
before(async () => {
  d = await cloneDb("orphans");
  admin = await adminClient(d.name);
  pool = new pg.Pool({ connectionString: d.urls.app_worker, max: 1 });
  door = await front();
  const opened = openStore(door.env);
  assert.ok(opened);
  store = opened;
  folder = await mkdtemp("/tmp/orphans-");
  await writeFile(folder + "/file", "x");
});
after(async () => {
  await pool.end();
  await admin.end();
  await d.drop();
  door.close();
  await rm(folder, { recursive: true });
});

const DAY = 86_400_000;
const later = () => new Date(Date.now() + 3 * DAY);
const drama = crypto.randomUUID();
/** So many masters of one drama at the store. @param {number} count */
async function files(count) {
  const keys = Array.from({ length: count }, () => `m/${drama}/${crypto.randomUUID()}`);
  await Promise.all(keys.map((key) => store.put(key, folder + "/file", "video/mp4")));
  return keys;
}
/** Rows that know these files. @param {string[]} keys */
async function known(keys) {
  await admin.query(
    `with a as (insert into app.accounts (issuer, subject) values ('https://issuer.test', $2) returning id),
       c as (insert into app.channels (owner_id, name) select id, 'Test' from a returning id, owner_id),
       d as (insert into app.dramas (channel_id, owner_id, title, language) select id, owner_id, 'Test', 'hi' from c returning id, owner_id)
     insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key)
       select d.owner_id, d.id, 'trailer', 1, '{x}', k from d, unnest($1::text[]) k`,
    [keys, crypto.randomUUID()],
  );
}
const at = async () => new Set((await store.list("m/")).map(({ key }) => key));

test("VD-205 twenty unknown masters leave after two days, twenty known ones of the same age stay", async () => {
  const [kept, lost] = [await files(20), await files(20)];
  await known(kept);
  const [open, mine] = [`m/${drama}/${crypto.randomUUID()}`, kept[0] ?? ""];
  await store.open(open, "video/mp4");
  await store.open(mine, "video/mp4");
  assert.deepEqual(await clearOrphans(pool, store, new Date()), { found: 0, removed: 0 });
  assert.equal((await at()).size, 40, "nothing goes before its two days are over");
  const heal = door.slow(50);
  assert.deepEqual(await clearOrphans(pool, store, later()), { found: 21, removed: 21 });
  assert.equal(heal(), 8, "so many at a time, not all at once");
  assert.deepEqual(await at(), new Set(kept));
  assert.ok(lost.length === 20 && (await store.openUploads(open)).length === 0);
  assert.equal((await store.openUploads(mine)).length, 1);
});

test("VD-205 a run that would delete more than 5 percent and more than 25 files deletes none", async () => {
  const lost = await files(26);
  const { found, removed } = await clearOrphans(pool, store, later());
  assert.deepEqual([found, removed], [26, 0]);
  const left = await at();
  assert.ok(lost.every((key) => left.has(key)));
});

test("VD-205 a run that knows none of the old files deletes none: it is looking at the wrong rows", async (t) => {
  const other = await front();
  const blind = new pg.Pool({ connectionString: d.urls.app_user, max: 1 });
  t.after(async () => {
    other.close();
    await blind.end();
  });
  const far = openStore(other.env);
  assert.ok(far);
  const keys = Array.from({ length: 4 }, () => `m/${drama}/${crypto.randomUUID()}`);
  await Promise.all(keys.map((key) => far.put(key, folder + "/file", "video/mp4")));
  await known(keys);
  assert.deepEqual(await clearOrphans(blind, far, later()), { found: 4, removed: 0 });
  assert.equal((await far.list("m/")).length, 4);
  assert.deepEqual(await clearOrphans(pool, far, later()), { found: 0, removed: 0 });
});

test("VD-205 names of another form are never touched", async () => {
  await store.put("m/by-hand/film", folder + "/file", "video/mp4");
  await clearOrphans(pool, store, later());
  assert.ok(await store.head("m/by-hand/film"));
});
