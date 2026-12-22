// VD-407.05, VD-414.09, VD-415.07 and VD-423.04 (plan 07): what an answer says about the typed text: which of its words stand in a
// title, whether it is a whole name, what was searched instead, and that a match needs the age step.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { nonsense, slip } from "./search-slips.ts";
import { inHindi, inRoman, titleOf, word } from "./search-titles.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_typed");
after(() => app.close());
before(async () => {
  assert.equal((await app.ask("kuch bhi")).status, 200, "the search answers");
});

/** Thirty dramas with a Hindi title and an English one of the same words. @param {number} from */
async function twoNames(from) {
  const numbers = times(30, (n) => titleOf(from + n, 40_000));
  const ids = await release(
    app.s,
    numbers.map((words) => ({ title: inHindi(words) })),
  );
  await app.s.seed(
    `insert into app.search_names (drama_id, kind, place, name, language, plain)
     select id, 'title', 1, name, 'en', name from unnest($1::uuid[], $2::text[]) as x (id, name)`,
    [ids, numbers.map(inRoman)],
  );
  return numbers.map((words, n) => ({ id: ids[n] ?? "", words }));
}
/** The marked words of a card: in its title and in its other one. @param {import("./search-app.ts").Card | undefined} card */
function marked(card) {
  assert.ok(card?.typed);
  const other = card.title_other?.name ?? "";
  return [
    card.typed.title.map(({ from, to }) => card.title.slice(from, to)),
    card.typed.other.map(({ from, to }) => other.slice(from, to)),
  ];
}
/** What was searched, and the card of one drama. @param {string} typed @param {string} id */
async function search(typed, id) {
  const { said, dramas } = (await app.ask(typed)).body;
  return { said, card: dramas.find((one) => one.id === id) };
}
const inWords = (/** @type {number[]} */ words) =>
  [inHindi(words), inRoman(words)].map((title) => title.split(" "));

test("VD-414.09 the typed words are marked in both titles of 30 dramas, always whole and in either script", async () => {
  for (const [n, { id, words }] of (await twoNames(300_000)).entries()) {
    const { hindi, roman } = word(words[n % words.length] ?? 0);
    for (const typed of [hindi, roman])
      assert.deepEqual(marked((await search(typed, id)).card), [[hindi], [roman]], typed);
    for (const typed of [inHindi(words), inRoman(words)]) {
      const { card } = await search(typed, id);
      assert.deepEqual([marked(card), card?.typed?.whole], [inWords(words), true], typed);
    }
  }
});

test("VD-414.09 begun words, small ones, joined ones and signs in a title are marked right, and nothing where no text was typed", async () => {
  await release(app.s, [{ title: "Badlapur, Ki Rani’s Dil—Dosti", synopsis: "khoya khazana" }]);
  const cases = {
    badlap: ["Badlapur"],
    "ranis dil": ["Rani’s", "Dil"],
    "badlapur ki": ["Badlapur", "Ki"],
    "badlapurki ranis dildosti": ["Badlapur", "Ki", "Rani’s", "Dil", "Dosti"],
    "khoya khazana": [],
  };
  for (const [q, right] of Object.entries(cases)) {
    const [card] = (await app.ask(q)).body.dramas;
    assert.deepEqual(marked(card)[0], right, q);
  }
  const { dramas } = (await app.ask({ genre: "family" })).body;
  assert.ok(dramas.length > 0 && dramas.every((one) => one.typed === null), "no text, no marks");
});

test("VD-414.09 after a slip the words that were meant are marked, and a slip is no whole name", async () => {
  let slips = 0;
  for (const [n, { id, words }] of (await twoNames(310_000)).entries()) {
    const typed = slip(inRoman(words), n);
    const { said, card } = await search(typed, id);
    if (said === null) continue; // it still sounds the same
    slips += 1;
    assert.deepEqual([marked(card), card?.typed?.whole], [inWords(words), false], typed);
  }
  assert.ok(slips >= 20, `${slips} slips were changed`);
});

test("VD-415.07 thirty changed words in Hindi and English say what was searched, and exact=1 answers the typed words without another change", async () => {
  const titles = times(40, (n) => (n % 2 === 0 ? inHindi : inRoman)(titleOf(500_000 + n, 60_000)));
  await release(
    app.s,
    titles.map((title) => ({ title })),
  );
  let changed = 0;
  for (const [n, title] of titles.entries()) {
    const typed = slip(title, n + 40);
    const { said, dramas } = (await app.ask(typed)).body;
    if (said === null) continue; // the slip made a word that some title really has
    changed += 1;
    assert.equal(dramas[0]?.title, title, typed);
    const own = (await app.ask({ q: typed, exact: 1 })).body;
    assert.equal(own.said, null, "no second change");
    assert.equal(own.empty?.maybe ?? null, null, "and no way back into it");
    assert.equal((await app.ask(said)).body.said, null);
  }
  assert.ok(changed >= 30, `${changed} were changed`);
});

test("VD-423.04 an exact title of a UA16 drama is told without its name, and after the age step it stands first", async () => {
  const titles = times(12, (n) => (n % 2 === 0 ? inHindi : inRoman)(titleOf(900_000 + n, 60_000)));
  const ids = await release(
    app.s,
    titles.map((title) => ({ title, rating: "UA16" })),
  );
  const [held = ""] = await release(app.s, [{ title: "Band Kitaab", rating: "UA16" }]);
  await app.s.seed("update app.dramas set held = true where id = $1", [held]);
  for (const [n, title] of titles.entries()) {
    const { text, body } = await app.ask(title);
    assert.deepEqual([body.age_step, body.empty], [ids[n], null], title);
    const without = text.replace(JSON.stringify(body.q), "").replace(String(ids[n]), "");
    assert.equal(without.includes(title), false, "no title");
    assert.equal(without.includes(String(ids[n])), false, "and no cover or card");
    const first = (await app.ask({ q: title, ua16: 1 })).body;
    assert.deepEqual([first.dramas[0]?.id, first.age_step], [ids[n], null]);
    assert.equal((await app.ask({ q: title, language: "ta" })).body.age_step, null);
  }
  const part = String(titles[1]?.split(" ")[0]);
  const channels = { q: String(titles[0]), kind: "channels" };
  for (const q of ["band kitaab", part, nonsense(9), channels, ""])
    assert.equal((await app.ask(q)).body.age_step, null, JSON.stringify(q));
});
