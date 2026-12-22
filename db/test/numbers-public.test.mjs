// VD-509.01, VD-509.02, VD-509.04: every public number is the count of its rows at the time it states, and comes from one small
// answer of its own, so a new like changes no page.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { counting, crowd, story } from "./numbers-lab.ts";
import { differences, leave, live, town } from "./numbers-mix.ts";
import { at, items, word, World } from "./social-world.ts";

/** @type {World} */
let w;
before(async () => {
  w = await World.open("numberspublic", "app.count_deltas");
});
after(async () => {
  await w.close();
});
/** The address of a process that has answered nothing yet. @param {import("node:test").TestContext} t */
async function fresh(t) {
  const api = await w.twin();
  t.after(() => api.stop());
  return api.url;
}
/** @param {string} url @param {readonly string[]} ids */
const counts = (url, ids) => `${url}/api/v1/public/counts?ids=${ids.join(",")}`;

test("VD-509.01 mixed records, late, repeated and out of order, robots and a ring of 200: every number is the count of its rows", async (t) => {
  const mixed = await town(w, 20_000);
  t.after(() => leave(mixed));
  await live(mixed, 20_000);
  const { wrong, numbers, total } = await differences(mixed);
  assert.deepEqual(wrong, []);
  assert.equal(numbers, 140 * 5);
  assert.ok(total > 8000, `${total} counted rows`);
  // What was left out stands on a list, with its reason: the ring but for the first on each phone, and the plays past the tenth.
  const list = await w.admin.query(
    `select l.reason, count(*)::int as marks, count(distinct m.account_id)::int as people, bool_and(m.account_id = any ($1)) as ring
       from app.marks m join app.left_out l using (account_id) where not m.counted group by 1`,
    [mixed.ring],
  );
  assert.partialDeepStrictEqual(list.rows, [{ reason: "ring", people: 195, ring: true }]);
  assert.ok(list.rows[0].marks > 500);
  const past = "select sum(removed) n from app.episode_days";
  assert.equal(await w.count(past), 6 * 30, "six robots, thirty plays each");
  assert.equal(await counting.recount(w.work), 0, "the nightly recount finds nothing to repair");
});

test("VD-509.02 the counts say when they were made: likes by the last fold, views by what the rollup had counted then", async (t) => {
  const { id } = await story(w);
  const read = async () => {
    const { body } = await w.call(`GET ${counts(await fresh(t), [id])}`);
    return {
      folded: Date.parse(word(body, "as_of")),
      viewed: Date.parse(word(body, "views_as_of")),
    };
  };
  await w.admin.query("delete from app.count_passes where name = 'views'");
  await w.admin.query("update app.watch_rolls set done_to = now() - interval '30 seconds'");
  await counting.foldCounts(w.work);
  const first = await read();
  const [age, behind] = [Date.now() - first.folded, first.folded - first.viewed];
  assert.ok(age >= 0 && age < 5000, `made ${age} ms ago`);
  assert.ok(behind > 29_000 && behind < 40_000, `views are ${behind} ms older, as their count is`);
  // The rollup goes on, nothing is folded yet: the views shown are still those of before.
  await w.admin.query("update app.watch_rolls set done_to = now()");
  assert.deepEqual(await read(), first);
  await counting.foldCounts(w.work);
  assert.ok((await read()).viewed > first.viewed);
});

test("VD-509.04 1,000 likes leave the drama page as it is, and one small answer covers 50 cards for guest and member", async (t) => {
  const { id, channel, episodes } = await story(w, 48);
  const page = async () => {
    const answer = await w.call(`GET ${await fresh(t)}/api/v1/public/dramas/${id}`);
    assert.equal(answer.status, 200, answer.text);
    return { etag: answer.headers.get("etag"), text: answer.text };
  };
  const old = await page();
  await crowd(w, { target: id, kind: "like", size: 1000 });
  await counting.foldCounts(w.work);
  assert.deepEqual(await page(), old, "the same tag and the same bytes, read anew");

  const cards = [id, channel, ...episodes];
  const address = counts(await fresh(t), cards);
  const guest = await w.call(`GET ${address}`);
  const member = await w.call(`GET ${address}`, await w.person());
  assert.equal(guest.text, member.text);
  const tag = guest.headers.get("etag") ?? "";
  assert.equal(member.headers.get("etag"), tag);
  assert.match(guest.headers.get("cache-control") ?? "", /^public, max-age=\d+, s-maxage=\d+/u);
  assert.deepEqual(
    items(guest.body).map((card) => at(card, "id")),
    cards,
    "all fifty, in the order asked",
  );
  const none = { views: 0, saves: 0, follows: 0, shares: 0, comments: 0 };
  assert.deepEqual(items(guest.body)[0], { id, likes: 1000, ...none });
  assert.doesNotMatch(guest.text, /dislike/iu);
  assert.ok(guest.text.length < 10_000, `${guest.text.length} bytes`);
  const again = await fetch(address, { headers: { "if-none-match": tag } });
  assert.equal(again.status, 304);
  assert.equal((await w.call(`GET ${address},${id}`)).status, 400, "51 are too many");
});
