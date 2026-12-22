// VD-416.01, VD-417.12 (plan 07): how new the suggestions are, and the words with which people found nothing.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { openWords } from "./search-jobs.ts";
import { suggested, until } from "./search-lists.ts";
import { Own, member, typed } from "./search-marks.ts";
import { release } from "./search-world.ts";

const { app, jobs } = await openWords("search_staff");
after(() => app.close());
const nobody = "42501";

test("VD-416.01 a new popular word is suggested at once, and a changed title within the hour", async () => {
  const [old, fresh] = ["Purana Naam", "Naya Naam"];
  const [id] = await release(app.s, [{ title: old }]);
  const texts = async (/** @type {string} */ q) =>
    (await suggested(app, q)).map(({ text }) => text);
  await jobs.build();
  await until(10_000, async () => (await texts("purana")).includes(old));
  await app.s.asWorker("update app.dramas set title = $2 where id = $1", [id, fresh]);
  await typed(app.s, [{ text: "naam", people: 60 }]);
  await jobs.news(0);
  await until(10_000, async () => (await texts("naam")).includes("naam"));
  assert.ok((await texts("purana")).includes(old));
  await jobs.news(3_700_000);
  await until(10_000, async () => (await texts("naya")).includes(fresh));
  // The API keeps its own copy of an answer for up to 5 s, so the start asked above may still show the old title.
  await until(10_000, async () => (await texts("purana")).length === 0);
});

test("VD-417.12 staff see the words that found nothing this week, without a person in any row", async () => {
  const people = [];
  for (let n = 0; n < 40; n += 1) people.push(new Own(app, await member(app.s)));
  /** The people of each word. @type {Map<string, Set<number>>} */
  const model = new Map();
  const missing = ["ghar", "sheher", "bachpan", "sapna", "khat"];
  for (let n = 0; n < 1000; n += 1) {
    const text = `khoya ${missing[(n * n) % 5] ?? ""}`;
    await people[n % 40]?.send([{ word: text, empty: true }], "gu");
    model.set(text, (model.get(text) ?? new Set()).add(n % 40));
  }
  await people[0]?.send([{ word: "sirf ek", empty: true }], "gu");
  await jobs.build();
  const wanted = [...model].map(([one, who]) => ({ word: one, people: who.size }));
  assert.deepEqual(
    await jobs.emptyWords("gu"),
    wanted.toSorted((a, b) =>
      a.people === b.people ? Number(a.word > b.word) - 0.5 : b.people - a.people,
    ),
  );
  const columns = await app.s.seed(
    "select distinct column_name as word from information_schema.columns where table_schema = 'app' and table_name in ('search_marks', 'search_counts') order by 1",
  );
  assert.deepEqual(
    columns.map((row) => row.word),
    ["day", "empty", "language", "people", "person", "slot", "typed", "word"],
  );
  const read = app.s.as(await member(app.s), "select * from app.search_counts");
  await assert.rejects(read, { code: nobody });
});
