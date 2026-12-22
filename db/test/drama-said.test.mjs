// VD-110.04, VD-110.06 (plan 07, 0104): the rating of a drama between what was said of it, its episodes and two who change it at once.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Studio } from "./drama-studio.ts";

/** @type {Studio} */
let studio;
before(async () => {
  studio = await Studio.open("said");
});
after(() => studio.s.close());
const RATED = "array[rating] || descriptors";

/** The creator in a transaction of his own that stays open until `end`. @param {string} sql @param {unknown[]} values */
async function begin(sql, values) {
  const { s, creator } = studio;
  const client = await s.api.connect();
  await client.query("begin");
  await client.query("select set_config('try.actor_id', $1, true)", [creator.id]);
  await client.query("select set_config('try.session_epoch', '1', true)");
  const { rows } = await client.query("select pg_backend_pid() as pid");
  const done = client.query(sql, values);
  const end = async () => {
    await done;
    await client.query("commit");
    client.release();
  };
  return { pid: Number(rows[0]?.pid), done, end };
}

test("VD-110.04 two episodes rated at the same moment both count, whoever ends last", async () => {
  const id = await studio.slots(2);
  const rate = `update app.episodes set rating = $3, descriptors = array[$4] where drama_id = $1 and number = $2`;
  const first = await begin(rate, [id, 1, "UA16", "sex"]);
  await first.done;
  const second = await begin(rate, [id, 2, "UA7", "themes"]);
  const waiting = "select cardinality(pg_blocking_pids($1)) as n";
  for (let turn = 0; (await studio.s.seed(waiting, [second.pid]))[0]?.n !== 1; turn += 1) {
    assert.ok(turn < 100, "the second waits for the first");
    await new Promise((done) => setTimeout(done, 20));
  }
  await first.end();
  await second.end();
  assert.equal(await studio.value(id, RATED), "{UA16,sex,themes}");
});

test("VD-110.04 reasons said alone, and a title, leave the rating that was said of the drama itself", async () => {
  const id = await studio.slots(1);
  await studio.episodes(id, [1, 1], "rating = 'UA16', descriptors = '{sex}'");
  await studio.set(id, "descriptors = '{themes}'");
  await studio.set(id, "title = 'Another'");
  assert.equal(await studio.value(id, RATED), "{UA16,themes,sex}");
  await studio.episodes(id, [1, 1], "rating = null, descriptors = '{}'");
  assert.equal(await studio.value(id, RATED), "{U,themes}");
  const own = studio.set(id, "own_rating = 'U'");
  await assert.rejects(own, { code: "42501" }, "what was said is written by saying it");
});

test("VD-110.04 a planned drama keeps its rating when its only rated episode is rated no more", async () => {
  const id = await studio.slots(1, { rating: null });
  await studio.episodes(id, [1, 1], "rating = 'UA7', descriptors = '{themes}'");
  await studio.set(id, "state = 'scheduled', release_at = now() + interval '1 hour'");
  await studio.episodes(id, [1, 1], "rating = null, descriptors = '{}'");
  assert.equal(await studio.value(id, RATED), "{UA7,themes}");
});

test("VD-110.06 the floor of the platform outlives every change of the episodes", async () => {
  const id = await studio.slots(2);
  const floor =
    "update app.dramas set rating_floor = 'UA13', descriptors = '{violence}' where id = $1";
  await studio.s.asWorker(floor, [id]);
  await studio.episodes(id, [1, 1], "rating = 'UA16', descriptors = '{sex}'");
  assert.equal(await studio.value(id, RATED), "{UA16,violence,sex}");
  await studio.episodes(id, [1, 1], "rating = 'U', descriptors = '{}'");
  const remove = "delete from app.episodes where drama_id = $1 and number = 2";
  await studio.s.seed("update app.episodes set media_id = null where drama_id = $1", [id]);
  await studio.s.seed("delete from app.media_assets where drama_id = $1", [id]);
  await studio.s.as(studio.creator, remove, [id]);
  assert.equal(await studio.value(id, RATED), "{UA13,violence}");
});
