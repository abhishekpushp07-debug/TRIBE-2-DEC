// VD-402 (plan 07): one card of a drama for the feed, the search, a shelf, the dramas beside one, its channel and "continue
// watching": the same facts in all of them, only what may be shown, and a change in all of them within a minute.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { MEMBERS, cardsIn, cover, openCards, reviewer, shared, sixCards } from "./card-lab.ts";
import { creator, key, mover, prepared } from "./drama-api.ts";
import { edgeEnv } from "./edge-lab.ts";
import { EdgeMinute } from "./edge-minute.ts";
import { Member } from "./feed-member.ts";
import { force, plant, times } from "./feed-world.ts";

const { app, apis } = await openCards("card", await edgeEnv("cloudfront"));
after(() => app.close());
const edge = () => new EdgeMinute(apis[0]?.url ?? "");

/** 30 dramas of others, and one made by its creator: 40 episodes planned and there, 24 of them out. */
/** @type {string[]} */
let others;
/** @type {import("./card-lab.ts").Known} */
let known;
/** @type {import("./drama-api.ts").Move} */
let move;
/** @type {Member} */
let viewer;
before(async () => {
  others = await plant(
    app.s,
    times(30, (i) => ({ channel: app.channel(i), minutes: 60 + i })),
  );
  const { account, handle } = await creator(app.s, app.call);
  const id = await prepared(app.s, app.call, [account, 40]);
  await cover(app.s, id);
  const title = "Neel Mahal";
  const edited = await app.call(`PATCH /api/v1/dramas/${id}`, {
    as: account,
    match: 1,
    body: { title, planned_episodes: 40, rating: "UA7", descriptors: ["themes"] },
  });
  assert.equal(edited.status, 200, edited.text);
  move = mover(app.call, account, id);
  await move("episodes/release", { from: 1, to: 24 });
  await move("release");
  known = { id, title, handle, beside: others[0] ?? "" };
  viewer = await Member.join(app);
  await viewer.watch([id]);
  await app.build(0);
});
/** The process keeps an answer for up to 3 seconds and serves it once more while it is made again. */
const fresh = async () => {
  await sixCards(app, known, viewer.account);
  await new Promise((done) => setTimeout(done, 5200));
  return sixCards(app, known, viewer.account);
};
/** What the first card says, after a look that all six say the same. */
async function agreed() {
  const { feed, search, ...rest } = await fresh();
  assert.ok(feed && search);
  const { title_other, length_ms, ...found } = search;
  assert.deepEqual([title_other, length_ms], [null, feed.released * 90_000]);
  for (const [place, card] of Object.entries({ search: found, ...rest }))
    assert.deepEqual(card, feed, place);
  return feed;
}

test("VD-402.01 one drama has the same card, field by field, in the feed, the search, a shelf, beside another drama, on its channel and in the continue row", async () => {
  const card = await agreed();
  assert.equal(card.title, "Neel Mahal");
  assert.ok(card.cover?.play && card.episode?.play, "with both addresses");
});

test("VD-402.05 the card names the spoken language, and of captions and other sounds only what is ready", async () => {
  const silent = await agreed();
  assert.deepEqual([silent.language, silent.captions, silent.sounds], ["hi", [], []]);
  // The Tamil captions failed: the package has the English ones alone.
  await force(
    app.s,
    `update app.media_assets m set manifest = manifest || '{"captions":["en"],"sounds":["bn"]}'
     from app.episodes e where e.media_id = m.id and e.drama_id = $1 and e.number = 1`,
    [known.id],
  );
  const { language, captions, sounds } = await agreed();
  assert.deepEqual([language, captions, sounds], ["hi", ["en"], ["bn"]]);
});

const NAMES =
  `id title language captions sounds genres rating descriptors ai_made mark released planned_episodes free_episodes
  published_at views channel channel.id channel.handle channel.name cover cover.manifest cover.manifest.v cover.manifest.width
  cover.manifest.height cover.manifest.sizes cover.play cover.play.base cover.play.file cover.play.query cover.play.expires_at
  cover.play.spare episode episode.id episode.number episode.duration_ms episode.poster episode.play episode.play.base
  episode.play.file episode.play.query episode.play.expires_at episode.play.spare`.split(/\s+/u);
const allowed = new Set(NAMES);
/** Names in a card that are not on the list. @param {object} card @returns {string[]} */
const strange = (card, above = "") =>
  Object.entries(card).flatMap(([name, value]) => {
    const path = above + name;
    const below = value !== null && typeof value === "object" && !Array.isArray(value);
    return [...(allowed.has(path) ? [] : [path]), ...(below ? strange(value, `${path}.`) : [])];
  });

test("VD-402.03 1,000 cards hold no name that is not on the list, and a planted owner is found", async () => {
  await force(
    app.s,
    `update app.media_assets set manifest = '{"v":1,"width":1080,"height":1440,"sizes":[240,480,720]}' where kind = 'cover'`,
  );
  await fresh();
  const paths = [...Object.values(shared(known)), "/api/v1/me/continue"];
  const cards = [];
  while (cards.length < 1000)
    for (const path of paths) {
      const { text } = await app.call(`GET ${path}`, { as: viewer.account });
      cards.push(...cardsIn(text));
    }
  const extra = new Set(["title_other", "length_ms"]); // of a search
  const found = cards.flatMap((card) => strange(card)).filter((name) => !extra.has(name));
  assert.deepEqual(new Set(found), new Set());
  const whole = NAMES.filter((name) => !name.includes("."));
  assert.deepEqual(new Set(MEMBERS), new Set(whole), "the contract names the same");
  for (const card of cards)
    assert.deepEqual(new Set(Object.keys(card).filter((name) => !extra.has(name))), new Set(whole));
  const [card] = cards;
  assert.ok(card);
  const planted = { ...card, owner_id: known.id, episode: { ...card.episode, package: "x" } };
  assert.deepEqual(strange(planted), ["episode.package", "owner_id"]);
});

test("VD-402.06 a rating raised by staff and the AI label stand on every card within 60 seconds, and no card is without a rating", async (t) => {
  const [as, pages, paths] = [await reviewer(app.s), edge(), Object.values(shared(known))];
  await pages.warm(paths);
  const staff = `POST /api/v1/staff/dramas/${known.id}`;
  for (const [what, body] of Object.entries({
    rating: { rating: "UA13", descriptors: ["violence"] },
    label: { ai: true, reason: "own_look" },
  })) {
    const done = await app.call(`${staff}/${what}`, { as, key: key(), body });
    assert.equal(done.status, 200, done.text);
  }
  const old = (/** @type {string} */ text) =>
    cardsIn(text).some(
      (card) =>
        card.id === known.id &&
        [card.rating, card.descriptors, card.ai_made].join() !== "UA13,violence,true",
    );
  const { last, reads, texts } = await pages.minuteAfter(paths, old);
  t.diagnostic(`the old rating was last seen after ${last} s, in ${reads} reads`);
  assert.ok(reads >= 200 && last < 60, `${last} s`);
  const cards = texts.flatMap(cardsIn);
  assert.equal(cards.filter(({ rating }) => rating === null).length, 0);
  assert.equal(cards.filter(({ id }) => id === known.id).length, paths.length, "in every place");
  const { rating, descriptors, ai_made } = await agreed();
  assert.deepEqual([rating, descriptors, ai_made], ["UA13", ["violence"], true]);
});

test("VD-402.04 a card says 24 of 40 out, 5 free, running; the last release turns it to complete on every list within 60 seconds", async (t) => {
  const { released, planned_episodes, free_episodes, mark } = await agreed();
  assert.deepEqual([released, planned_episodes, free_episodes, mark], [24, 40, 5, "running"]);
  const [pages, paths] = [edge(), Object.values(shared(known))];
  await pages.warm(paths);
  await move("episodes/release", { from: 25, to: 40 });
  const old = (/** @type {string} */ text) =>
    cardsIn(text).some((card) => card.id === known.id && card.mark !== "complete");
  const { last, texts } = await pages.minuteAfter(paths, old);
  t.diagnostic(`"running" was last seen after ${last} s`);
  assert.ok(last < 60, `${last} s`);
  assert.equal(texts.flatMap(cardsIn).filter(({ id }) => id === known.id).length, paths.length);
  const now = await agreed();
  assert.deepEqual([now.released, now.planned_episodes, now.mark], [40, 40, "complete"]);
});
