// VD-405, VD-407.09, VD-422.01 (plan 07): the personal order, from shared lists and one viewer's taste. No database.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { GENRES, LANGUAGES } from "@tribe/validators";

const FILE = join(import.meta.dirname, "../dist/src/drama/feed/order.js");
/** @type {typeof import("../dist/src/drama/feed/order.js")} */
let own;
before(async () => {
  assert.equal(existsSync(FILE), true, "the personal order exists");
  own = await import("../dist/src/drama/feed/order.js");
});
const FEEDS = Number(process.env.FEEDS ?? 1000);

/** @typedef {import("../dist/src/drama/feed/order.js").Card} Card */
/** @typedef {import("../dist/src/drama/feed/order.js").Taste} Taste */
/** A repeatable stream of whole numbers below `n`. @param {number} seed */
function dice(seed) {
  let state = seed + 1;
  return (/** @type {number} */ n) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % n;
  };
}
/** The shared lists of one language: 1,500 dramas of 300 channels, every genre as often. @param {string} language */
function deck(language) {
  const roll = dice(language.charCodeAt(0) * 131 + language.charCodeAt(1));
  const cards = Array.from({ length: 1500 }, (_, i) => ({
    id: `${language}-${i}`,
    channel: `${language}-c${roll(300)}`,
    genres: [GENRES[i % 14] ?? "", ...(roll(3) === 0 ? [GENRES[roll(14)] ?? ""] : [])],
  }));
  const lists = ["", ...GENRES].map((genre) => ({
    genre,
    version: 3,
    cards: cards.filter((card) => genre === "" || card.genres.includes(genre)).slice(0, 400),
  }));
  return { language, lists };
}
const DECKS = new Map(LANGUAGES.map((language) => [language, deck(language)]));
/** @type {Taste} */
const NOTHING = {
  languages: [],
  genres: [],
  hidden: new Set(),
  lowered: new Map(),
  seen: [],
  returned: [],
  liked: new Map(),
  followed: new Set(),
};
/** What the phone sees: the cards of an answer, and the page each one is on. @param {Partial<Taste>} taste */
function feed(taste) {
  const decks = (taste.languages ?? ["hi"]).flatMap((word) => {
    const found = DECKS.get(word);
    return found ? [found] : [];
  });
  const { lists, places } = own.order(decks, { ...NOTHING, ...taste });
  const cards = places.map((place) => {
    const list = lists[Math.floor(place / 1000)];
    const of = decks.find((d) => d.language === list?.language)?.lists;
    const card = of?.find((l) => l.genre === list?.genre)?.cards[place % 1000];
    assert.ok(card);
    return { ...card, language: list?.language, page: Math.floor(place / 20) };
  });
  return { cards, bytes: JSON.stringify({ lists, places }).length };
}
/** The most cards of one channel, and the fewest genres, in any run of this many. @param {readonly Card[]} cards */
function runs(cards) {
  let [channels, genres] = [0, 99];
  for (let i = 0; i + 10 <= cards.length; i += 1) {
    const ten = cards.slice(i, i + 10).map((card) => card.channel);
    channels = Math.max(channels, ...ten.map((one) => ten.filter((c) => c === one).length));
    if (i + 20 > cards.length) continue;
    genres = Math.min(genres, new Set(cards.slice(i, i + 20).flatMap((c) => c.genres)).size);
  }
  return { channels, genres };
}
/** A viewer with some of everything. @param {number} i @returns {Taste} */
function viewer(i) {
  const roll = dice(i * 6007);
  const some = (/** @type {readonly string[]} */ from, /** @type {number} */ most) =>
    Array.from({ length: roll(most + 1) }, () => from[roll(from.length)] ?? "");
  const languages = [...new Set(["hi", ...some(LANGUAGES, 2)])];
  const ids = languages.flatMap((l) => Array.from({ length: 1500 }, (_, n) => `${l}-${n}`));
  return {
    languages,
    genres: [...new Set(some(GENRES, 3))],
    hidden: new Set([
      ...some(ids, 200),
      ...some(
        languages.map((l) => `${l}-c${roll(300)}`),
        3,
      ),
    ]),
    lowered: new Map(some(GENRES, 2).map((genre) => [`hi ${genre}`, roll(5)])),
    seen: [...new Set(some(ids, 700))],
    returned: some(ids, 2),
    liked: new Map(some(GENRES, 4).map((genre) => [genre, 1 + roll(9)])),
    followed: new Set(
      some(
        languages.map((l) => `${l}-c${roll(300)}`),
        5,
      ),
    ),
  };
}

test("VD-405.03, VD-405.04, VD-405.06 every order is short, needs few pages first, and mixes channels and genres", (t) => {
  let [pages, bytes, least] = [0, 0, 200];
  for (let i = 0; i < FEEDS; i += 1) {
    const taste = viewer(i);
    const { cards, bytes: size } = feed(taste);
    const ids = cards.map((card) => card.id);
    assert.ok(ids.length <= 200 && new Set(ids).size === ids.length, `viewer ${i}`);
    assert.ok(!cards.some((c) => taste.hidden.has(c.id) || taste.hidden.has(c.channel)));
    const { channels, genres } = runs(cards);
    assert.ok(channels <= 2, `viewer ${i}: ${channels} of 10 from one channel`);
    if (taste.genres.length === 0) assert.ok(genres >= 4, `viewer ${i}: ${genres} genres in 20`);
    pages = Math.max(pages, new Set(cards.slice(0, 20).map((c) => c.page)).size);
    bytes = Math.max(bytes, size);
    least = Math.min(least, ids.length);
  }
  assert.ok(pages <= 5, `${pages} pages for the first 20`);
  assert.ok(bytes < 4096, `${bytes} bytes`);
  t.diagnostic(
    `${FEEDS} orders: at most ${pages} pages for the first 20, ${bytes} bytes, at least ${least} places`,
  );
});

test("VD-422.01 the first 20 cards fit what was chosen: every pair of 5 languages and 10 genres", () => {
  for (const language of ["hi", "en", "bn", "te", "ta"])
    for (const [i, one] of GENRES.slice(0, 10).entries())
      for (const other of GENRES.slice(i, 10)) {
        const { cards } = feed({ languages: [language], genres: [...new Set([one, other])] });
        const first = cards.slice(0, 20);
        assert.equal(first.length, 20);
        assert.ok(first.every((card) => card.language === language));
        const fit = first.filter(({ genres }) => genres.includes(one) || genres.includes(other));
        assert.ok(fit.length >= 16, `${language} ${one} ${other}: ${fit.length} of 20`);
      }
});

test("VD-407.09 three hides of one kind lower that kind by 30% or more in the next 100 places, three seen before lower nothing", () => {
  let [before, after] = [0, 0];
  for (let i = 0; i < 200; i += 1) {
    const roll = dice(i * 31);
    const genre = GENRES[roll(14)] ?? "";
    const other = GENRES[(GENRES.indexOf(genre) + 1 + roll(13)) % 14] ?? "";
    // Some chose the kind they now hide, some watched it, some never said anything.
    const taste = [
      { genres: [genre, other] },
      {
        liked: new Map([
          [genre, 3],
          [other, 2],
        ]),
      },
      {},
    ][i % 3];
    const share = (/** @type {Partial<Taste>} */ more) =>
      feed({ ...taste, ...more })
        .cards.slice(0, 100)
        .filter((c) => c.genres.includes(genre)).length;
    const [was, now] = [share({}), share({ lowered: new Map([[`hi ${genre}`, 3]]) })];
    assert.ok(now <= was * 0.7, `viewer ${i}: ${genre} went from ${was} to ${now}`);
    const three = feed({ ...taste }).cards.filter((c) => c.genres.includes(genre));
    before += was;
    after += share({ hidden: new Set(three.slice(0, 3).map((c) => c.id)) });
  }
  assert.ok(Math.abs(after / before - 1) < 0.05, `seen before: from ${before} to ${after}`);
});

test("VD-406.03 what was seen stands behind everything unseen, the longest unseen first", () => {
  const all = (DECKS.get("hi")?.lists[0]?.cards ?? []).map((card) => card.id);
  const { cards } = feed({ seen: all.slice(0, 23).toReversed() });
  assert.equal(cards.length, 200);
  assert.ok(!cards.some((card) => all.slice(0, 23).includes(card.id)));
  const small = {
    language: "hi",
    lists: [
      { genre: "", version: 1, cards: (DECKS.get("hi")?.lists[0]?.cards ?? []).slice(0, 30) },
    ],
  };
  const { places } = own.order([small], { ...NOTHING, seen: all.slice(0, 30).toReversed() });
  assert.ok(places.length > 20, "never empty");
  assert.equal(places[0], 29, "the one not seen for the longest time");
});

test("VD-405 the same taste gives the same order", () => {
  for (let i = 0; i < 50; i += 1) assert.deepEqual(feed(viewer(i)), feed(viewer(i)));
});
