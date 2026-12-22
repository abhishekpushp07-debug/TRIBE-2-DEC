// VD-413.01, VD-414.08, VD-417.03 (plan 07): the search rows. Every public drama and channel has one, written with the change
// itself, and nothing else is ever in them.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Stage, outcome } from "./drama.ts";
import { channels, times } from "./feed-world.ts";
import { indexed, release } from "./search-world.ts";

/** @type {Stage} */
let s;
before(async () => {
  s = await Stage.open("search_rows");
  const [found] = await s.seed("select to_regclass('app.search_dramas') is not null as ok");
  assert.equal(found?.ok, true, "the search rows exist");
});
after(() => s.close());

test("VD-413.01 a draft, held, unlisted, hidden or removed drama has no row, and its row leaves with the change", async () => {
  const [shown = "", held, unlisted, hidden, removed, draft] = await release(
    s,
    times(6, (i) => ({ title: `Zubrowka ${i}` })),
  );
  assert.equal(
    (await indexed(s, [shown, held, unlisted, hidden, removed, draft].map(String))).length,
    6,
  );
  await s.asWorker("update app.dramas set held = true where id = $1", [held]);
  await s.seed("update app.dramas set listed = false where id = $1", [unlisted]);
  await s.seed("update app.dramas set state = 'hidden' where id = $1", [hidden]);
  await s.asWorker("update app.dramas set state = 'removed' where id = $1", [removed]);
  await s.seed("alter table app.dramas disable trigger guard_move");
  await s.seed("update app.dramas set state = 'draft', published_at = null where id = $1", [draft]);
  await s.seed("alter table app.dramas enable trigger guard_move");
  assert.deepEqual(await indexed(s, [shown, held, unlisted, hidden, removed, draft].map(String)), [
    shown,
  ]);
  await s.asWorker("update app.dramas set held = false where id = $1", [held]);
  assert.equal((await indexed(s, [String(held)])).length, 1, "a lifted hold brings it back");
});

test("VD-413.01 the row changes in the same step as the drama, or not at all", async () => {
  const [id = ""] = await release(s, [{ title: "Pehla Naam" }]);
  const words = "select words::text as word from app.search_dramas where drama_id = $1";
  await s.seed("begin");
  await s.seed("update app.dramas set title = 'Doosra Naam' where id = $1", [id]);
  assert.match(String((await s.seed(words, [id]))[0]?.word), /dusra/u);
  await s.seed("rollback");
  assert.doesNotMatch(String((await s.seed(words, [id]))[0]?.word), /dusra/u);
});

test("VD-413.01 no login reads or writes the rows: only the search itself does", async () => {
  const [id] = await release(s, [{ title: "Sirf Khoj" }]);
  const [one, two] = [await s.account(), await s.account()];
  const tries = [
    "select drama_id as id from app.search_dramas",
    "update app.search_dramas set quality = 1000000 where drama_id = $1",
    "delete from app.search_channels where channel_id = $1",
    "insert into app.search_words (word, spelling, near) values ($1, 'x', '{x}')",
  ];
  for (const who of [null, one, two])
    for (const sql of tries)
      assert.equal(await outcome(s.as(who, sql, sql.includes("$1") ? [id] : [])), "42501", sql);
});

test("VD-413.01, VD-413.15 a suspended or closed channel leaves with its dramas, and comes back whole", async () => {
  const [channel = ""] = await channels(s, 1);
  await s.seed("update app.channels set name = 'Nukkad Natak' where id = $1", [channel]);
  const ids = await release(
    s,
    times(20, (i) => ({ channel, title: `Nukkad ${i}` })),
  );
  const row = "select channel_id as id from app.search_channels where channel_id = $1";
  assert.deepEqual(
    [(await indexed(s, ids)).length, (await s.seed(row, [channel])).length],
    [20, 1],
  );
  for (const state of ["suspended", "closed"]) {
    await s.asWorker("update app.channels set state = $2 where id = $1", [channel, state]);
    assert.deepEqual(
      [(await indexed(s, ids)).length, (await s.seed(row, [channel])).length],
      [0, 0],
    );
    await s.asWorker("update app.channels set state = 'active' where id = $1", [channel]);
    assert.deepEqual(
      [(await indexed(s, ids)).length, (await s.seed(row, [channel])).length],
      [20, 1],
    );
  }
});

/** The length step of one drama's row. @param {string | undefined} id */
async function lengthOf(id) {
  const rows = await s.seed(
    `select l.word from app.search_dramas d, unnest(array['short', 'medium', 'long']) as l (word)
     where d.drama_id = $1 and d.words @@ format('''#%s''', l.word)::tsquery`,
    [id],
  );
  return rows.map((row) => row.word).join(" ");
}
test("VD-417.03 the length is every released episode added up, in three steps", async () => {
  const minute = 60_000;
  const lengths = [30 * minute - 1000, 30 * minute, 90 * minute, 90 * minute + 1000];
  const steps = ["short", "medium", "medium", "long"];
  const ids = await release(
    s,
    lengths.map((_, i) => ({ title: `Lamba ${i}` })),
  );
  for (const [i, id] of ids.entries()) {
    await s.seed(
      "update app.media_assets set duration_ms = $2 where drama_id = $1 and kind = 'episode'",
      [id, lengths[i]],
    );
    assert.equal(await lengthOf(id), steps[i]);
  }
  await s.seed(
    `insert into app.episodes (drama_id, owner_id, number) select id, owner_id, 2 from app.dramas where id = $1`,
    [ids[0]],
  );
  await s.ready(String(ids[0]));
  assert.equal(await lengthOf(ids[0]), "short", "a draft does not count");
  await s.seed("update app.episodes set state = 'published' where drama_id = $1 and number = 2", [
    ids[0],
  ]);
  assert.equal(await lengthOf(ids[0]), "medium");
  const [row] = await s.seed("select episodes as n from app.search_dramas where drama_id = $1", [
    ids[0],
  ]);
  assert.equal(row?.n, 2);
});

test("VD-414.08, VD-413.21 other names belong to the drama's owner, in fixed places, and a held one is not searched", async () => {
  const [id = ""] = await release(s, [{ title: "Asli Naam" }]);
  const [{ id: owner } = { id: "" }] = await s.seed(
    "select owner_id as id from app.dramas where id = $1",
    [id],
  );
  await s.seed(
    "insert into app.session_epochs (actor_id, epoch) values ($1, 1) on conflict do nothing",
    [owner],
  );
  const add = `insert into app.search_names (drama_id, kind, place, name, plain) values ($1, $2, $3, $4, $5) returning drama_id as id`;
  const me = { id: owner, token: "" };
  assert.equal(await outcome(s.as(me, add, [id, "spelling", 1, "Asalee Nam", " asali nam "])), 1);
  assert.equal(await outcome(s.as(me, add, [id, "spelling", 6, "Sixth", " siksth "])), "23514");
  assert.equal(await outcome(s.as(me, add, [id, "actor", 1, "Kamina Khan", " kamina khan "])), 1);
  assert.equal(
    await outcome(s.as(await s.account(), add, [id, "story", 1, "revenge", " revenge "])),
    "42501",
  );
  assert.equal(await outcome(s.as(null, add, [id, "story", 1, "revenge", " revenge "])), "42501");
  const [row] = await s.seed(
    "select words::text as word from app.search_dramas where drama_id = $1",
    [id],
  );
  assert.match(String(row?.word), /asali/u);
  assert.doesNotMatch(String(row?.word), /kamina/u);
  assert.equal(
    (await s.as(null, "select name as word from app.search_names where drama_id = $1", [id]))
      .length,
    1,
  );
});
