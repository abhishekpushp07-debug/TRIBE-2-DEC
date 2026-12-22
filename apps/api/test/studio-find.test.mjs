// VD-601.13: a creator finds his dramas and episodes among 100 dramas and 6,000 episodes, and nobody else finds them.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { creator, draft, key } from "../../../db/test/drama-api.ts";
import { only } from "../../../db/test/drama.ts";
import { NAMED, TITLES, openBig, p95 } from "../../../db/test/studio-big.ts";
import { calm, startApi } from "../dist/test/harness.js";

const { s, call, account, channel, close } = await openBig("studiofind", startApi);
after(close);

/** @typedef {{ kind: string, id: string, drama_id: string, number: number | null, title: string, drama: string, state: string, views: number, comments: number, created_at: string }} Found */
/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** @param {Record<string, string>} asked @param {Account} [as] */
async function find(asked, as = account) {
  const query = new URLSearchParams(asked).toString();
  const read = await call(`GET /api/v1/me/studio/find?${query}`, { as });
  assert.equal(read.status, 200, read.text);
  /** @type {{ items: Found[], next: string | null }} */
  const found = JSON.parse(read.text);
  return found;
}

const named = (/** @type {number} */ drama) => {
  const pair = TITLES[drama - 1];
  assert.ok(pair);
  return pair;
};
/** 50 searches and the row that must come first: what is typed, the drama, and the episode when it is one. @type {[string, string, number | null][]} */
const SEARCHES = [];
for (const n of [1, 12, 23, 34, 45, 56, 67, 78, 89, 100])
  SEARCHES.push([named(n)[0], named(n)[0], null]);
for (const n of [10, 19, 28, 37, 46, 55, 64, 73, 82, 91])
  SEARCHES.push([named(n)[1], named(n)[0], null]);
for (const n of [3, 14, 25, 36, 47])
  SEARCHES.push([`${named(n)[0]} भाग ${String(n)}`, named(n)[0], n]);
for (const n of [6, 17, 28, 39, 60])
  SEARCHES.push([`${named(n)[1]} episode ${String(n)}`, named(n)[0], n]);
for (const n of [5, 16, 27, 38, 49]) SEARCHES.push([`${named(n)[1]} ${String(n)}`, named(n)[0], n]);
for (const [n, number, title] of NAMED.slice(0, 5)) SEARCHES.push([title, named(n)[0], number]);
for (const [n, number, , typed] of NAMED) SEARCHES.push([typed, named(n)[0], number]);

/** The load of the machine, to stand beside a time. */
const load = () => String(loadavg()[0]?.toFixed(1));
test("VD-601.13 50 searches in Hindi, in Roman letters and by number: the right row comes first in 50, p95 under 300 ms", async (t) => {
  assert.equal(new Set(SEARCHES.map(([q]) => q)).size, 50);
  for (const [q, drama, number] of SEARCHES) {
    const [first] = (await find({ q })).items;
    assert.ok(first, q);
    const kind = number === null ? "drama" : "episode";
    assert.deepEqual([first.kind, first.drama, first.number], [kind, drama, number], q);
  }
  const asked = [...SEARCHES, ...SEARCHES, ...SEARCHES, ...SEARCHES].map(([q]) => q);
  const took = await p95(asked.length, (i) => find({ q: asked[i] ?? "", sort: "views" }));
  t.diagnostic(`p95 ${String(took)} ms, load ${load()}`);
  if (calm(t)) assert.ok(took < 300, `${String(took)} ms`);
});

/** The ids of a whole list, page by page. @param {Record<string, string>} asked */
async function every(asked) {
  const { items, next } = await find(asked);
  const all = [...items];
  for (let after = next; after !== null;) {
    const page = await find({ ...asked, after });
    all.push(...page.items);
    after = page.next;
  }
  return all;
}
const SUMS = `select d.id, d.state, sum(n.views)::int as views, (select sum(t.n)::int from app.target_counts t join app.episodes x on x.id = t.target_id
    where x.drama_id = d.id and t.metric = 'comments') as comments, d.created_at
  from app.dramas d join app.episode_days n on n.drama_id = d.id where d.channel_id = $1 and d.title like 'दिल%' group by d.id`;

test("VD-601.13 a list is sorted by views, newest or most comments", async () => {
  /** @type {{ id: string, views: number, comments: number, created_at: string }[]} */
  const answers = JSON.parse(JSON.stringify(await s.seed(SUMS, [channel.id])));
  assert.equal(answers.length, 10);
  for (const [sort, by] of /** @type {const} */ ([
    ["views", "views"],
    ["comments", "comments"],
    ["newest", "created_at"],
  ])) {
    const read = await every({ q: "dil", sort });
    assert.deepEqual(
      read.map(({ id, views, comments }) => [id, views, comments]),
      answers
        .toSorted((a, b) => (a[by] < b[by] ? 1 : -1))
        .map(({ id, views, comments }) => [id, views, comments]),
      sort,
    );
  }
  const sevenths = await every({ q: "episode 7", sort: "views" });
  assert.equal(new Set(sevenths.map(({ id }) => id)).size, 100, "the seventh of each drama, once");
  assert.deepEqual(new Set(sevenths.map(({ number }) => number)), new Set([7]));
  const views = sevenths.map((row) => row.views);
  assert.deepEqual(
    views,
    views.toSorted((a, b) => b - a),
  );
});

test("VD-601.13 a list is filtered by state", async () => {
  for (const [state, count] of /** @type {const} */ ([
    ["live", 7],
    ["draft", 1],
    ["scheduled", 1],
    ["hidden", 1],
    ["held", 0],
    ["removed", 0],
  ])) {
    const read = await every({ q: "dil", state });
    assert.deepEqual(new Set(read.map((row) => row.state)), new Set(count > 0 ? [state] : []));
    assert.equal(read.length, count, state);
  }
  assert.equal((await every({ q: "ep 7", state: "live" })).length, 70);
  assert.equal(
    (await every({ state: "scheduled" })).length,
    10,
    "a draft in a planned drama is a draft",
  );
});

test("VD-601.13 another account finds none of it, in its own channel or by naming this one", async () => {
  const other = await creator(s, call);
  for (const [q] of SEARCHES)
    assert.deepEqual(await find({ q }, other.account), { items: [], next: null });
  const route = "GET /api/v1/me/studio/find?q=dil";
  const named = await call(`${route}&channel=${channel.id}`, { as: other.account });
  assert.deepEqual([named.status, named.body.code], [404, "NOT_FOUND"]);
  const guest = await call(route);
  assert.deepEqual([guest.status, guest.body.code], [401, "NOT_AUTHENTICATED"]);
  const none = await call(route, { as: await s.account() });
  assert.deepEqual([none.status, none.body.code], [409, "CHANNEL_REQUIRED"]);
  for (const wrong of ["state=gone", "sort=best", "after=x", "after=-1", "kind=drama", "q=a&q=b"]) {
    const refused = await call(`GET /api/v1/me/studio/find?${wrong}`, { as: account });
    assert.deepEqual([refused.status, refused.body.code], [400, "VALIDATION_FAILED"], wrong);
  }
});

test("VD-601.13 a new title is found at once in both scripts, the old one no more", async () => {
  const { account: as } = await creator(s, call);
  const drama = await draft(call, as, 3);
  const change = async (/** @type {string} */ path, /** @type {string} */ title) => {
    const route = `PATCH /api/v1/dramas/${path}`;
    const made = await call(route, { as, key: key(), match: 1, body: { title } });
    assert.equal(made.status, 200, made.text);
  };
  const ids = async (/** @type {string} */ q) => (await find({ q }, as)).items.map(({ id }) => id);
  assert.deepEqual(await ids("rang"), [drama.id]);
  await change(drama.id, "मेरी नई कहानी");
  for (const q of ["meri nai kahani", "मेरी नई", "Kahani"])
    assert.deepEqual(await ids(q), [drama.id], q);
  assert.deepEqual(await ids("rang"), []);
  const third = only(
    await s.seed("select id from app.episodes where drama_id = $1 and number = 3", [drama.id]),
  ).id;
  await change(`${drama.id}/episodes/${third}`, "वापसी");
  assert.deepEqual(await ids("vapsi"), [third]);
  assert.deepEqual(await ids("Meri Nai Kahani 3"), [third]);
});
