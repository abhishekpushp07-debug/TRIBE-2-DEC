// VD-609.08 (plan 07): how often the end card of a drama was seen and tapped, and what was watched next because of it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { api as phones, beacon, send, ticket } from "./beacon-lab.ts";
import { admin, ask, newAccount, newDrama, read, uuid } from "./drama-lab.ts";
import { countNow, creator, now } from "./roll-lab.ts";

/** What the creator's page says. @param {string} drama */
async function said(drama) {
  const answer = await ask(phones, `GET /api/v1/studio/dramas/${drama}/end-card`, { who: creator });
  const body = await read(answer);
  assert.equal(answer.status, 200, JSON.stringify(body));
  return body;
}

const episodesOf = (/** @type {any} */ drama) =>
  drama.episodes.map((/** @type {any} */ e) => String(e.id));
/**
 * What the phone of viewer `i` sends at the end of the drama: 1,000 see the card, 137 tap it, and 90 of those begin the next drama.
 * @param {number} i @param {{ drama: string, next: string[], other: string[] }} ids
 */
function ending(i, { drama, next, other }) {
  const at = Date.now() - 20_000;
  const signal = (/** @type {string} */ kind, /** @type {number} */ after) => ({
    id: uuid(),
    kind,
    drama,
    at: at + after,
  });
  const play = (
    /** @type {string | undefined} */ episode,
    /** @type {string} */ source,
    /** @type {number} */ after,
  ) => beacon({ episode, source, first: "feed", at: at + after });
  const signals =
    i < 137 ? [signal("card_seen", 0), signal("card_tapped", 1000)] : [signal("card_seen", 0)];
  const plays = [];
  if (i < 90) plays.push(play(next[0], "next", 2000));
  if (i < 30) plays.push(play(next[1], "next", 9000)); // the second episode began by itself: the same visit
  if (i >= 90 && i < 110) plays.push(play(other[0], "feed", 3000), play(other[1], "next", 9000)); // tapped, then went elsewhere
  if (i >= 200 && i < 240) plays.push(play(next[0], "next", 4000)); // seen but not tapped: they came another way
  return { text: ticket(), signals, plays };
}

test("VD-609.08 a thousand endings with 137 taps and 90 plays of the next drama: the page says so, also after every beacon came twice", async () => {
  const next = await newDrama(creator.id, { released: 2 });
  const other = await newDrama((await newAccount()).id, { released: 2 });
  const ids = { drama: String(now.drama.id), next: episodesOf(next), other: episodesOf(other) };
  const calls = Array.from({ length: 1000 }, (_, i) => ending(i, ids));
  for (const round of [1, 2]) {
    for (let from = 0; from < calls.length; from += 20) {
      const sent = calls
        .slice(from, from + 20)
        .map(({ text, signals, plays }) => send(text, plays, { signals }));
      for (const answer of await Promise.all(sent)) assert.equal(answer.status, 200);
    }
    await countNow();
    const { shown, tapped, plays, next: followed } = await said(ids.drama);
    assert.deepEqual([shown, tapped, plays], [1000, 137, 90], `round ${round}`);
    assert.deepEqual(followed, [{ id: next.id, title: "Test drama", plays: 90 }]);
  }
});

test("VD-609.08 a tap late in the evening and a play after midnight belong together, on the day of the tap; the creator's own taps count nowhere", async () => {
  const next = await newDrama(creator.id, { released: 1 });
  const [viewer, own] = [uuid(), creator.id];
  const midnight =
    "((now() at time zone 'Asia/Kolkata')::date::timestamp at time zone 'Asia/Kolkata')";
  for (const who of [viewer, own]) {
    await admin.query(
      `insert into app.watch_signals (day, happened, at, id, viewer_id, drama_id, kind)
       select (now() at time zone 'Asia/Kolkata')::date, ${midnight} - interval '20 seconds', now() - interval '3 minutes', gen_random_uuid(), $1, $2, 'card_tapped'`,
      [who, now.drama.id],
    );
    await admin.query(
      `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, first, outcome)
       select (now() at time zone 'Asia/Kolkata')::date, ${midnight} + interval '5 seconds', now() - interval '2 minutes', gen_random_uuid(), $1, $2, 1, 5000, 5000, 0, 5000, 300, 0, 'next', 'next', 'playing'`,
      [who, next.episodes[0].id],
    );
  }
  await countNow();
  const { rows } = await admin.query(
    "select (now() at time zone 'Asia/Kolkata')::date - day as back, plays::int from app.next_plays where drama_id = $1",
    [now.drama.id],
  );
  assert.deepEqual(rows, [{ back: 1, plays: 1 }]);
  assert.equal((await said(now.drama.id)).plays, 1);
});

test("VD-609.08 the numbers belong to the channel's team", async () => {
  const route = `GET /api/v1/studio/dramas/${String(now.drama.id)}/end-card`;
  assert.equal((await ask(phones, route, { who: await newAccount() })).status, 404);
  assert.equal((await ask(phones, route)).status, 401);
  assert.equal(
    (await ask(phones, "GET /api/v1/studio/dramas/x/end-card", { who: creator })).status,
    404,
  );
  const { shown, tapped, plays, next } = await said(now.drama.id);
  assert.deepEqual([shown, tapped, plays, next], [0, 0, 0, []]);
});
