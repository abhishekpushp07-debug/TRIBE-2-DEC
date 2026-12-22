// VD-413.05, VD-413.07 (plan 07): what stands first among dramas that match alike, and what it costs to find that out.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { inRoman, titleOf } from "./search-titles.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_rank");
after(() => app.close());
/** An answer is the API's own copy for as long as this. */
const FRESH_MS = 6_000;
const desk = { pool: app.s.worker, worker: "test-worker" };
/** @type {typeof import("../../apps/worker/dist/src/feed/search-watched.js")} */
let watched;
/** @type {typeof import("../../apps/worker/dist/src/feed/inputs.js")} */
let inputs;
before(async () => {
  const missing = () => assert.fail("the worker's jobs exist");
  watched = await import("../../apps/worker/dist/src/feed/search-watched.js").catch(missing);
  inputs = await import("../../apps/worker/dist/src/feed/inputs.js").catch(missing);
});

test("VD-413.05 of two dramas with one text the one viewers go on with comes first, 50 of 50; equal ones stand by age", async () => {
  const titles = times(50, (n) => `Jodi ${inRoman(titleOf(n, 90_000))}`);
  const ids = await release(
    app.s,
    [...titles, ...titles].map((title) => ({ title })),
  );
  // Of 200 viewers 120 went on to the next episode, or 60. The better one is the older of every second pair.
  const pairs = titles.map((_, n) => [ids[n] ?? "", ids[n + 50] ?? ""].toSorted());
  const best = pairs.map((pair, n) => (n % 2 === 0 ? pair : pair.toReversed()));
  const rates = best.flatMap(([more, less]) => [
    { id: more, went: 120 },
    { id: less, went: 60 },
  ]);
  await app.s.seed(
    `insert into app.rank_days (day, drama_id, viewers, went_on, shares, hearts, hides, shows)
     select current_date - 5, x.id, 200, x.went, 100, 0, 0, 0 from json_to_recordset($1) as x (id uuid, went int)`,
    [JSON.stringify(rates)],
  );
  /** The pairs that do not stand so on top of the search for their title, typed in two ways. @param {string[][]} wanted */
  const wrong = async (wanted) => {
    const odd = [];
    for (const [n, title] of titles.entries())
      for (const typed of [title, `${title.toUpperCase()}!`])
        if ((await app.ids(typed)).slice(0, 2).join() !== wanted[n]?.join()) odd.push(typed);
    return odd;
  };
  assert.deepEqual(await wrong(pairs), [], "nobody has counted yet: by age");
  await inputs.refreshInputs(desk, new Date());
  assert.ok((await watched.countWatched(desk, new Date())) >= 100, "every number is written");
  await new Promise((done) => setTimeout(done, FRESH_MS));
  assert.deepEqual(await wrong(best), []);
});

test("VD-413.05 the ways to match stand in their order, the least watched first: exact, other name, start, all words, story", async () => {
  const ids = await release(
    app.s,
    ["Kaanch Ka Mahal", "Sheesh Bhavan", "Kaanch Ka Mahal Toota", "Mahal Aur Kaanch", "Ujaala"].map(
      (title, n) => ({ title, synopsis: n === 4 ? "Kaanch ka ek purana mahal" : "" }),
    ),
  );
  await app.s.seed(
    "insert into app.search_names (drama_id, kind, place, name, plain) values ($1, 'spelling', 1, 'Kaanch Ka Mahal', 'kaanch ka mahal')",
    [ids[1]],
  );
  await app.s.seed(
    "update app.search_dramas s set quality = x.n from unnest($1::uuid[]) with ordinality as x (id, n) where s.drama_id = x.id",
    [ids],
  );
  assert.deepEqual(await app.ids("kaanch ka mahal"), ids);
  assert.deepEqual(await app.ids("kaanch ka mahall"), ids, "the same sound");
  const near = await app.ids("kaamch ka mahal");
  assert.deepEqual(
    near.toSorted(),
    ids.toSorted(),
    "one letter off: near ones, with nothing before them",
  );
});

test("VD-413.07 a word that stands in thousands of titles is answered from the best few hundred rows", async (t) => {
  const many = 2000;
  await release(
    app.s,
    times(many, (n) => ({ title: `Dil ${inRoman(titleOf(n, 60_000))}` })),
  );
  await app.s.seed("analyze app.search_dramas");
  /** The rows one search reads, whatever they are read for. @param {string[]} steps */
  const read = async (steps) => {
    const client = await app.s.api.connect();
    try {
      await client.query("begin");
      const found = await client.query(
        "select * from app.search_find($1::text[]::tsquery[], null, 'quality', false, 0, null, null, 21)",
        [steps],
      );
      const { rows } = await client.query(
        "select (idx_tup_fetch + seq_tup_read)::int as n from pg_stat_xact_all_tables where relid = 'app.search_dramas'::regclass",
      );
      return { found: found.rows.length, rows: Number(rows[0]?.n) };
    } finally {
      await client.query("rollback");
      client.release();
    }
  };
  const common = await read([
    "'!dil'",
    "'=dil'",
    "'~dil'",
    "'=dil':*",
    "'dil'",
    "'dil' | '*dil'",
    "'dil':* | '*dil':*",
  ]);
  t.diagnostic(`read ${common.rows} of ${many} rows for a page of ${common.found}`);
  assert.equal(common.found, 21);
  assert.ok(common.rows < 1000, `${common.rows} rows`);
});
