// VD-209 and VD-213: disk is counted before it is used, and what a dead worker left behind is found again.
import assert from "node:assert/strict";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { NoRoom } from "../dist/src/media/jobs.js";
import { reserve } from "../dist/src/media/room.js";
import { sweep } from "../dist/src/media/sweep.js";
import { asWorker, one, openShop, seed } from "../dist/test/media/shop.js";

const { root, admin, pool, shop, store, at } = await openShop("room", dbs);
const GB = 1e9;

test("VD-209 three files of 2 GB on a disk of 4: one runs, the others wait", async () => {
  const work = `${root}/disk`;
  for (const name of ["", "/a", "/b", "/c"]) await mkdir(work + name);
  const keep = { keepFree: 0.1, disk: () => Promise.resolve({ free: 4 * GB, total: 4.3 * GB }) };
  await reserve(`${work}/a`, 2 * GB, keep);
  await assert.rejects(reserve(`${work}/b`, 2 * GB, keep), NoRoom);
  await assert.rejects(reserve(`${work}/c`, 2 * GB, keep), NoRoom);
  for (const name of ["b", "c"]) await rm(`${work}/${name}`, { recursive: true });
  await writeFile(`${work}/a/master`, Buffer.alloc(1000));
  await reserve(`${work}/a`, 2.5 * GB, keep);
});

test("VD-213 the sweep removes what ended jobs left, and nothing that is live or in work", async () => {
  /** @param {string} id @param {string} state */
  const left = async (id, state) => {
    const s = await seed(admin);
    await admin.query(
      "update app.media_jobs set package = $2, state = $3, leased_by = case $3 when 'leased' then 'x' end, lease_until = case $3 when 'leased' then now() + interval '1 min' end, attempt = 1 where id = $1",
      [s.job, id, state],
    );
    const folder = `${at}/p/${s.drama}/${id}`;
    await mkdir(folder, { recursive: true });
    await writeFile(`${folder}/master.m3u8`, "x");
    return s;
  };
  const [dead, working, used] = [
    await left("a".repeat(32), "dead"),
    await left("b".repeat(32), "leased"),
    await left("c".repeat(32), "done"),
  ];
  await admin.query("update app.media_assets set package = repeat('c', 32) where id = $1", [
    used.asset,
  ]);
  for (const name of [`${working.job}-1`, `${working.job}-0`, `${dead.job}-1`])
    await mkdir(`${shop.root}/${name}`);
  await sweep({ tx: asWorker(pool, "w"), store, root: shop.root });
  const kept = await Promise.all(
    [dead, working, used].map(async ({ drama }) => (await store.list(`p/${drama}/`)).length),
  );
  assert.deepEqual(kept, [0, 1, 1]);
  assert.deepEqual(await readdir(shop.root), [`${working.job}-1`]);
  assert.equal(
    (await one(admin, "select package from app.media_jobs where id = $1", [dead.job])).package,
    null,
  );
});

test("VD-624.07 the folder of a ticket's file stays while somebody looks at it, and leaves with a dead worker", async () => {
  const { owner } = await seed(admin);
  const [{ id: ticket }] = (
    await admin.query(
      `insert into app.tickets (channel_id, account_id, reason, language, due_at)
       select c.id, c.owner_id, 'OTHER', 'hi', now() from app.channels c where c.owner_id = $1 returning id`,
      [owner],
    )
  ).rows;
  /** @param {string} letter @param {string} lease */
  const file = async (letter, lease) => {
    const { rows } = await admin.query(
      `insert into app.ticket_files (ticket_id, account_id, type, bytes, checksum, sent_key, state, tries, lease_until)
       values ($1, $2, 'image/png', 1, $3, $3, 'checking', 2, now() + $4::interval) returning id`,
      [ticket, owner, `${letter.repeat(43)}=`, lease],
    );
    return String(rows[0].id);
  };
  const [live, dead] = [await file("a", "5 minutes"), await file("b", "-1 second")];
  for (const name of [`${live}-2`, `${live}-1`, `${dead}-2`]) await mkdir(`${shop.root}/${name}`);
  await sweep({ tx: asWorker(pool, "w"), store, root: shop.root });
  assert.equal((await readdir(shop.root)).includes(`${live}-2`), true, "somebody is looking at it");
  assert.equal(
    (await readdir(shop.root)).some((n) => n === `${live}-1` || n === `${dead}-2`),
    false,
  );
});
