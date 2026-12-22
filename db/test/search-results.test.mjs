// VD-413 and VD-417 (plan 07): what the phone's page of results needs of a search: channels by their name and with their dramas,
// none that is away, whom a viewer blocked, and offers that play.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { creator } from "./drama-api.ts";
import { channels, times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { inRoman, titleOf, word } from "./search-titles.ts";
import { release } from "./search-world.ts";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

// The cards play only when the API can sign: a zone key of its own, made up.
Object.assign(process.env, {
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "https://edge.example",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
});
const app = await openSearch("search_results");
after(() => app.close());
before(async () => {
  assert.equal((await app.ask("kuch bhi")).status, 200, "the search answers");
});

/** Channels with these names, how much each is watched, and their handles. @param {readonly { name: string, watched: number, handle: string }[]} wanted */
async function open(wanted) {
  const ids = await channels(app.s, wanted.length);
  await app.s.seed(
    `with x as (select * from unnest($1::uuid[], $2::text[], $3::text[]) as x (id, name, handle)),
       h as (update app.handles h set handle = x.handle from x where h.channel_id = x.id)
     update app.channels c set name = x.name from x where c.id = x.id`,
    [ids, wanted.map((one) => one.name), wanted.map((one) => one.handle)],
  );
  await app.s.seed("select app.search_write_channels($1)", [ids]);
  await app.s.seed(
    `update app.search_channels c set watched = x.watched from unnest($1::uuid[], $2::bigint[]) as x (id, watched)
     where c.channel_id = x.id`,
    [ids, wanted.map((one) => one.watched)],
  );
  return ids;
}
/** A number in letters: handles that differ only in digits look alike and are refused. @param {number} n */
const letters = (n) =>
  Array.from(String(n), (digit) => "bdfghjkmnp"[Number(digit)] ?? "").join("a");

test("VD-413.11 of 200 names, 50 shared by two or three channels, every channel of the name stands in the top 3, the most watched first", async () => {
  const names = times(200, (n) => `${word(90_000 + n).roman} ${word(95_000 + n).roman}`);
  const wanted = names.flatMap((name, n) =>
    times(n < 50 ? 2 + (n % 2) : 1, (i) => ({ name, watched: (i * 7 + n) % 11 })),
  );
  const louder = names.slice(0, 50).map((name) => ({ name: `${name} Shorts`, watched: 5000 }));
  const all = [...wanted, ...louder].map((one, n) => ({
    ...one,
    handle: `kala_ghar_${letters(n + 1000)}`,
  }));
  const ids = await open(all);
  for (const name of names) {
    const right = all
      .map((one, n) => ({ ...one, id: ids[n] ?? "" }))
      .filter((one) => one.name === name)
      .toSorted((a, b) => b.watched - a.watched);
    const { channels: found } = (await app.ask(name)).body;
    assert.deepEqual(
      found.filter((one) => one.whole).map((one) => one.id),
      right.map((one) => one.id),
      name,
    );
    assert.ok(found.slice(right.length).every((one) => !one.whole));
  }
  const follower = await app.s.account();
  const followed = (await app.ask(names[1] ?? "")).body.channels.at(-1)?.id ?? "";
  await app.call(`PUT /api/v1/me/channels/${followed}/follow`, { as: follower });
  const [guest, him] = [
    await app.ask(names[1] ?? ""),
    await app.ask(names[1] ?? "", { as: follower }),
  ];
  assert.equal(him.text, guest.text, "the shared answer knows nobody");
});

test("VD-413.14 under 30 channels stand the first dramas of their pages, and the channels tab lists only channels", async () => {
  const ids = await open(
    times(30, (n) => ({
      name: `Ghar Manch ${n}`,
      watched: 0,
      handle: `manch_${letters(n + 100)}`,
    })),
  );
  const dramas = ids.flatMap((channel, n) =>
    times(n % 9, (i) => ({ channel, title: `Manch ${n} ${i}`, minutes: 100 - i })),
  );
  await release(app.s, dramas);
  for (const [n, id] of ids.entries()) {
    const handle = `manch_${letters(n + 100)}`;
    const page = (await app.call(`GET /api/v1/public/channels/${handle}`)).body;
    const [card] = (await app.ask(`@${handle}`)).body.channels;
    assert.ok(card);
    assert.deepEqual([card.id, card.drama_count, card.whole], [id, n % 9, true]);
    assert.deepEqual(
      card.dramas.map((drama) => drama.id),
      page.dramas.slice(0, 5).map((drama) => drama.id),
    );
    const tab = (await app.ask({ q: handle, kind: "channels" })).body;
    assert.deepEqual([tab.dramas, tab.channels[0]?.id], [[], id]);
  }
});

test("VD-413.15 active, suspended, closed and stopped channels: guest, member and a viewer who blocked it get the same answer, and only he is told which one he blocked", async () => {
  const { account, handle, channel } = await creator(app.s, app.call);
  await app.s.seed("update app.channels set name = 'Lohe Ka Phatak' where id = $1", [channel.id]);
  await release(app.s, [{ channel: channel.id, title: "Jungle Ki Raat" }]);
  const [member, blocker] = [await app.s.account(), await app.s.account()];
  await app.s.seed("insert into app.blocks (owner_id, account_id) values ($1, $2)", [
    blocker.id,
    account.id,
  ]);
  /** What the three find by name, by handle and by a title. */
  const seen = async () => {
    const asked = ["lohe ka phatak", `@${handle}`, "jungle ki raat"].flatMap((q) =>
      [undefined, member, blocker].map(async (as) => {
        const { channels: found, dramas } = (await app.ask(q, { as })).body;
        return found.length + dramas.length;
      }),
    );
    return (await Promise.all(asked)).join("");
  };
  const STATES = {
    "state = 'active'": "222111111",
    "state = 'suspended'": "000000000",
    "state = 'closed'": "000000000",
    "state = 'active', held = true": "000000000",
    "state = 'active', held = false": "222111111",
  };
  for (const [change, wanted] of Object.entries(STATES)) {
    await app.s.seed(`update app.channels set ${change} where id = $1`, [channel.id]);
    const start = performance.now();
    while ((await seen()) !== wanted) {
      assert.ok(performance.now() - start < 10_000, `${change}: ${await seen()}`);
      await new Promise((done) => setTimeout(done, 200));
    }
  }
  const blocks = await app.call("GET /api/v1/me/blocks", { as: blocker });
  assert.equal(blocks.text.includes(account.id), false, "no account id leaves the server");
  assert.match(blocks.text, new RegExp(`"channel":"${channel.id}"`, "u"));
});

test("VD-417.09 a hundred searches whose filters are too tight say which one to take off and offer three dramas that play", async () => {
  const titles = times(100, (n) => inRoman(titleOf(700_000 + n, 60_000)));
  await release(
    app.s,
    titles.map((title, n) => ({ title, genres: [n % 2 === 0 ? "horror" : "comedy"] })),
  );
  await buildFeed({ pool: app.s.worker, worker: "test-worker" }, new Date());
  const offered = new Set();
  for (const [n, q] of titles.entries()) {
    const filter = n % 3 === 0 ? { language: "ta" } : { length: "long" };
    const { dramas, empty } = (await app.ask({ q, ...filter })).body;
    assert.ok(empty);
    assert.deepEqual([dramas, empty.without?.filter], [[], Object.keys(filter)[0]], q);
    assert.ok(empty.instead.dramas.length >= 3, q);
    for (const card of empty.instead.dramas.slice(0, 3)) offered.add(card.id);
  }
  for (const id of offered) {
    const { episodes } = (await app.call(`GET /api/v1/public/dramas/${String(id)}`)).body;
    const [first] = episodes;
    assert.equal(first?.number, 1);
    assert.match(
      JSON.stringify(first.play),
      /"base":"https:\/\/edge\.example\/[^"]+".*"master\.m3u8"/u,
    );
  }
});
