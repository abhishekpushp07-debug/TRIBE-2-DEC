// VD-423.01 (plan 07, ruling 3): a hundred UA16 dramas stand at the top of every score, and no answer that nobody asked UA16
// for holds one of them: no list, genre, shelf, related list, search, suggestion or trending word, and no drama leads on to one.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { force, times } from "./feed-world.ts";
import { Jobs } from "./search-jobs.ts";
import { release } from "./search-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const ANSWERS = 10_000;
const AT_ONCE = 50;
const PUBLIC = "/api/v1/public";
const app = await FeedApp.open("feed_grown", startApi, buildFeed);
after(() => app.close());
/** @type {string[]} */
let calm;
/** @type {string[]} */
let grown;

/** Every number the lists, the shelves, the links, the search and the words are ordered by, for these dramas. */
const SCORES = [
  `insert into app.rank_inputs (drama_id, language, episodes, viewers_7, went_on_7, shares_7, hearts_7, hides_7, viewers_28, went_on_28,
     shares_28, hearts_28, hides_28, shows_28, day_viewers, usual_viewers, seen_on, formula, score, trend)
   select id, 'hi', 1, 9, 9, 9, 9, 0, 9, 9, 9, 9, 0, 0, 9, 1, (now() at time zone 'Asia/Kolkata')::date, 1,
     case rating when 'UA16' then 1000 else 1 end, case rating when 'UA16' then 1000 else 1 end from app.dramas`,
  `update app.search_dramas s set quality = 1000000, watched = 1000000 from app.dramas d where d.id = s.drama_id and d.rating = 'UA16'`,
  `insert into app.related select u.id, (select array_agg(g.id) from (select id from app.dramas where rating = 'UA16' order by id limit 10) g)
     from app.dramas u where u.rating = 'U'`,
  `update app.dramas u set next_drama_id = g.id from app.dramas g where g.channel_id = u.channel_id and u.rating = 'U' and g.rating = 'UA16'`,
  "insert into app.pick_shelves values ('hi', 1)",
  `insert into app.picks select 'hi', row_number() over (order by id), id, now() - interval '1 hour', now() + interval '1 hour'
     from (select id from app.dramas where rating = 'UA16' order by id limit 20) g`,
  "update app.dramas set completed = true, planned_episodes = 1",
  `insert into app.search_counts (day, language, word, typed, people, empty)
     select (now() at time zone 'Asia/Kolkata')::date, 'hi', app.search_key(text), text, people, 0
     from (values ('andhera zehar', 9000), ('zehar', 9000), ('andhera rani', 500), ('andhera', 500)) w (text, people)`,
];
before(async () => {
  const pair = (/** @type {string} */ name, /** @type {string} */ rating) =>
    release(
      app.s,
      times(100, (i) => ({
        title: `Andhera ${name} ${["Ek", "Do", "Teen", "Char"][i % 4] ?? ""}`,
        channel: app.channel(i),
        // One genre has UA16 dramas alone.
        genres: ["crime", rating === "UA16" ? "horror" : (["family", "romance"][i % 2] ?? "")],
        rating,
      })),
    );
  [calm, grown] = [await pair("Rani", "U"), await pair("Zehar", "UA16")];
  for (const sql of SCORES) await force(app.s, sql);
  await app.build(0);
  assert.ok((await new Jobs(app.s).build()) > 0);
});

/** Every default answer there is about these dramas. */
function addresses() {
  const lists = [
    ...["feed", "trending", "fresh", "complete", "trial"].map((list) => `list=${list}`),
    ...["family", "romance", "crime", "horror"].map((genre) => `list=feed&genre=${genre}`),
  ].flatMap((list) => times(5, (n) => `feed?language=hi&${list}&version=1&page=${n + 1}`));
  const filters = ["", "&sort=newest", "&sort=watched", "&genre=crime", "&complete=1", "&exact=1"];
  const searches = [
    ...["andhera", "andhera rani", "rani"].flatMap((q) => filters.map((more) => q + more)),
    // Only UA16 dramas have these words, or none has: the answer offers others instead.
    "zehar",
    "andhera zehar",
    "zehr",
    "nahi milega",
  ].map((q) => `search?q=${q.replaceAll(" ", "+")}`);
  const typed = ["andhera zehar", "zehar", "rani"].flatMap((q) =>
    times(q.length, (n) => `suggest?language=hi&q=${encodeURIComponent(q.slice(0, n + 1))}`),
  );
  const about = calm.flatMap((id) => [`dramas/${id}`, `dramas/${id}/related`]);
  return [
    ...lists,
    ...searches,
    ...typed,
    ...about,
    "home?language=hi",
    "trending-words?language=hi",
  ];
}
const read = (/** @type {string} */ path) => app.call(`GET ${PUBLIC}/${path}`);

test("VD-423.01 a hundred UA16 dramas with the best of every score: 0 in 10,000 default answers, and no U drama leads on to one", async (t) => {
  const asked = await app.ids("language=hi&list=ua16");
  assert.ok(asked.length === 20 && asked.every((id) => grown.includes(id)), "their own list");
  const first = await read("search?q=andhera&ua16=1");
  const ids = first.body.dramas.map(({ id }) => id);
  assert.ok(ids.length === 20 && ids.every((id) => grown.includes(id)), "they are the best found");
  const paths = addresses();
  /** @type {Map<string, string>} */
  const texts = new Map();
  let answers = 0;
  while (answers < ANSWERS) {
    for (let from = 0; from < paths.length; from += AT_ONCE) {
      const some = paths.slice(from, from + AT_ONCE);
      for (const [i, { status, text }] of (await Promise.all(some.map(read))).entries()) {
        assert.equal(status, 200, some[i]);
        texts.set(text, some[i] ?? "");
        answers += 1;
      }
    }
  }
  const wrong = [...texts]
    .filter(([text]) => /UA16|Zehar|horror/u.test(text) || grown.some((id) => text.includes(id)))
    .map(([, path]) => path);
  assert.equal(wrong.length, 0, wrong.slice(0, 3).join(", "));
  const shown = [...texts.keys()].join("");
  assert.ok(
    calm.every((id) => shown.includes(id)),
    "the others are all there",
  );
  t.diagnostic(`${answers} answers of ${paths.length} addresses, ${texts.size} different texts`);
});
