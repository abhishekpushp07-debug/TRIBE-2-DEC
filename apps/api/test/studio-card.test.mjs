// VD-601.06, .07: the four numbers at the top of the Studio, against the rows they come from and against their own pages.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { creator, openApi } from "../../../db/test/drama-api.ts";
import { only } from "../../../db/test/drama.ts";
import { seedDrama } from "@tribe/fixtures";
import { lastFinishedDay } from "../dist/src/drama/studio/card.js";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("studiocard", startApi);
after(close);

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** @typedef {{ day: string, views: number, watch_ms: number, followers: number, unanswered: number }} Card */
/** @param {Account} as @returns {Promise<Card>} */
async function card(as) {
  const read = await call("GET /api/v1/me/studio/home", { as });
  assert.equal(read.status, 200, read.text);
  return JSON.parse(read.text).card;
}
/** The creator's own page of comments that nobody answered, to its end. @param {Account} as */
async function unanswered(as) {
  const ids = [];
  /** @type {string | null | undefined} */
  let next = "";
  while (typeof next === "string") {
    const after = next === "" ? "" : `&after=${next}`;
    const page = await call(`GET /api/v1/creator/comments?state=unanswered${after}`, { as });
    assert.equal(page.status, 200, page.text);
    /** @type {{ items: { id: string }[], next?: string | null }} */
    const read = JSON.parse(page.text);
    ids.push(...read.items.map(({ id }) => id));
    ({ next } = read);
  }
  return ids;
}

const COMMENT = `insert into app.comments (id, episode_id, drama_id, owner_id, account_id, parent_id, body, plain, state, reason)
  select uuidv7(), e.id, e.drama_id, e.owner_id, $2, $3, case when $4 = 'deleted' then '' else 'Kya baat hai' end, '', $4,
    case when $4 = 'held' then 'WORD' end from app.episodes e where e.id = $1 returning id`;
/** @typedef {{ episode: string, by: string, under?: string, state?: string }} Said */
/** @param {Said} said */
const comment = async ({ episode, by, under, state = "shown" }) =>
  only(await s.seed(COMMENT, [episode, by, under ?? null, state])).id;
/** @param {Said} said @param {number} times */
async function comments(said, times) {
  const ids = [];
  for (let i = 0; i < times; i += 1) ids.push(await comment(said));
  return ids;
}

test("of 30 comments 12 are answered, 3 held, 2 deleted and 1 is the creator's own: the card says 12, and its page lists these 12", async () => {
  const { account } = await creator(s, call);
  const { episodes } = await seedDrama(s.admin, account.id);
  const [first] = episodes;
  assert.ok(first);
  const [viewer, blocked] = [await s.account(), await s.account()];
  const [asked, own] = [
    { episode: first.id, by: viewer.id },
    { episode: first.id, by: account.id },
  ];
  await comments({ ...asked, state: "held" }, 3);
  await comments({ ...asked, state: "deleted" }, 2);
  await comments(own, 1);
  for (const under of await comments(asked, 12)) await comment({ ...own, under });
  const open = await comments(asked, 12);
  assert.equal(
    only(await s.seed("select count(*)::int as n from app.comments where parent_id is null")).n,
    30,
  );
  // Neither another viewer's word nor an answer that was taken back is an answer; who is blocked asks nothing.
  await comment({ ...asked, under: open[0] ?? "" });
  await comment({ ...own, under: open[1] ?? "", state: "hidden" });
  await comment({ episode: first.id, by: blocked.id });
  const block = "insert into app.blocks (owner_id, account_id) values ($1, $2)";
  await s.seed(block, [account.id, blocked.id]);
  assert.equal((await card(account)).unanswered, 12);
  assert.deepEqual(new Set(await unanswered(account)), new Set(open));
});

const DAY = lastFinishedDay(new Date());
const FOLLOW = `insert into app.marks (account_id, target_id, kind, alerts, created_at)
  select f, $2, 'follow', 'all', ($3::date + $4::interval) at time zone 'Asia/Kolkata' from unnest($1::uuid[]) f on conflict do nothing`;
/** The day before the card's, the card's own and the day after it. */
const PLAYS = `insert into app.episode_days (day, episode_id, drama_id, views, played_ms, watched_ms, starts)
  select $2::date + n, e.id, e.drama_id, $3::int + n, $4::int + n, 7, 900 from app.episodes e, generate_series(-1, 1) n where e.drama_id = $1`;

/** A channel with one to three dramas; its numbers follow from `i`. @param {number} i @param {string[]} fans */
async function busyChannel(i, fans) {
  const { account, channel } = await creator(s, call);
  const count = 1 + (i % 3);
  const [ofDrama, ofChannel] = [fans.slice(0, i % 7), fans.slice(3, 3 + (i % 4))];
  for (let d = 0; d < count; d += 1) {
    const { id, episodes } = await seedDrama(s.admin, account.id, { released: 2 });
    await s.seed(PLAYS, [id, DAY, 100 * i + d, 7000 * i + d]);
    // The first and the last moment of the day; some of these people follow the channel too.
    await s.seed(FOLLOW, [ofDrama, id, DAY, d === 0 ? "0" : "23:59:59.999"]);
    if (d === 0) await comments({ episode: episodes[0]?.id ?? "", by: fans[d] ?? "" }, i % 5);
  }
  await s.seed(FOLLOW, [ofChannel, channel.id, DAY, "12 hours"]);
  await s.seed(FOLLOW, [fans.slice(10, 11), channel.id, DAY, "-1 second"]);
  await s.seed(FOLLOW, [fans.slice(11, 12), channel.id, DAY, "24 hours"]);
  const episodes = only(
    await s.seed(
      "select count(*)::int as n from app.episodes e join app.dramas d on d.id = e.drama_id where d.channel_id = $1",
      [channel.id],
    ),
  ).n;
  const each = episodes / count;
  const more = (each * count * (count - 1)) / 2;
  return {
    account,
    want: {
      day: DAY,
      views: episodes * 100 * i + more,
      watch_ms: episodes * 7000 * i + more,
      followers: new Set([...ofDrama, ...ofChannel]).size,
      unanswered: i % 5,
    },
  };
}

test("50 channels: views, watch time, new followers and unanswered comments of the last finished day equal the rows, 200 of 200", async () => {
  const fans = [];
  for (let i = 0; i < 12; i += 1) fans.push((await s.account()).id);
  for (let i = 0; i < 50; i += 1) {
    const { account, want } = await busyChannel(i, fans);
    assert.deepEqual(await card(account), want, `channel ${String(i)}`);
    assert.equal((await unanswered(account)).length, want.unanswered);
  }
});

test("before 2 in the morning in India the card names the day before yesterday, from then on yesterday", () => {
  const at = (/** @type {string} */ time) => lastFinishedDay(new Date(`${time}+05:30`));
  assert.equal(at("2026-12-22T01:59:59.999"), "2026-12-20");
  assert.equal(at("2026-12-22T02:00:00"), "2026-12-21");
  assert.equal(at("2026-12-22T23:59:59"), "2026-12-21");
  assert.equal(at("2027-01-01T01:30:00"), "2026-12-30");
  assert.equal(at("2027-01-01T02:00:00"), "2026-12-31");
  assert.equal(at("2028-03-01T09:00:00"), "2028-02-29");
});

test("a channel without a drama has four zeros, and nobody asks for the followers of somebody else's channel", async () => {
  const { account, channel } = await creator(s, call);
  assert.deepEqual(await card(account), {
    day: DAY,
    views: 0,
    watch_ms: 0,
    followers: 0,
    unanswered: 0,
  });
  const other = await s.account();
  await s.seed(FOLLOW, [[other.id], channel.id, DAY, "12 hours"]);
  const asked = "select app.new_followers($1, $2) as n";
  assert.equal(only(await s.as(account, asked, [channel.id, DAY])).n, 1);
  assert.equal(only(await s.as(other, asked, [channel.id, DAY])).n, 0);
  assert.equal(only(await s.as(null, asked, [channel.id, DAY])).n, 0);
});
