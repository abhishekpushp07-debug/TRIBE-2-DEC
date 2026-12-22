// VD-202.06 and VD-205.04: what dies half way, and what meets the sweep at its deadline, leaves nothing half behind.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as testdb from "../../../db/testdb.mjs";
import { asked, inWaves, plan, small, studio } from "../dist/test/studio.js";
import { DEAD, cleared, program, rounds, sweep } from "../dist/test/sweeper.js";

const world = await studio("upcrash", testdb);
after(() => world.close());
/** The uploads that are open at the store. @param {string[]} ids */
async function openAt(ids) {
  const open = await world.store.openUploads("m/");
  return open.filter(({ key }) => ids.includes(key.split("/")[2] ?? ""));
}

test("VD-202 a hundred uploads that died around the store's answer leave nothing behind", async () => {
  const all = await world.crowd(100);
  const ids = all.map(({ id }) => id);
  // Fifty died after the store had opened the upload and before its id was written down; fifty before the store.
  const lost = "update app.media_assets set upload_id = null where id = any ($1)";
  await world.admin.query(lost, [ids.slice(0, 50)]);
  const never = await inWaves(ids.slice(50), (id) => world.row(id));
  await Promise.all(never.map((row) => world.store.abort(row.object_key, row.upload_id)));
  await world.admin.query(lost, [ids.slice(50)]);
  assert.equal((await openAt(ids)).length, 50);
  await world.admin.query(DEAD, [ids]);
  await sweep(world, 2, 100);
  assert.deepEqual(await openAt(ids), []);
  // The whole quota is back.
  const who = all[0]?.who;
  assert.ok(who);
  const { drama } = await world.drama(who);
  const files = Array.from({ length: 100 }, () => plan(small, { kind: "trailer" }));
  assert.equal((await world.start(who, drama, files)).length, 100);
});

test("VD-202 an API killed while the store opens an upload leaves it to the sweep", async () => {
  const { who, id } = await world.begin(small);
  const api = await program(world);
  const heal = world.door.lose((req) => {
    if (req.method !== "POST" || req.url?.includes(id) !== true) return false;
    api.proc.kill("SIGKILL");
    return true;
  });
  const headers = { authorization: `Bearer ${who.token}`, "content-type": "application/json" };
  const body = JSON.stringify({ parts: asked(small) });
  await assert.rejects(
    fetch(`${api.url}/api/v1/uploads/${id}/parts`, { method: "POST", headers, body }),
  );
  await api.exited;
  heal();
  assert.equal((await world.row(id)).upload_id, null);
  assert.equal((await openAt([id])).length, 1);
  await world.admin.query(DEAD, [[id]]);
  await sweep(world, 1, 1);
  assert.deepEqual(await openAt([id]), []);
});

test("VD-205 two hundred finishes against the sweep leave a queued file or nothing", async (t) => {
  const all = await world.crowd(200);
  const ids = all.map(({ id }) => id);
  // Each deadline passes while its own finish runs, and two processes sweep all the time.
  const over = new AbortController();
  const sweeper = (async () => {
    while (!over.signal.aborted) await rounds(world, 2);
  })();
  await inWaves(all, ({ who, id }) =>
    Promise.all([
      world.call(who, `POST uploads/${id}/finish`),
      world.admin.query(`${DEAD} and state = 'uploading'`, [[id]]),
    ]),
  );
  over.abort();
  await sweeper;
  await rounds(world, 3);
  const ends = await inWaves(ids, (id) => world.end(id));
  const queued = ends.filter((end) => end === "queued 1 file").length;
  const gone = ends.filter((end) => end === "expired 0 no file").length;
  t.diagnostic(`${queued} finished, ${gone} swept`);
  assert.equal(queued + gone, 200, [...new Set(ends)].join("; "));
  assert.ok((await cleared(world)) >= gone);
});
