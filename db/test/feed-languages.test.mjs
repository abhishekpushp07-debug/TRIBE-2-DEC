// VD-110.14, VD-110.15 (plan 07): the first screen holds the chosen languages alone, and one with few dramas gives all of them
// first and then fills up from the next, marked.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { Member, standInTaste } from "./feed-member.ts";
import { fillCatalogue } from "./feed-scale.ts";
import { force, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_languages", startApi, buildFeed);
after(() => app.close());
await standInTaste(app.s);
await fillCatalogue(app.s, 5000);
await app.build(0);
const dramas = await app.s.seed("select id, language as word from app.dramas order by title");
const spoken = new Map(dramas.map(({ id, word }) => [id, String(word)]));
const LANGUAGES = [...new Set(spoken.values())];
const GENRES = ["romance", "family", "revenge", "thriller", "crime", "comedy", "history"];
const FIRST = 20;

/** @param {Member} who @param {readonly string[]} languages @param {readonly string[]} [genres] */
async function choose(who, languages, genres = []) {
  const chosen_at = new Date().toISOString();
  const said = await who.ask("PUT /api/v1/me/choices", { languages, genres, chosen_at });
  assert.deepEqual([said.status, said.body.languages], [200, languages], said.text);
}
/** What stands outside of a choice. @param {readonly string[]} ids @param {readonly string[]} languages */
const outside = (ids, languages) => ids.filter((id) => !languages.includes(spoken.get(id) ?? ""));
/** One to five languages each, and every language in five of them. */
const CHOICES = times(14, (i) =>
  times(1 + (i % 5), (k) => LANGUAGES[(i + 3 * k) % LANGUAGES.length] ?? ""),
);

/** The genres of a viewer: a third of them chose none. @param {number} i */
const genresOf = (i) => (i % 3 === 0 ? [] : GENRES.slice(i % 6, (i % 6) + 2));
/** Each has a life of his own: what he saw, in any language, and a drama he liked. @param {Member} who @param {number} i */
async function live(who, i) {
  const ids = [...spoken.keys()];
  const seen = times(12, (k) => ids[(i * 97 + k * 31) % ids.length] ?? "");
  await who.watch(seen, { seconds: "all" });
  await who.signal("like", { drama: ids[(i * 131) % ids.length] ?? "" });
}

test("VD-110.14 14 choices of 50 viewers over 5,000 dramas: 0 of the first 20 outside the choice", async (t) => {
  assert.deepEqual([spoken.size, LANGUAGES.length], [5000, 14]);
  let [read, wrong] = [0, 0];
  /** @param {number} i */
  const look = async (i) => {
    const who = await Member.join(app, i % 2 === 0);
    await live(who, i);
    for (const languages of CHOICES) {
      await choose(who, languages, genresOf(i));
      const { ids } = await who.mine(i % 4 === 0 ? "en" : "hi");
      assert.equal(ids.slice(0, FIRST).length, FIRST, languages.join());
      wrong += outside(ids.slice(0, FIRST), languages).length;
      read += 1;
    }
  };
  for (let done = 0; done < 50; done += 10) await Promise.all(times(10, (i) => look(done + i)));
  assert.deepEqual({ read, wrong }, { read: 700, wrong: 0 });
  t.diagnostic(`${read} first screens of members, ${wrong} cards outside`);
});

test("VD-110.14 a guest has the same rule: his phone mixes the shared pages of the languages he chose, and none holds another", async () => {
  for (const languages of CHOICES) {
    const pages = await Promise.all(languages.map((language) => app.ids(`language=${language}`)));
    for (const page of pages) assert.equal(page.length, FIRST);
    assert.deepEqual(outside(pages.flat(), languages), []);
  }
});

/** Reads again until the lists of now are in the process, which keeps old ones for ten seconds. @template T @param {() => Promise<T>} read @param {(got: T) => boolean} good */
async function until(read, good) {
  let got = await read();
  for (let turn = 0; !good(got) && turn < 150; turn += 1) {
    await new Promise((done) => setTimeout(done, 100));
    got = await read();
  }
  return got;
}
/** Only so many dramas in Odia stay, and the lists are built again. @param {number} count @param {number} minute */
async function odia(count, minute) {
  const kept = `select id from app.dramas where language = 'or' and rating <> 'UA16' order by id limit $1`;
  const hold = `update app.dramas set held = id not in (${kept}) where language = 'or'`;
  await force(app.s, hold, [count]);
  await app.build(minute);
  const left = "select id from app.dramas where language = 'or' and not held order by id";
  const own = (await app.s.seed(left)).map(({ id }) => id);
  assert.equal(own.length, count);
  return own;
}
/** His order from the lists of now. @param {Member} who @param {readonly string[]} own */
const fresh = (who, own) =>
  until(
    () => who.mine(),
    ({ ids }) => {
      const now = ids.filter((id) => spoken.get(id) === "or");
      return now.length === own.length && now.every((id) => own.includes(id));
    },
  );
/** A guest's phone reads from the shared page how many there are and where they end. @param {number} count */
async function guest(count) {
  const page = () => app.page("language=or");
  const { status, body } = await until(page, ({ body: { total } }) => total === count);
  const seen = [status, body.total, body.dramas.length, body.next];
  assert.deepEqual(seen, [200, count, count, null]);
}

test("VD-110.15 0, 3 and 19 dramas in Odia, Hindi chosen second: 20 cards, the own ones first, the others marked", async () => {
  const [who, three] = [await Member.join(app), await Member.join(app)];
  await choose(who, ["or", "hi"]);
  await choose(three, ["or", "bn", "hi"], ["romance"]);
  for (const [turn, count] of [0, 3, 19].entries()) {
    const own = await odia(count, 11 * (turn + 1));
    const { body, ids } = await fresh(who, own);
    const first = ids.slice(0, FIRST);
    assert.equal(new Set(first).size, FIRST, `${count} in Odia`);
    assert.deepEqual(first.slice(0, count).toSorted(), own, "the own ones first");
    assert.deepEqual(outside(first.slice(count), ["hi"]), [], "then the next chosen language");
    const marks = body.places.map((place) => body.lists[Math.floor(place / 1000)]?.filled);
    const wanted = times(marks.length, (i) => i >= count);
    assert.deepEqual(marks, wanted, "every card of another language is marked");
    await guest(count);

    const more = (await three.mine()).ids;
    assert.deepEqual(outside(more.slice(0, count), ["or"]), []);
    assert.deepEqual(outside(more.slice(count, FIRST), ["bn"]), [], "the next one, not the third");
    assert.ok(more.slice(FIRST, 2 * FIRST).some((id) => spoken.get(id) === "hi"));
  }
});

test("VD-110.15 a language with twenty dramas is full: it shares its places with the next, and nothing is marked", async () => {
  const own = await odia(20, 44);
  const who = await Member.join(app);
  await choose(who, ["or", "hi"]);
  const { body, ids } = await fresh(who, own);
  assert.deepEqual(
    body.lists.map(({ language, filled }) => [language, filled]),
    [
      ["or", false],
      ["hi", false],
    ],
    "in the order in which he chose them",
  );
  const languages = new Set(ids.slice(0, FIRST).map((id) => spoken.get(id)));
  assert.deepEqual(languages, new Set(["or", "hi"]));
});

test("VD-110.15 who chose one language without a drama gets trending of his screen's language, marked, and no empty page", async () => {
  await force(app.s, "update app.dramas set held = true where language = 'as'");
  await app.build(55);
  const alone = await Member.join(app);
  await choose(alone, ["as"]);
  const feed = () => alone.ask("GET /api/v1/me/feed?language=hi");
  const { body } = await until(feed, ({ body: { lists } }) => lists[0]?.filled === true);
  const [{ list, language, filled } = {}, ...more] = body.lists;
  assert.deepEqual([body.fallback, body.places.length, more], [true, 100, []]);
  assert.deepEqual([list, language, filled], ["trending", "hi", true]);
  assert.equal((await app.ids("language=hi&list=trending")).length, FIRST);
});
