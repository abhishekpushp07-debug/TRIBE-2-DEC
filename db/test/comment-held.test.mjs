// VD-516.08, VD-516.09: the held list, many at a time, and what becomes of a comment that nobody looks at.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { judged, many, past } from "./comment-crowd.ts";
import { at, items, stage, word } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {import("./social-world.ts").World} */
let w;
/** @type {import("./social-world.ts").Named} */
let creator;
/** @type {import("./social-world.ts").Drama} */
let drama;
let ep = "";
/** @type {typeof import("../../apps/worker/dist/src/social/sweep.js")} */
let sweep;
before(async () => {
  ({ w, creator, drama, ep } = await stage("cmheld", "app.comments"));
  sweep = await import("../../apps/worker/dist/src/social/sweep.js");
});
after(async () => {
  await w.close();
});
/** Every page of a list, as ids. @param {string} path @param {Person | null} who */
async function every(path, who) {
  /** @type {string[]} */
  const ids = [];
  let next = null;
  do {
    const after = typeof next === "string" ? `&after=${encodeURIComponent(next)}` : "";
    const page = await w.call(`GET /api/v1/${path}${after}`, who);
    assert.equal(page.status, 200, page.text);
    ids.push(...items(page.body).map((line) => word(line, "id")));
    next = at(page.body, "next");
  } while (next !== null);
  return ids;
}
/** When each was written. @param {string[]} ids */
async function written(ids) {
  const sql = "select id, created_at from app.comments where id = any ($1::uuid[]) order by id";
  return (await w.admin.query(sql, [ids])).rows;
}
/** @param {Person} who @param {string[]} ids @param {boolean} show */
const settle = async (who, ids, show) =>
  (await w.call("PUT /api/v1/creator/comments", who, { ids, show })).body;
const HELD = "creator/comments?state=held";

test("fifty held comments let through at once are public with their first time, fifty removed ones never", async () => {
  const ids = (
    await judged(
      w,
      ep,
      many(100, (n) => `more on part${String(n)}.example.com`),
    )
  ).map(({ id }) => id);
  const rival = await w.named();
  await w.drama(rival, 1);
  const page = `public/episodes/${ep}/comments?order=newest`;
  assert.deepEqual(await every(page, null), []);
  assert.deepEqual((await every(HELD, creator)).toSorted(), ids.toSorted(), "each of them once");
  const read = await w.call(`GET /api/v1/${HELD}`, creator);
  assert.equal(word(read.body, "items", 0, "reason"), "LINK");
  assert.deepEqual(await every(HELD, rival), []);
  const [allowed, removed] = [ids.slice(0, 50), ids.slice(50)];
  const first = await written(allowed);
  assert.deepEqual(await settle(rival, allowed, true), { changed: 0 });
  const began = Date.now();
  assert.deepEqual(await settle(creator, allowed, true), { changed: 50 });
  assert.deepEqual(await settle(creator, removed, false), { changed: 50 });
  assert.deepEqual((await every(page, null)).toSorted(), allowed.toSorted());
  assert.ok(Date.now() - began < 10_000);
  assert.deepEqual(await written(allowed), first, "their first time");
  for (const id of removed)
    assert.equal((await w.call(`GET /api/v1/public/comments/${id}`)).status, 404);
  assert.deepEqual(await every(HELD, creator), []);
});

/** The nightly work, so many days after the comments were written. @param {string[]} ids @param {number} days */
async function nightOf(ids, days) {
  const sql = `update app.comments set created_at = now() - make_interval(days => $2, mins => 1) where id = any ($1::uuid[])`;
  await past(w, sql, [ids, days]);
  await sweep.sweepSocial(w.work);
}
/** The nightly work so many days later, for the words that were put away. @param {number} days */
async function nightsAfter(days) {
  const sql = "update app.kept_comments set kept_until = kept_until - make_interval(days => $1)";
  await w.admin.query(sql, [days]);
  await sweep.sweepSocial(w.work);
}
/** The words that were put away, joined by a slash. */
const kept = async () => {
  const sql = "select string_agg(body, '/' order by body) as words from app.kept_comments";
  /** @type {import("pg").QueryResult<{ words: string | null }>} */
  const { rows } = await w.admin.query(sql);
  return rows[0]?.words ?? null;
};

test("an untouched held comment leaves the list after 60 days, and its words are erased 180 days later unless the law keeps them", async () => {
  const [first, second] = ["zzone is on part.example.com", "zztwo is on part.example.com"];
  const held = await judged(w, ep, [first, second, "minor porn"]);
  held.push(...(await judged(w, ep, ["zzthree is a kind word"])));
  const ids = held.map(({ id }) => id);
  const [one = "", two = "", child = "", hidden = ""] = ids;
  await w.call(`PUT /api/v1/me/comments/${hidden}/block`, creator);

  await nightOf(ids, 59);
  assert.deepEqual((await every(HELD, creator)).toSorted(), [one, two].toSorted(), "day 59");
  assert.equal(await kept(), null);
  await nightOf(ids, 60);
  assert.deepEqual(await every(HELD, creator), [], "day 60");
  assert.equal(await kept(), `${first}/${second}`);
  const left = "select count(*) n from app.comments where id = any ($1::uuid[]) and body <> ''";
  assert.equal(await w.count(left, [[one, two]]), 0, "no words in the place");
  assert.equal(await w.count(left, [[hidden, child]]), 2, "a block and a case go on");
  assert.equal((await w.call(`GET /api/v1/public/comments/${one}`)).status, 404);

  // The law keeps the drama of the second; the first stands under another one.
  const other = await w.drama(creator, 1);
  const moved = "update app.comments set episode_id = $2, drama_id = $3 where id = $1";
  await past(w, moved, [one, other.episodes[0], other.id]);
  await w.admin.query(
    "insert into app.legal_holds (target_kind, target_id, reason, review_on, set_by) values ('drama', $1, 'a court order', current_date + 30, $2)",
    [drama.id, creator.id],
  );
  await nightsAfter(179);
  assert.equal(await kept(), `${first}/${second}`, "day 239");
  await nightsAfter(2);
  assert.equal(await kept(), second, "day 241: only what the law keeps");
  await w.admin.query("update app.legal_holds set ended_at = now()");
  await nightsAfter(0);
  assert.equal(await kept(), null);
});
