// VD-415 (plan 07): slips, parts of words, words joined and split; and that a right word never loses to a near one.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { nonsense, slip } from "./search-slips.ts";
import { inHindi, inRoman, titleOf, word } from "./search-titles.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_near");
after(() => app.close());
const MADE = 1500;
const VOCABULARY = 30_000;
/** @param {number} n */
const text = (n) => (n % 2 === 0 ? inHindi : inRoman)(titleOf(n, VOCABULARY));
const titles = times(MADE, text);
/** @type {string[]} */
let made;
before(async () => {
  made = await release(
    app.s,
    titles.map((title) => ({ title })),
  );
  await release(app.s, [{ title: "Meri Wife Ka Badla" }, { title: "मेरा वाइफ का बदला" }]);
  const { body } = await app.ask("meri wief ka badla");
  assert.equal(body.said, "meri wife ka badla", "a slip is corrected");
});
/** How many of these typed texts find their title among the first `top`, printed by name. */
/** @param {import("node:test").TestContext} t @param {{ typed: string, id: string | undefined }[]} asked @param {number} top */
async function share(t, asked, top) {
  const missed = await app.near(
    asked.map(({ typed }) => typed),
    asked.map(({ id }) => id ?? ""),
    top,
  );
  t.diagnostic(
    `${asked.length - missed.length} of ${asked.length}, not: ${missed.slice(0, 8).join(", ")}`,
  );
  return 1 - missed.length / asked.length;
}
/** @param {number} n @param {number} least @param {(text: string, seed: number) => string} change */
const changed = (n, least, change) =>
  times(MADE, (i) => i)
    .filter((i) => Array.from(titles[i] ?? "").length >= least)
    .slice(0, n)
    .map((i) => ({ typed: change(titles[i] ?? "", i), id: made[i] }));

test("VD-415.02 one wrong, missing, extra or swapped letter still finds the title in the top 3", async (t) => {
  assert.ok((await share(t, changed(500, 5, slip), 3)) >= 0.95);
});

test("VD-415.03 two slips in a title of 8 or more letters still find it in the top 5", async (t) => {
  const twice = changed(300, 8, (title, i) => slip(slip(title, i), i + 5000));
  assert.ok((await share(t, twice, 5)) >= 0.8);
});

test("VD-415.04 part of a word, two words joined and one word split find the title in the top 3", async (t) => {
  const part = times(100, (n) => {
    const halves = [word(60_000 + n).roman, word(61_000 + n).roman];
    return { title: `${halves.join("")} ki kahani`, typed: halves[n % 2] ?? "" };
  });
  const ids = await release(app.s, part);
  assert.ok(
    (await share(
      t,
      part.map(({ typed }, n) => ({ typed, id: ids[n] })),
      3,
    )) >= 0.9,
  );
  const joined = changed(100, 5, (title, i) => {
    const words = title.split(" ");
    const at = i % (words.length - 1);
    return [
      ...words.slice(0, at),
      `${words[at] ?? ""}${words[at + 1] ?? ""}`,
      ...words.slice(at + 2),
    ].join(" ");
  });
  assert.ok((await share(t, joined, 3)) >= 0.9);
  const split = changed(100, 5, (title, i) => {
    const codes = Array.from(title);
    const at = 2 + (i % (codes.length - 4));
    return [...codes.slice(0, at), " ", ...codes.slice(at)].join("");
  });
  assert.ok((await share(t, split, 3)) >= 0.9);
});

test("VD-415.05 an exact match stands above a near one in 200 pairs, and nonsense finds nothing", async () => {
  const pairs = times(200, (n) => {
    const title = inRoman(titleOf(70_000 + n, VOCABULARY));
    return [title, slip(title, n)];
  });
  const ids = await release(
    app.s,
    pairs.flat().map((title) => ({ title })),
  );
  for (const [n, [one = "", other = ""]] of pairs.entries()) {
    assert.equal((await app.ids(one))[0], ids[2 * n], one);
    assert.equal((await app.ids(other))[0], ids[2 * n + 1], other);
  }
  const found = [];
  for (const typed of times(100, nonsense)) {
    const { dramas, channels, said } = (await app.ask(typed)).body;
    if (dramas.length + channels.length > 0) found.push(`${typed}: ${said ?? ""}`);
  }
  assert.deepEqual(found, []);
});

test("VD-415.06 words under 4 letters, numbers and handles are never changed", async () => {
  const others = await release(
    app.s,
    ["Dal", "Mai", "Bal", "Saal 2024"].map((title) => ({ title })),
  );
  await app.s.seed(
    "update app.channels set name = 'Zindagi Films' where id = (select channel_id from app.handles order by handle limit 1)",
  );
  const [first] = await app.s.seed("select handle from app.handles order by handle limit 1");
  const handle = String(first?.handle);
  for (const typed of ["dil", "bil", "maa", "2025", `@${handle.slice(0, -1)}`, `@${handle}x`]) {
    const { dramas, channels, said } = (await app.ask(typed)).body;
    assert.deepEqual([channels, said], [[], null], typed);
    for (const card of dramas) assert.equal(others.includes(card.id), false, typed);
    if (typed.startsWith("@")) assert.deepEqual(dramas, []);
  }
});

test("VD-415.07 the corrected text is written as the typed one is, and exact=1 searches the typed words", async () => {
  const cases = {
    "meri wief ka badla": "meri wife ka badla",
    "मेरा वाइफ का बदाल": "मेरा वाइफ का बदला",
  };
  for (const [typed, said] of Object.entries(cases)) {
    assert.equal((await app.ask(typed)).body.said, said);
    assert.equal((await app.ask(said)).body.said, null);
    const { body } = await app.ask({ q: typed, exact: 1 });
    assert.deepEqual([body.said, body.dramas], [null, []]);
  }
});

test("VD-415.09 a word that stands only in withdrawn dramas is neither offered nor named", async () => {
  const [id] = await release(app.s, [{ title: "Chhupkali" }]);
  const { body } = await app.ask("chhupkili");
  assert.deepEqual([body.dramas[0]?.id, body.said], [id, "chhupkali"]);
  for (const change of [
    "state = 'hidden'",
    "state = 'published', listed = false",
    "listed = true, held = true",
  ]) {
    await app.s.seed(`update app.dramas set ${change} where id = $1`, [id]);
    const start = performance.now();
    for (;;) {
      const { text: bytes } = await app.ask("chhupkili");
      if (!bytes.includes("hhupkali")) break;
      assert.ok(performance.now() - start < 10_000, change);
      await new Promise((done) => setTimeout(done, 200));
    }
  }
});
