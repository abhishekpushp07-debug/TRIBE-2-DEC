// VD-312.02 and VD-312.04: the next card after every kind of move, each made by the route or the function that makes it for real.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { nextEpisode } from "../../../packages/policy/dist/next.js";
import { creator, key, mover, openApi, prepared } from "../../../db/test/drama-api.ts";
import { wait } from "../../../db/test/drama-lab.ts";
import { only } from "../../../db/test/drama.ts";
import { startApi } from "../dist/test/harness.js";

const EDGE = {
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "https://edge.example",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};
const { s, call, close } = await openApi("next", (env) => startApi({ ...env, ...EDGE }));
after(close);
const { account: as } = await creator(s, call);

/** What a phone reads after an episode. @param {string} id @param {number} number */
async function read(id, number) {
  const { status, text, headers } = await call(
    `GET /api/v1/public/dramas/${id}/next?after=${number}`,
  );
  assert.equal(status, 200, text);
  return { ...JSON.parse(text), lives: String(headers.get("cache-control")) };
}
/** The first card, as its number, its season, whether it is free and whether it has an address. @param {string} id @param {number} number */
async function first(id, number) {
  const cards = (await read(id, number)).episodes.map((/** @type {any} */ card) => [
    card.number,
    card.season,
    card.free,
    "play" in card,
  ]);
  return cards[0];
}
/** @param {string} id @param {number} number */
const episode = async (id, number) =>
  only(
    await s.seed("select id from app.episodes where drama_id = $1 and number = $2", [id, number]),
  ).id;

test("VD-312.02 the next card at nine edges of a drama is the written one", async () => {
  const id = await prepared(s, call, [as, 17]);
  const move = mover(call, as, id);
  for (const number of [5, 6, 7, 8]) {
    const slot = `PATCH /api/v1/dramas/${id}/episodes/${await episode(id, number)}`;
    const edited = await call(slot, { as, match: 1, body: { season: 2 } });
    assert.equal(edited.status, 200, edited.text);
  }
  await move("episodes/release", { from: 1, to: 13 });
  await move("episodes/release", { from: 15, to: 16 });
  const release_at = new Date(Date.now() + 3_600_000).toISOString();
  await move("episodes/schedule", { from: 14, release_at });
  await move("release");
  const hold = "select app.restrict('episode', $1, 'hold', 'match', 'copyright', null)";
  await s.asWorker(hold, [await episode(id, 7)]);
  const remove = "update app.episodes set state = 'removed', by_law = true where id = $1";
  await s.asWorker(remove, [await episode(id, 9)]);
  await move("episodes/hide", { from: 11 });

  /** @type {[edge: string, after: number, card: [number: number, season: number, free: boolean, address: boolean] | undefined][]} */
  const table = [
    ["the middle", 2, [3, 1, true, true]],
    ["the last of a season", 4, [5, 2, true, true]],
    ["a held one", 6, [8, 2, false, false]],
    ["a removed one", 8, [10, 1, false, false]],
    ["a hidden one", 10, [12, 1, false, false]],
    ["a locked one", 12, [13, 1, false, false]],
    ["a scheduled one", 13, [15, 1, false, false]],
    ["the last of the drama", 16, undefined],
  ];
  for (const [edge, number, card] of table)
    assert.deepEqual(await first(id, number), card, `after ${number}: ${edge}`);
  await move("episodes/release", { from: 17 });
  const released = Date.now();
  while ((await first(id, 16)) === undefined) {
    assert.ok(Date.now() - released < 5_000, "one that was added while 16 played");
    await wait(50);
  }
  assert.deepEqual(await first(id, 16), [17, 1, false, false]);
});

/** The most seconds between a change and its sight on a phone, beside those in this process: the phone keeps an answer, the edge keeps it and serves it while it asks again. @param {string} rule */
function livesOf(rule) {
  const [phone = 0, edge = 0, refill = 0] = [
    ...rule.matchAll(/(?:max-age|s-maxage|stale-while-revalidate)=(\d+)/gu),
  ].map(([, seconds]) => Number(seconds));
  assert.ok(phone > 0 && edge > 0 && refill > 0, rule);
  return phone + edge + refill;
}
/** Somebody who may see the whole drama, and the episodes that the pass opens. @param {string} id */
async function holder(id) {
  const viewer = await s.account();
  await s.seed(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', $3)",
    [viewer.id, id, key()],
  );
  return async () => {
    const { status, text } = await call(`POST /api/v1/dramas/${id}/pass`, { as: viewer });
    assert.equal(status, 200, text);
    return JSON.parse(text).episodes.map((/** @type {any} */ one) => one.number);
  };
}

test("VD-312.04 7 is hidden and 9 released while phones play 5: the next read within 60 s shows 6, 8 and 9, and who taps the old card of 7 goes on to 8", async () => {
  const id = await prepared(s, call, [as, 9]);
  const move = mover(call, as, id);
  await move("episodes/release", { from: 1, to: 8 });
  await move("release");
  const opened = await holder(id);
  const cards = async (/** @type {number} */ number) =>
    (await read(id, number)).episodes.map((/** @type {any} */ card) => card.number);
  assert.deepEqual(await cards(5), [6, 7, 8]);
  assert.deepEqual(await opened(), [1, 2, 3, 4, 5, 6, 7, 8]);

  await move("episodes/hide", { from: 7 });
  await move("episodes/release", { from: 9 });
  const moved = Date.now();
  while (String(await cards(5)) !== "6,8,9") {
    assert.ok(Date.now() - moved < 15_000);
    await wait(50);
  }
  const here = (Date.now() - moved) / 1_000;
  assert.ok(livesOf((await read(id, 5)).lives) + here < 60);

  // The old card: its pass does not open 7, the page names it as away, and what follows it is 8.
  assert.deepEqual(await opened(), [1, 2, 3, 4, 5, 6, 8, 9]);
  const page = await call(`GET /api/v1/public/dramas/${id}`);
  const { order } = JSON.parse(page.text);
  assert.deepEqual(nextEpisode(order, 6, "all"), { kind: "play", number: 8, away: [7] });
  assert.deepEqual(await cards(7), [8, 9]);
});
