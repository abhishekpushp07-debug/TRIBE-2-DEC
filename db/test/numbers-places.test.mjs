// VD-509.03: no page carries a number of its own, so page, feed, search and channel show what the one small answer says for the
// same moment; and the search names a channel's followers with the same statement.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { channels } from "./feed-world.ts";
import { counting, times } from "./numbers-lab.ts";
import { openSearch } from "./search-app.ts";
import { release } from "./search-world.ts";
import { at, items, word } from "./social-world.ts";

const app = await openSearch("numbers_places");
after(() => app.close());
/** One worker transaction of the social lane. @type {import("../../apps/worker/dist/src/social/counts.js").Work} */
const work = async (fn) => {
  const c = await app.s.worker.connect();
  try {
    await c.query("begin");
    await c.query(
      "select set_config('try.worker_id', 'places', true), set_config('try.job_kind', 'social', true)",
    );
    const value = await fn(c);
    await c.query("commit");
    return value;
  } finally {
    c.release();
  }
};
const NAMES = ["views", "likes", "saves", "follows", "shares", "comments"];
/** @param {unknown} body @returns {string[]} */
const keysIn = (body) =>
  typeof body !== "object" || body === null
    ? []
    : Object.entries(body).flatMap(([key, value]) => [key, ...keysIn(value)]);

/** A channel with twenty dramas of five episodes each, which stand in the feed and in the search. */
async function stage() {
  const [home = ""] = await channels(app.s, 1);
  await app.s.seed("update app.channels set name = 'Saanjh Ghar' where id = $1", [home]);
  const dramas = await release(
    app.s,
    times(20, (n) => ({ channel: home, title: `Saanjh ${n}`, minutes: 20 - n })),
  );
  await app.s.seed(
    `insert into app.episodes (drama_id, owner_id, number, state, published_at)
       select d.id, d.owner_id, n, 'published', now() from app.dramas d, generate_series(2, 5) n where d.id = any ($1)`,
    [dramas],
  );
  await buildFeed({ pool: app.s.worker, worker: "places" }, new Date());
  return { home, dramas };
}
/** What each place shows, as the ids whose numbers it asks for. @param {{ home: string, dramas: string[] }} stage */
async function places({ home, dramas }) {
  const named = "select handle from app.handles where channel_id = $1 and current";
  const [row] = await app.s.seed(named, [home]);
  const feed = (await app.call("GET /api/v1/public/feed?language=hi")).body;
  const channel = (await app.call(`GET /api/v1/public/channels/${String(row?.handle)}`)).body;
  const pages = [];
  const episodes = [];
  for (const id of dramas) {
    const list = (await app.call(`GET /api/v1/public/dramas/${id}/episodes`)).body;
    pages.push(list, (await app.call(`GET /api/v1/public/dramas/${id}`)).body);
    episodes.push(...list.episodes.map((one) => one.id));
  }
  for (const page of [...pages, feed, channel])
    assert.deepEqual(
      keysIn(page).filter((key) => NAMES.includes(key)),
      [],
      "a page has no number of its own",
    );
  assert.equal(episodes.length, 100);
  const found = (await app.ask("saanjh ghar")).body.channels.flatMap((one) => one.dramas);
  for (const list of [feed.dramas, found, channel.dramas]) assert.ok(list.length > 0);
  const ids = (/** @type {{ id: string }[]} */ cards) => cards.map((card) => card.id);
  return [
    [...dramas, home],
    episodes.slice(0, 50),
    episodes.slice(50),
    [...ids(feed.dramas), ...episodes.slice(20, 50)],
    [...ids(found), home],
    [home, ...ids(channel.dramas), ...episodes.slice(60, 80)],
  ];
}
/** Somebody likes, saves and follows some of these. @param {string[]} ids @param {string} home */
const somebody = (ids, home) =>
  app.s.seed(
    `insert into app.marks (account_id, target_id, kind, alerts) select a.id, t.id, t.kind, case when t.kind = 'follow' then 'all' end
       from (select id from app.accounts order by random() limit 1) a,
         (select id, case when random() < 0.5 then 'like' else 'save' end as kind from unnest($1::uuid[]) id where random() < 0.3 union all select $2, 'follow') t
       on conflict do nothing`,
    [ids, home],
  );

test("VD-509.03 100 episodes read from page, feed, search and channel, again and again while likes come: no difference", async () => {
  const { home, dramas } = await stage();
  const shown = await places({ home, dramas });
  /** Every text seen for one target at one stamp. @type {Map<string, Set<string>>} */
  const seen = new Map();
  let numbers = 0;
  /** One place asks for its numbers. Each time in another order, so no copy answers. @param {string[]} ids @param {number} minute */
  const read = async (ids, minute) => {
    const turn = minute % ids.length;
    const order = [...ids.slice(turn), ...ids.slice(0, turn)].join(",");
    const body = JSON.parse((await app.call(`GET /api/v1/public/counts?ids=${order}`)).text);
    const stamp = `${word(body, "as_of")} ${word(body, "views_as_of")}`;
    for (const card of items(body)) {
      const key = `${stamp} ${word(card, "id")}`;
      seen.set(key, (seen.get(key) ?? new Set()).add(JSON.stringify(card)));
      numbers += 1;
    }
  };
  await counting.foldCounts(work);
  for (let minute = 0; minute < 60; minute += 1) {
    await somebody([...dramas, ...shown.slice(1, 3).flat()], home);
    await Promise.all([
      counting.foldCounts(work),
      ...shown.map((ids, n) => read(ids, minute * 7 + n)),
    ]);
  }
  const stamps = new Set([...seen.keys()].map((key) => key.slice(0, key.lastIndexOf(" "))));
  assert.ok(stamps.size > 5 && numbers > 60 * 150, `${stamps.size} stamps, ${numbers} numbers`);
  assert.deepEqual(
    [...seen].filter(([, texts]) => texts.size > 1),
    [],
  );

  await counting.foldCounts(work);
  const answer = JSON.parse((await app.call(`GET /api/v1/public/counts?ids=${home}`)).text);
  const follows = at(items(answer)[0] ?? null, "follows");
  assert.ok(Number(follows) > 1);
  const again = (await app.ask({ q: "saanjh ghar", kind: "channels" })).body;
  assert.equal(again.channels[0]?.followers, follows, "the search says the same");
});
