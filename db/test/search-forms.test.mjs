// VD-414.02, VD-414.06 (plan 07): one text gives one list of dramas, in whatever code form it is typed and in either kind of
// database.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { utf8Db } from "./locale-db.ts";
import { openSearch } from "./search-app.ts";
import { slip } from "./search-slips.ts";
import { inHindi, inRoman, titleOf } from "./search-titles.ts";
import { release } from "./search-world.ts";

/** @type {[string, string][]} */
const WORDS = JSON.parse(
  readFileSync(new URL("../../tests/drama/words-100.json", import.meta.url), "utf8"),
);
const TITLES = [
  ...WORDS.map(([hindi]) => hindi),
  ...Array.from({ length: 700 }, (_, n) => (n % 2 === 0 ? inHindi : inRoman)(titleOf(n, 2000))),
];
/** @param {import("./search-app.ts").SearchApp} app */
async function fill(app) {
  const ids = await release(
    app.s,
    TITLES.map((title) => ({ title })),
  );
  // Each has a rank of its own, so that the order says nothing about how the ids came to be.
  await app.s.seed(
    "update app.search_dramas s set quality = x.n from unnest($1::uuid[]) with ordinality as x (id, n) where s.drama_id = x.id",
    [ids],
  );
  return new Map(ids.map((id, n) => [id, n]));
}
const app = await openSearch("search_forms");
after(() => app.close());
const places = await fill(app);

/** Five code forms of one Hindi text that look the same on a screen. @param {string} text */
const forms = (text) => [
  text,
  text.normalize("NFD"),
  text.replaceAll("ज़", "\u095b").replaceAll("फ़", "\u095e").replaceAll("ड़", "\u095c"),
  text.replaceAll("्", "्\u200d").replaceAll("ा", "ा\u200c"),
  `\u200e${text.replaceAll("़", "")}\ufeff`,
];
test("VD-414.06 100 Hindi words in five code forms each give 500 equal result lists", async () => {
  let equal = 0;
  const odd = [];
  for (const [n, [word]] of WORDS.entries()) {
    // A sign behind each form keeps the API from answering with the copy it made for the one before.
    const lists = [];
    for (const [i, form] of forms(`${word} ${n % 10}`).entries())
      lists.push(await app.ids({ q: form, exact: n % 2, ua16: i % 2 }));
    const plain = await app.ids(word);
    assert.ok(plain.length > 0, word);
    for (const list of lists)
      if (list.join() === lists[0]?.join()) equal += 1;
      else odd.push(word);
  }
  assert.deepEqual(odd, []);
  assert.equal(equal, 500);
});

test("VD-414.02 100 searches find the same dramas in the same order on a database of locale C and on one of C.UTF-8", async (t) => {
  const other = await openSearch("search_utf8", utf8Db);
  t.after(() => other.close());
  const others = await fill(other);
  const kind = "select datlocprovider as word from pg_database where datname = current_database()";
  const kinds = [await app.s.seed(kind), await other.s.seed(kind)].map(([row]) => row?.word);
  assert.notEqual(kinds[0], kinds[1]);
  /** @type {Set<string>} */
  const typed = new Set();
  for (let n = 0; typed.size < 100; n += 1) {
    const [hindi = "", roman = ""] = WORDS[n % 100] ?? [];
    const words = inRoman(titleOf(n, 2000)).split(" ");
    const turned = words.toReversed().join(" ");
    typed.add([hindi, roman, turned, slip(words.join(" "), n), words[0] ?? ""][n % 5] ?? "");
  }
  let found = 0;
  for (const q of typed) {
    const [one, two] = [await app.ids(q), await other.ids(q)];
    assert.deepEqual(
      two.map((id) => others.get(id)),
      one.map((id) => places.get(id)),
      q,
    );
    found += one.length;
  }
  t.diagnostic(`${found} dramas in the 100 lists`);
  assert.ok(found > 200);
});
