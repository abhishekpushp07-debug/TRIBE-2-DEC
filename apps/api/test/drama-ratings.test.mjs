// VD-110.03, VD-110.04, VD-110.12 (plan 07): what a drama is rated, whoever changes what, over the API and by SQL as its login.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { LANGUAGES } from "@tribe/validators";
import { startApi } from "../dist/test/harness.js";
import { creator, draft, key, mover, openApi, slots } from "../../../db/test/drama-api.ts";
import { only, outcome } from "../../../db/test/drama.ts";

const { s, call, close } = await openApi("ratings", startApi);
after(close);
const { account: as, channel } = await creator(s, call);

/** @typedef {{ rating: string | null, descriptors: string[] }} Rated */
/** @typedef {Rated & { number: number, state: string, gone: boolean }} Episode */
/** @typedef {{ own: Rated, now: Rated, episodes: Episode[], out: boolean }} Drama */
const LEVELS = ["U", "UA7", "UA13", "UA16"];
const REASONS = ["violence", "nudity", "sex", "language", "horror", "substance", "themes"];
const rank = (/** @type {string | null} */ rating) => LEVELS.indexOf(rating ?? "");
/** The highest rating of these with the reasons of all. @param {readonly Rated[]} all */
const whole = (all) => ({
  rating: all.map((one) => one.rating).toSorted((a, b) => rank(b) - rank(a))[0] ?? null,
  descriptors: [...new Set(all.flatMap((one) => one.descriptors))].toSorted(),
});

/** What the creator does, over the API. A slot that never went out can only be hidden after it was out. */
const byApi = {
  /** @param {string} id @param {number} number @param {Rated} rated */
  async rate(id, number, rated) {
    const list = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes;
    const slot = list.find((e) => e.number === number);
    const route = `PATCH /api/v1/dramas/${id}/episodes/${String(slot?.id)}`;
    const { status } = await call(route, { as, match: Number(slot?.revision), body: rated });
    return status === 200;
  },
  /** @param {string} id @param {number} number */
  async add(id, number) {
    await slots(call, as, [id, 1]);
    await s.ready(id);
    assert.ok(number > 0);
  },
  /** @param {string} id @param {Rated} rated */
  async say(id, rated) {
    const { revision } = (await call(`GET /api/v1/dramas/${id}`, { as })).body;
    const sent = await call(`PATCH /api/v1/dramas/${id}`, { as, match: revision, body: rated });
    assert.ok(sent.status === 200 || sent.body.code === "DECLARATION_FINAL", sent.text);
    return sent.status === 200;
  },
  /** @param {string} id @param {number} number @param {string} move */
  async move(id, number, move) {
    await mover(call, as, id)(`episodes/${move}`, { from: number });
  },
  /** @param {string} id @param {Episode} episode */
  async remove(id, { number, state }) {
    if (state === "draft") await this.move(id, number, "release");
    await this.move(id, number, "hide");
  },
};
/** The same by SQL as the API's login; here a slot that never went out can be deleted. @type {typeof byApi} */
const bySql = {
  async rate(id, number, { rating, descriptors }) {
    const edit = `update app.episodes set rating = $3, descriptors = $4 where drama_id = $1 and number = $2 returning id`;
    return (await outcome(s.as(as, edit, [id, number, rating, descriptors]))) === 1;
  },
  async add(id, number) {
    const add = "insert into app.episodes (drama_id, owner_id, number) values ($1, $2, $3)";
    await s.as(as, add, [id, as.id, number]);
    await s.ready(id);
  },
  async say(id, { rating, descriptors }) {
    const edit = "update app.dramas set rating = $2, descriptors = $3 where id = $1 returning id";
    const done = await outcome(s.as(as, edit, [id, rating, descriptors]));
    assert.ok(done === 1 || done === "TR006", String(done));
    return done === 1;
  },
  async move(id, number, move) {
    const edit = "update app.episodes set state = $3 where drama_id = $1 and number = $2";
    await s.as(as, edit, [id, number, move === "hide" ? "hidden" : "published"]);
  },
  async remove(id, { number, state }) {
    if (state !== "draft") return this.move(id, number, "hide");
    const slot = "drama_id = $1 and number = $2";
    // The planted video goes first, for a slot with a file of its own stays.
    await s.seed(`update app.episodes set media_id = null where ${slot}`, [id, number]);
    const files = `episode_id = (select id from app.episodes where ${slot})`;
    await s.seed(`delete from app.media_assets where ${files}`, [id, number]);
    await s.as(as, `delete from app.episodes where ${slot}`, [id, number]);
  },
};

/** A repeatable stream of whole numbers below `n`. @param {number} seed */
function dice(seed) {
  let state = seed + 1;
  return (/** @type {number} */ n) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % n;
  };
}
/** @param {(n: number) => number} roll @returns {Rated} */
function anyRating(roll) {
  const rating = LEVELS[roll(4)] ?? null;
  if (rating === "U") return { rating, descriptors: [] };
  const from = roll(7);
  return { rating, descriptors: REASONS.slice(from, from + 1 + roll(2)).toSorted() };
}
const isOut = (/** @type {Episode} */ { state }) => state === "published";

/** One step of a creator: an episode more, another rating, one less, one that goes out or comes back, or a word on the drama. */
const STEPS = {
  /** @param {{ hand: typeof byApi, id: string, drama: Drama, roll: (n: number) => number }} walk */
  async add({ hand, id, drama, roll }) {
    // Five at most, so that the rule of the first five never stands in the way.
    if (drama.episodes.length >= 5) return;
    const [number, rated] = [drama.episodes.length + 1, anyRating(roll)];
    await hand.add(id, number);
    assert.equal(await hand.rate(id, number, rated), true);
    drama.episodes.push({ ...rated, number, state: "draft", gone: false });
  },
  /** @param {{ hand: typeof byApi, id: string, drama: Drama, roll: (n: number) => number }} walk */
  async replace({ hand, id, drama, roll }) {
    const here = drama.episodes.filter((e) => !e.gone);
    const episode = here[roll(Math.max(1, here.length))];
    if (!episode) return;
    const rated = anyRating(roll);
    // What went out once is never rated lower again.
    const lower = episode.state !== "draft" && rank(rated.rating) < rank(episode.rating);
    assert.equal(await hand.rate(id, episode.number, rated), !lower);
    if (!lower) Object.assign(episode, rated);
  },
  /** @param {{ hand: typeof byApi, id: string, drama: Drama, roll: (n: number) => number }} walk */
  async remove({ hand, id, drama, roll }) {
    const here = drama.episodes.filter((e) => !e.gone && e.state !== "hidden");
    const episode = here[roll(Math.max(1, here.length))];
    if (!episode) return;
    await hand.remove(id, episode);
    if (episode.state === "draft" && hand === bySql) episode.gone = true;
    // Over the API a draft goes out for a moment before it is hidden.
    const seen = episode.state === "draft" && hand === byApi ? [episode] : [];
    episode.state = "hidden";
    if (drama.out) drama.now = whole([drama.now, ...seen]);
  },
  /** @param {{ hand: typeof byApi, id: string, drama: Drama, roll: (n: number) => number }} walk */
  async show({ hand, id, drama, roll }) {
    const here = drama.episodes.filter((e) => !e.gone && !isOut(e));
    const episode = here[roll(Math.max(1, here.length))];
    if (!episode) return;
    await hand.move(id, episode.number, episode.state === "hidden" ? "show" : "release");
    episode.state = "published";
  },
  /** @param {{ hand: typeof byApi, id: string, drama: Drama, roll: (n: number) => number }} walk */
  async say({ hand, id, drama, roll }) {
    const own = anyRating(roll);
    const least = whole([...drama.episodes.filter(isOut), ...(drama.out ? [drama.now] : [])]);
    const fine = own.rating === drama.now.rating || rank(own.rating) >= rank(least.rating);
    assert.equal(await hand.say(id, own), fine);
    if (!fine) return;
    drama.own = own;
    if (drama.out) drama.now = own;
  },
};
/** What the drama is rated after a step: before its release by everything in it, then never less than before. @param {Drama} drama */
const expected = ({ own, now, episodes, out }) =>
  out
    ? whole([now, ...episodes.filter(isOut)])
    : whole([own, ...episodes.filter((e) => !e.gone && e.state !== "hidden")]);

/** @param {string} id @returns {Promise<Rated>} */
async function rated(id) {
  const read = "select rating, descriptors from app.dramas where id = $1";
  const { rating, descriptors } = only(await s.seed(read, [id]));
  return { rating, descriptors: descriptors.toSorted() };
}
/** @param {typeof byApi} hand @param {number} seed */
async function walk(hand, seed) {
  const roll = dice(seed);
  const { id } = await draft(call, as);
  /** @type {Drama} */
  const drama = {
    own: { rating: "U", descriptors: [] },
    now: { rating: "U", descriptors: [] },
    episodes: [],
    out: false,
  };
  const names = /** @type {const} */ (["add", "replace", "remove", "show", "say"]);
  let steps = 0;
  for (let i = 0; i < 20; i += 1) {
    const name = i < 3 ? "add" : (names[roll(names.length)] ?? "add");
    if (i === 12) {
      await mover(call, as, id)("release");
      drama.out = true;
    }
    const before = drama.now;
    await STEPS[name]({ hand, id, drama, roll });
    drama.now = expected(drama);
    assert.deepEqual(await rated(id), drama.now, `order ${seed}, step ${i}: ${name}`);
    if (drama.out) assert.ok(rank(drama.now.rating) >= rank(before.rating), "it never falls");
    steps += 1;
  }
  return steps;
}

test("VD-110.04 20 random orders over the API: as high as the highest before the release, never lower after it", async () => {
  let steps = 0;
  for (let seed = 1; seed <= 20; seed += 1) steps += await walk(byApi, seed * 7919);
  assert.equal(steps, 400);
});

test("VD-110.04 20 random orders by SQL: as high as the highest before the release, never lower after it", async () => {
  let steps = 0;
  for (let seed = 1; seed <= 20; seed += 1) steps += await walk(bySql, seed * 104_729);
  assert.equal(steps, 400);
});

/** What a creator is told who makes a drama with this mix and releases it. @param {string | null} rating @param {number} count */
async function told(rating, count) {
  const details = { genres: ["family"], ai_made: false, descriptors: REASONS.slice(0, count) };
  const body = { title: "Mix", language: "hi", ...details, ...(rating !== null && { rating }) };
  const made = await call("POST /api/v1/dramas", { as, key: key(), body });
  const route = `POST /api/v1/dramas/${made.body.id}/release`;
  const { status, body: answer } =
    made.status === 201 ? await call(route, { as, key: key() }) : made;
  const wrong = status === 200 ? [] : answer.issues.map(({ path }) => path);
  return [status, ...wrong].join(" ");
}
/** @param {string | null} rating @param {number} count */
function wanted(rating, count) {
  if (rating === null) return "409 rating";
  if (rating === "A") return "400 rating";
  return rating !== "U" && count === 0 ? "409 descriptors" : "200";
}

test("VD-110.03 every mix of rating and reasons over the API: what is unrated, A or without a reason never goes out", async () => {
  let out = 0;
  for (const rating of [null, "A", "U", "UA7", "UA13", "UA16"])
    for (const count of [0, 1, 2, 3]) {
      const word = await told(rating, count);
      assert.equal(word, wanted(rating, count), `${String(rating)} with ${count}`);
      if (word === "200") out += 1;
    }
  assert.equal(out, 13);
  const [bad] = await s.seed(
    `select count(*)::int as n from app.dramas where state = 'published'
     and (rating is null or rating not in ('U', 'UA7', 'UA13', 'UA16') or rating <> 'U' and descriptors = '{}')`,
  );
  assert.equal(bad?.n, 0);
});

test("VD-110.12 a drama goes out in each of the 14 languages, and in none or another it does not exist", async () => {
  // By itself a drama goes out only in a language whose word list is signed; in another a person reads it first (VD-223.15).
  await s.asWorker(
    "insert into app.open_languages select l, 'a reader', '2026-12-22' from unnest($1::text[]) l on conflict do nothing",
    [LANGUAGES],
  );
  /** @param {string} [language] */
  const make = (language) => {
    const details = { genres: ["family"], rating: "U", ai_made: false };
    const body = { title: "Word", ...details, ...(language !== undefined && { language }) };
    return call("POST /api/v1/dramas", { as, key: key(), body });
  };
  for (const language of [undefined, "xx"]) {
    const refused = await make(language);
    assert.deepEqual([refused.status, refused.body.code], [400, "VALIDATION_FAILED"]);
    assert.equal(refused.body.issues[0]?.path, "language");
  }
  assert.equal(LANGUAGES.length, 14);
  for (const language of LANGUAGES) {
    const { body } = await make(language);
    const out = await call(`POST /api/v1/dramas/${body.id}/release`, { as, key: key() });
    assert.deepEqual([out.status, out.body.state], [200, "published"], language);
    const page = await call(`GET /api/v1/public/dramas/${body.id}`);
    assert.equal(page.status, 200, language);
    assert.match(page.text, new RegExp(`"language":"${language}"`, "u"));
  }
  const add = `insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'T', $3) returning id`;
  const by = [channel.id, as.id];
  assert.equal(await outcome(s.as(as, add, [...by, null])), "23502");
  assert.equal(await outcome(s.as(as, add, [...by, "xx"])), "23514");
  assert.equal(await outcome(s.as(as, add, [...by, "hi"])), 1);
});
