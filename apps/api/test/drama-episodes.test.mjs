// VD-111, VD-113, VD-114 (plan 07): episode slots: one number over the whole drama, frozen by the first release.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, draft, key, openApi, slots } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("episodes", startApi);
after(close);

/** A drama with `count` slots. @param {number} count */
async function drama(count) {
  const { account: as } = await creator(s, call);
  const { id } = await draft(call, as, count);
  const base = `/api/v1/dramas/${id}/episodes`;
  const list = async () => (await call(`GET ${base}`, { as })).body.episodes;
  return { as, id, base, list };
}
/** @param {{ number: number }[]} episodes */
const numbers = (episodes) => episodes.map((e) => e.number);

test("VD-111 twenty parallel inserts get twenty different numbers", async () => {
  const { as, base, list } = await drama(0);
  const answers = await Promise.all(
    Array.from({ length: 20 }, () =>
      call(`POST ${base}`, { as, key: key(), body: { episodes: [{}] } }),
    ),
  );
  assert.deepEqual(new Set(answers.map((a) => a.status)), new Set([201]));
  assert.deepEqual(
    numbers(await list()),
    Array.from({ length: 20 }, (_, i) => i + 1),
  );
});

test("VD-111 a slot takes the lowest free number, or the one it asks for; season is only a label", async () => {
  const { as, base, list } = await drama(0);
  const first = {
    episodes: [
      { number: 2, title: "Two" },
      { number: 4, season: 2 },
    ],
  };
  assert.equal((await call(`POST ${base}`, { as, key: key(), body: first })).status, 201);
  const more = { episodes: [{ title: "a" }, { title: "b", season: 2 }, { title: "c" }] };
  const added = await call(`POST ${base}`, { as, key: key(), body: more });
  assert.deepEqual(
    added.body.episodes.map((e) => [e.number, e.title]),
    [
      [1, "a"],
      [2, "Two"],
      [3, "b"],
      [4, ""],
      [5, "c"],
    ],
  );
  const taken = await call(`POST ${base}`, {
    as,
    key: key(),
    body: { episodes: [{}, { number: 4 }] },
  });
  assert.deepEqual([taken.status, taken.body.code], [409, "EPISODE_NUMBER_TAKEN"]);
  assert.equal((await list()).length, 5, "all or nothing");
});

test("VD-114 a hundred slots in one call; the same key makes no more; 101, and a 501st slot, are refused", async () => {
  const { as, base, list } = await drama(0);
  const hundred = Array.from({ length: 100 }, (_, i) => ({ title: `E${i + 1}` }));
  const send = { as, key: key(), body: { episodes: hundred } };
  const [one, two] = [await call(`POST ${base}`, send), await call(`POST ${base}`, send)];
  assert.deepEqual([one.status, two.status], [201, 201]);
  assert.equal(one.text, two.text);
  assert.equal((await list()).length, 100);
  const over = await call(`POST ${base}`, { as, key: key(), body: { episodes: [...hundred, {}] } });
  assert.deepEqual([over.status, over.body.code], [400, "VALIDATION_FAILED"]);
  await slots(call, as, [base.split("/")[4] ?? "", 400]);
  const full = await call(`POST ${base}`, { as, key: key(), body: { episodes: [{}] } });
  assert.deepEqual([full.status, full.body.code], [409, "EPISODES_FULL"]);
});

test("VD-111.02 after 1 to 7 comes 8, 5 is taken, and what goes past 500 is refused with the limit in words", async () => {
  const { as, id, base, list } = await drama(7);
  /** @param {object[]} episodes */
  const add = (...episodes) => call(`POST ${base}`, { as, key: key(), body: { episodes } });
  const eighth = await add({ title: "Next" });
  assert.deepEqual([eighth.status, eighth.body.episodes[7]?.number], [201, 8]);
  assert.equal(eighth.body.episodes[7]?.title, "Next");
  const taken = await add({ number: 5 });
  assert.deepEqual([taken.status, taken.body.code], [409, "EPISODE_NUMBER_TAKEN"]);
  await slots(call, as, [id, 472]);
  /** @param {number} left */
  const limit = (left) => ({
    code: "EPISODES_FULL",
    title: "A drama holds 500 episodes at most",
    issues: [{ path: "episodes", code: "maximum", maximum: 500, left }],
  });
  const many = await add(...Array.from({ length: 21 }, () => ({})));
  assert.equal(many.status, 409, many.text);
  assert.partialDeepStrictEqual(many.body, limit(20));
  assert.equal((await list()).length, 480, "all or nothing");
  await slots(call, as, [id, 20]);
  const last = await add({});
  assert.equal(last.status, 409, last.text);
  assert.partialDeepStrictEqual(last.body, limit(0));
  const beyond = await add({ number: 501 });
  assert.deepEqual([beyond.status, beyond.body.code], [400, "VALIDATION_FAILED"]);
});

test("VD-114 many slots are renamed in one call, all or none", async () => {
  const [{ as, base, list }, other] = [await drama(100), await drama(1)];
  const rename = (await list()).map((e) => ({ id: e.id, title: `Part ${e.number}`, season: 2 }));
  const done = await call(`POST ${base}/rename`, { as, key: key(), body: { episodes: rename } });
  assert.equal(done.status, 200, done.text);
  assert.deepEqual(
    new Set(done.body.episodes.map((e) => e.title === `Part ${e.number}`)),
    new Set([true]),
  );
  const foreign = only(await other.list()).id;
  const body = {
    episodes: [
      { id: rename[0]?.id, title: "New" },
      { id: foreign, title: "Stolen" },
    ],
  };
  const mixed = await call(`POST ${base}/rename`, { as, key: key(), body });
  assert.deepEqual([mixed.status, mixed.body.code], [404, "NOT_FOUND"]);
  assert.equal((await list())[0]?.title, "Part 1");
  assert.equal(only(await other.list()).title, "");
});

test("VD-113 drafts change places in one call; a released episode keeps its number", async () => {
  const { as, id, base, list } = await drama(7);
  await s.ready(id);
  const [e1, e2, e3, , , , e7] = (await list()).map((e) => e.id);
  /** @param {(string | undefined)[]} ids */
  const order = (...ids) => call(`POST ${base}/order`, { as, key: key(), body: { ids } });
  const swapped = await order(e7, e3, e1);
  assert.equal(swapped.status, 200, swapped.text);
  const places = swapped.body.episodes.map((e) => [e.number, e.id]);
  assert.deepEqual(places.slice(0, 3), [
    [1, e7],
    [2, e2],
    [3, e3],
  ]);
  assert.deepEqual(places[6], [7, e1], "the three share out 1, 3 and 7 in the order given");
  await call(`POST ${base}/release`, { as, key: key(), body: { from: 2 } });
  const before = await list();
  const frozen = await order(e2, e3);
  assert.deepEqual([frozen.status, frozen.body.code], [409, "EPISODE_NUMBER_FROZEN"]);
  assert.deepEqual(await list(), before);
  const single = await call(`PATCH ${base}/${String(e2)}`, { as, match: 2, body: { number: 9 } });
  assert.deepEqual([single.status, single.body.code], [409, "EPISODE_NUMBER_FROZEN"]);
  assert.equal((await order(e3, e3)).status, 400);
  assert.equal((await order(e3, as.id)).status, 404);
});

test("VD-113 one episode is edited under its own revision", async () => {
  const { as, base, list } = await drama(2);
  const id = (await list())[0]?.id ?? "";
  const route = `PATCH ${base}/${id}`;
  assert.equal((await call(route, { as, body: { title: "One" } })).status, 428);
  const done = await call(route, { as, match: 1, body: { title: "One", number: 8, season: 2 } });
  assert.deepEqual(
    [done.status, done.body.title, done.body.number, done.body.revision],
    [200, "One", 8, 2],
  );
  assert.equal((await call(route, { as, match: 1, body: { title: "Late" } })).status, 412);
  const taken = await call(route, { as, match: 2, body: { number: 2 } });
  assert.deepEqual([taken.status, taken.body.code], [409, "EPISODE_NUMBER_TAKEN"]);
});
