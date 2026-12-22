// VD-511.04, VD-511.07: what I follow, by its newest episode, with the episodes I have not seen; what is withdrawn leaves with one
// line, and a new season brings a drama back to the top.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { pick, release, story, whole } from "./numbers-lab.ts";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** What a simple model knows of a drama that I follow. @typedef {{ id: string, at: number, last: number, unseen: Set<string> }} Followed */
const FOLLOWS = "/api/v1/me/follows";
/** @type {World} */
let w;
before(async () => {
  w = await World.open("followlist", "app.releases");
});
after(async () => {
  await w.close();
});

/** Dramas that I follow, the first of them the oldest, one after the other a minute apart. @param {Person} me @param {number} count */
async function followed(me, count, episodes = 2) {
  const all = [];
  for (let n = 0; n < count; n += 1) {
    const drama = await story(w, episodes);
    assert.equal((await w.call(`PUT /api/v1/me/dramas/${drama.id}/follow`, me)).status, 200);
    await w.admin.query(
      "update app.releases set released_at = now() - make_interval(mins => $2) where drama_id = $1",
      [drama.id, 1000 - n],
    );
    all.push(drama);
  }
  return all;
}
/** What somebody watched of an episode, as the play lane stores it. @param {Person} who @param {string} episode @param {[number, boolean]} place */
const watched = (who, episode, [position, finished]) =>
  w.admin.query(
    `insert into app.watch_state (viewer_id, episode_id, position_ms, finished, seq) values ($1, $2, $3, $4, extract(epoch from now()) * 1000)
       on conflict (viewer_id, episode_id) do update set position_ms = excluded.position_ms, finished = excluded.finished`,
    [who.id, episode, position, finished],
  );
/** The list and the model agree. @param {Person} me @param {Followed[]} model */
async function agree(me, model) {
  const list = await whole(w, FOLLOWS, me);
  assert.deepEqual(
    list.map((row) => [at(row, "id"), at(row, "unseen")]),
    model.toSorted((a, b) => b.at - a.at).map(({ id, unseen }) => [id, unseen.size]),
  );
  const newest = list.map((row) => Date.parse(word(row, "newest_at")));
  assert.deepEqual(
    newest,
    newest.toSorted((a, b) => b - a),
  );
}

test("VD-511.04 50 followed dramas and random releases: the newest episode on top, with the number of unseen ones", async () => {
  const [me, other] = [await w.person(), await w.person()];
  /** @type {Followed[]} */
  const model = (await followed(me, 50)).map(({ id, episodes }, n) => ({
    id,
    at: n - 50,
    last: 2,
    unseen: new Set(episodes),
  }));
  await agree(me, model);
  const comesOut = async (/** @type {Followed} */ one, /** @type {number} */ round) => {
    one.last += 1;
    one.unseen.add(await release(w, { id: one.id, number: one.last }));
    one.at = round;
  };
  const isPlanned = async (/** @type {Followed} */ one) => {
    one.last += 1;
    await release(w, { id: one.id, number: one.last, state: "scheduled" });
  };
  const isSeen = async (/** @type {Followed} */ one) => {
    for (const episode of [...one.unseen].slice(0, 1)) {
      await watched(me, episode, Math.random() < 0.5 ? [31_000, false] : [900, true]);
      one.unseen.delete(episode);
    }
  };
  /** Four seconds are none, and what somebody else saw is not mine. @param {Followed} one */
  const isSwiped = async (one) => {
    for (const episode of [...one.unseen].slice(0, 1)) {
      await watched(me, episode, [4000, false]);
      await watched(other, episode, [60_000, true]);
    }
  };
  const moves = [comesOut, comesOut, comesOut, isPlanned, isSeen, isSeen, isSwiped];
  for (let round = 1; round <= 120; round += 1) {
    await pick(moves)(pick(model), round);
    if (round % 20 === 0) await agree(me, model);
  }
  assert.deepEqual(await whole(w, FOLLOWS, other), []);
  assert.equal((await w.call(`GET ${FOLLOWS}`)).status, 401);
  assert.equal((await w.call(`GET ${FOLLOWS}?after=made-up`, me)).status, 400);
});

test("VD-511.07 a withdrawn drama leaves the list with one line, and a second season brings the oldest to the top", async () => {
  const me = await w.person();
  const ids = (await followed(me, 10, 3)).map(({ id }) => id);
  const [oldest = "", gone = ""] = ids;
  const { channel } = await story(w);
  await w.call(`PUT /api/v1/me/channels/${channel}/follow`, me);
  await w.admin.query("update app.dramas set state = 'hidden' where id = $1", [gone]);
  await w.admin.query("update app.channels set state = 'suspended' where id = $1", [channel]);
  const read = await w.call(`GET ${FOLLOWS}`, me);
  assert.deepEqual(
    items(read.body).map((row) => at(row, "id")),
    ids.filter((id) => id !== gone).toReversed(),
    "nine are left, the oldest is the last",
  );
  const lines = [
    { id: gone, kind: "drama", reason: "unavailable" },
    { id: channel, kind: "channel", reason: "rules" },
  ];
  assert.deepEqual(at(read.body, "gone"), lines, "and one line for each that went away");

  const season = await release(w, { id: oldest, number: 4 });
  await w.admin.query("update app.episodes set season = 2 where id = $1", [season]);
  const next = await w.call(`GET ${FOLLOWS}`, me);
  assert.partialDeepStrictEqual(items(next.body)[0], { id: oldest, unseen: 4 });
  assert.equal((await w.call(`DELETE /api/v1/me/dramas/${gone}/follow`, me)).status, 200);
  const [, left] = lines;
  assert.deepEqual(at((await w.call(`GET ${FOLLOWS}`, me)).body, "gone"), [left], "one line less");
});
