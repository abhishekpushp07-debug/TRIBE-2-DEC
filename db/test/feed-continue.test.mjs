// VD-408 (plan 07): the row "continue watching": one card per drama with the right episode.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { Member, ask, longer } from "./feed-member.ts";
import { force, plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_continue", startApi, buildFeed);
after(() => app.close());
/** 40 dramas of 8 episodes; 1 to 5 are free. Released a day ago and before. */
const dramas = await plant(
  app.s,
  times(40, (i) => ({ channel: app.channel(i), minutes: 1500 + i })),
);
await longer(app.s, dramas, 8);
const drama = (/** @type {number} */ i) => dramas[i] ?? "";
const ROW = "GET /api/v1/me/continue";
/** The row in short: drama, episode, second. */
const row = async (/** @type {Member} */ who) => {
  const { status, body, text } = await who.ask(ROW);
  assert.equal(status, 200, text);
  return body.items.map(({ drama: { id }, episode: e }) => [id, e.number, e.position_ms / 1000]);
};

test("VD-408.02 a finished episode gives way to the next, a finished drama leaves, a new release brings it to the front", async () => {
  const a = await Member.join(app);
  await a.watch([drama(0)], { number: 2, seconds: 40, minutes: 50 });
  await a.watch([drama(1)], { number: 3, seconds: "all", minutes: 40 });
  await a.watch([drama(2)], { number: 8, seconds: "all", minutes: 30 });
  await a.watch([drama(31)], { number: 5, seconds: "all", minutes: 20 }); // the last free one
  await force(app.s, "update app.episodes set season = 2 where drama_id = $1 and number > 6", [
    drama(32),
  ]);
  await a.watch([drama(32)], { number: 6, seconds: "all", minutes: 10 }); // the last of its season
  assert.deepEqual(await row(a), [
    [drama(32), 7, 0],
    [drama(31), 6, 0],
    [drama(1), 4, 0],
    [drama(0), 2, 40],
  ]);
  await force(
    app.s,
    `with e as (insert into app.episodes (drama_id, owner_id, number, state, published_at, media_id)
       select drama_id, owner_id, 9, 'published', now(), media_id from app.episodes where drama_id = $1 and number = 8 returning id) select id from e`,
    [drama(2)],
  );
  assert.deepEqual((await row(a))[0], [drama(2), 9, 0]);
});

test("VD-408.03 a locked episode is named and has no address; with a grant it is open", async () => {
  const a = await Member.join(app);
  await a.watch([drama(3)], { number: 5, seconds: "all" });
  const locked = (await a.ask(ROW)).body.items[0]?.episode;
  assert.deepEqual([locked?.number, locked?.locked, locked?.play], [6, true, null]);
  await app.s.seed(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'staff', 'k1')",
    [a.account.id, drama(3)],
  );
  const open = (await a.ask(ROW)).body.items[0]?.episode;
  assert.deepEqual([open?.number, open?.locked], [6, false]);
});

test("VD-408.04 a held drama leaves the row and comes back at the same second", async () => {
  const a = await Member.join(app);
  await a.watch([drama(4), drama(5)], { number: 2, seconds: 33 });
  const before = await row(a);
  assert.equal(before.length, 2);
  await app.s.seed("update app.dramas set held = true where id = $1", [drama(4)]);
  assert.deepEqual(await row(a), [[drama(5), 2, 33]]);
  await app.s.seed(
    "update app.watch_state set seen_at = seen_at - interval '1 day', seq = seq - 86400000 where viewer_id = $1",
    [a.account.id],
  ); // a day goes by
  assert.deepEqual(await row(a), [[drama(5), 2, 33]]);
  await app.s.seed("update app.dramas set held = false where id = $1", [drama(4)]);
  assert.deepEqual(await row(a), before);
  for (const state of ["hidden", "removed"]) {
    await force(app.s, "update app.dramas set state = $2 where id = $1", [drama(5), state]);
    assert.deepEqual(await row(a), [[drama(4), 2, 33]], state);
    await force(app.s, "update app.dramas set state = 'published' where id = $1", [drama(5)]);
    assert.deepEqual(await row(a), before, `${state} and put back`);
  }
});

test("VD-408.09 a removed card stays away on every phone until the drama is played again", async () => {
  const a = await Member.join(app);
  await a.watch([drama(6)], { number: 2, seconds: 40, minutes: 10 });
  const route = `DELETE /api/v1/me/continue/${drama(6)}`;
  for (let turn = 0; turn < 2; turn += 1) assert.equal((await a.ask(route)).status, 200);
  assert.deepEqual(await row(a), []);
  const kept = "select 1 as n from app.watch_state where viewer_id = $1";
  assert.equal((await app.s.seed(kept, [a.account.id])).length, 1, "the history keeps it");
  await a.watch([drama(6)], { number: 2, seconds: 50 });
  assert.deepEqual(await row(a), [[drama(6), 2, 50]]);
  assert.equal((await a.ask("DELETE /api/v1/me/continue/x")).status, 404);
});

test("VD-408.10 cleared history empties the row, late records bring nothing back, and nobody else reads it", async () => {
  const [a, b] = [await Member.join(app), await Member.join(app)];
  await a.watch([drama(7), drama(8)], { minutes: 5 });
  assert.equal((await row(a)).length, 2);
  await app.s.seed(
    "insert into app.watch_spans (viewer_id, kind, from_ms, until_ms) values ($1, 'clear', 0, extract(epoch from now()) * 1000 + 1)",
    [a.account.id],
  );
  await a.watch([drama(9)], { minutes: 30 });
  assert.deepEqual(await row(a), []);
  await b.watch([drama(7)]);
  assert.deepEqual(await row(b), [[drama(7), 1, 60]]);
  await b.ask(`DELETE /api/v1/me/continue/${drama(7)}`);
  for (const who of [a.account, null])
    for (const table of ["continue_removed", "viewer_places"])
      assert.equal((await app.s.as(who, `select * from app.${table}`)).length, 0, table);
  await app.s.seed("update app.sessions set revoked_at = now() where account_id = $1", [
    b.account.id,
  ]);
  for (const route of [ROW, `DELETE /api/v1/me/continue/${drama(7)}`]) {
    assert.equal((await ask(app, route)).status, 401, route);
    assert.equal((await b.ask(route)).body.code, "SESSION_EXPIRED", route);
  }
});

test("VD-408.14 an episode only swiped past makes no card and moves none", async () => {
  const a = await Member.join(app);
  await a.watch(dramas.slice(10, 30), { seconds: 25 });
  assert.deepEqual(await row(a), []);
  await a.watch([drama(10)], { number: 2, seconds: 30, minutes: 9 });
  await a.watch([drama(10)], { number: 4, seconds: 12 });
  assert.deepEqual(await row(a), [[drama(10), 2, 30]]);
  await force(
    app.s,
    "update app.media_assets set duration_ms = 40000 where drama_id = $1 and kind = 'episode'",
    [drama(11)],
  );
  await a.watch([drama(11)], { seconds: 20 });
  assert.deepEqual((await row(a))[0], [drama(11), 1, 20], "half of a short episode is a card");
});
