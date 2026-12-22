// VD-609.02 (plan 07): the creator picks the drama that the end card shows next, from the own dramas that everyone can see.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { creator, draft, openApi, released } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
const { s, call, close } = await openApi("studio_next", startApi);
after(close);
const { account: as } = await creator(s, call);
/** @param {Account} [who] */
const own = async (who = as) => (await released(s, call, [who, 1])).id;
const drama = await own();
const offers = `GET /api/v1/studio/dramas/${drama}/next`;
/** @param {number} match @param {string | null} next */
const pick = (match, next) =>
  call(`PATCH /api/v1/dramas/${drama}`, { as, match, body: { next_drama_id: next } });

test("VD-609.02 two calls pick the next drama; the drama itself, a draft, an unlisted, a hidden and a foreign one are refused and not offered", async () => {
  const [first, second, unlisted, hidden] = [await own(), await own(), await own(), await own()];
  const { id: unfinished } = await draft(call, as, 1);
  await s.seed("update app.dramas set listed = false where id = $1", [unlisted]);
  await s.seed("update app.dramas set state = 'hidden' where id = $1", [hidden]);
  const stranger = await creator(s, call);
  const foreign = await own(stranger.account);

  const list = await call(offers, { as });
  assert.equal(list.status, 200, list.text);
  assert.deepEqual(
    list.body.dramas.map((one) => one.id),
    [second, first],
    "only what can stand there, newest first",
  );
  assert.equal(list.body.next_drama_id, null);
  const saved = await pick(list.body.revision, first);
  assert.deepEqual([saved.status, saved.body.next_drama_id], [200, first], "the second tap");
  const again = await call(offers, { as });
  assert.deepEqual([again.body.next_drama_id, again.body.revision], [first, saved.body.revision]);

  const refusals = [];
  for (const next of [drama, unfinished, unlisted, hidden, foreign]) {
    const { status, body } = await pick(again.body.revision, next);
    refusals.push([status, body.code, body.code === "MOVE_REFUSED" && body.issues[0]?.code]);
  }
  assert.deepEqual(refusals, [
    [404, "NOT_FOUND", false],
    [409, "MOVE_REFUSED", "draft"],
    [409, "MOVE_REFUSED", "unlisted"],
    [409, "MOVE_REFUSED", "hidden"],
    [404, "NOT_FOUND", false],
  ]);
  const kept = await s.seed("select next_drama_id as id from app.dramas where id = $1", [drama]);
  assert.deepEqual(kept, [{ id: first }], "a refusal changes nothing");
  assert.equal(
    (await pick(again.body.revision, null)).status,
    200,
    "and the pick can be taken back",
  );
});

test("VD-609.02 the list belongs to who may edit the drama, goes on by pages, and a drama away has none", async () => {
  const other = await creator(s, call);
  assert.equal((await call(offers, { as: other.account })).status, 404);
  assert.equal((await call(offers)).status, 401);
  const gone = await s.account();
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [gone.id]);
  assert.equal((await call(offers, { as: gone })).status, 401);
  assert.equal((await call("GET /api/v1/studio/dramas/x/next", { as })).status, 404);

  await s.seed(
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
     select channel_id, owner_id, 'Many', 'hi', '{family}', 'U', false, 'published', now() - n * interval '1 hour'
     from app.dramas, generate_series(1, 70) n where id = $1`,
    [drama],
  );
  const seen = [];
  for (let after = ""; ;) {
    const page = await call(offers + (after && `?after=${after}`), { as });
    assert.equal(page.status, 200, page.text);
    seen.push(...page.body.dramas.map((one) => one.id));
    if (page.body.next === null) break;
    after = page.body.next;
  }
  assert.deepEqual([seen.length, new Set(seen).size], [72, 72], "70 more and the two from before");
  assert.equal((await call(`${offers}?after=x`, { as })).status, 400);
});
