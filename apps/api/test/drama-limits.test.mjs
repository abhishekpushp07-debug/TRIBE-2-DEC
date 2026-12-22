// VD-106, VD-110, VD-112, VD-116 (plan 07): how the API says what the database's limits mean, and the later members.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startApi } from "../dist/test/harness.js";
import {
  creator,
  draft,
  key,
  mover,
  openApi,
  released,
  slots,
} from "../../../db/test/drama-api.ts";

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
const { s, call, close } = await openApi("limits", startApi);
after(close);
const { account: as, handle } = await creator(s, call);

/** An edit in the drama's present revision. @param {string} id @param {object} body */
async function edit(id, body) {
  const route = `/api/v1/dramas/${id}`;
  const { revision } = (await call(`GET ${route}`, { as })).body;
  return call(`PATCH ${route}`, { as, match: revision, body });
}

test("VD-106.06 every write of a suspended creator is refused as CHANNEL_SUSPENDED; reading goes on", async () => {
  const { account, channel } = await creator(s, call);
  const { id } = await draft(call, account, 3);
  const list = (await call(`GET /api/v1/dramas/${id}/episodes`, { as: account })).body.episodes;
  await s.asWorker("update app.channels set state = 'suspended' where id = $1", [channel.id]);
  const base = `/api/v1/dramas/${id}`;
  const ids = list.map((e) => e.id);
  const range = { from: 1, to: 3 };
  const later = new Date(Date.now() + 3_600_000).toISOString();
  /** @type {[string, object?][]} */
  const writes = [
    ["PATCH /api/v1/me/channel", { name: "New" }],
    ["POST /api/v1/dramas", { title: "New", language: "hi" }],
    [`PATCH ${base}`, { title: "New" }],
    [`DELETE ${base}`],
    [`POST ${base}/release`],
    [`POST ${base}/schedule`, { release_at: later }],
    [`POST ${base}/hide`],
    [`POST ${base}/show`],
    [`POST ${base}/episodes`, { episodes: [{}] }],
    [`POST ${base}/episodes/rename`, { episodes: [{ id: ids[0], title: "New" }] }],
    [`POST ${base}/episodes/order`, { ids }],
    [`PATCH ${base}/episodes/${String(ids[0])}`, { title: "New" }],
    [`POST ${base}/episodes/release`, range],
    [`POST ${base}/episodes/schedule`, { ...range, release_at: later }],
    [`POST ${base}/episodes/hide`, range],
    [`POST ${base}/episodes/show`, range],
  ];
  for (const [route, body] of writes) {
    const send = route.startsWith("POST") ? { key: key() } : { match: 1 };
    const refused = await call(route, { as: account, ...send, ...(body && { body }) });
    assert.deepEqual([refused.status, refused.body.code], [403, "CHANNEL_SUSPENDED"], route);
  }
  assert.deepEqual((await call(`GET ${base}/episodes`, { as: account })).body.episodes, list);
  const mine = await call("GET /api/v1/me/channel", { as: account });
  assert.deepEqual([mine.status, mine.body.state], [200, "suspended"]);
});

test("VD-112.04 lowering the free number names the lowest one still allowed", async () => {
  const { id } = await draft(call, as, 9);
  assert.equal((await edit(id, { free_episodes: 12 })).status, 200);
  await s.ready(id);
  const move = mover(call, as, id);
  await move("episodes/release", { from: 1, to: 9 });
  const refused = await edit(id, { free_episodes: 5 });
  assert.deepEqual([refused.status, refused.body.code], [409, "EPISODES_STAY_FREE"]);
  assert.deepEqual(refused.body.issues, [{ path: "free_episodes", code: "minimum", minimum: 9 }]);
  assert.equal((await edit(id, { free_episodes: 9 })).body.free_episodes, 9);
});

test("VD-116.01 a release of episode 6 names those of the first five that are missing", async () => {
  const { id } = await draft(call, as, 7);
  await s.ready(id);
  const move = mover(call, as, id);
  for (const range of [{ from: 1, to: 2 }, { from: 5 }]) await move("episodes/release", range);
  const send = { as, key: key(), body: { from: 6, to: 7 } };
  const early = await call(`POST /api/v1/dramas/${id}/episodes/release`, send);
  assert.deepEqual([early.status, early.body.code], [409, "FREE_EPISODES_FIRST"]);
  assert.deepEqual(early.body.issues, [
    { path: "episodes.3", code: "not_released" },
    { path: "episodes.4", code: "not_released" },
  ]);
  await move("episodes/release", { from: 3, to: 4 });
  await move("episodes/release", { from: 6, to: 7 });
});

test("VD-110.06, VD-110.11 after release the answer says which detail is final", async () => {
  const { id } = await released(s, call, [as, 1]);
  assert.equal(
    (await edit(id, { rating: "UA13", descriptors: ["themes"], ai_made: true })).status,
    200,
  );
  for (const { body, path } of [
    { body: { rating: "U" }, path: "rating" },
    { body: { ai_made: false }, path: "ai_made" },
  ]) {
    const refused = await edit(id, body);
    assert.deepEqual([refused.status, refused.body.code], [403, "DECLARATION_FINAL"]);
    assert.deepEqual(refused.body.issues, [{ path, code: "final" }]);
  }
});

test("planned episodes, the list mark and the next drama are set, kept and cleared", async () => {
  const [one, next] = [await released(s, call, [as, 1]), await released(s, call, [as, 1])];
  const stranger = await creator(s, call);
  const foreign = await draft(call, stranger.account);
  const set = await edit(one.id, { planned_episodes: 40, listed: false, next_drama_id: next.id });
  assert.equal(set.status, 200, set.text);
  const members = (/** @type {typeof set} */ answer) => {
    const { planned_episodes, listed, next_drama_id } = answer.body;
    return [planned_episodes, listed, next_drama_id];
  };
  assert.deepEqual(members(set), [40, false, next.id]);
  assert.deepEqual(members(await edit(one.id, { title: "Kept" })), [40, false, next.id]);
  for (const id of [foreign.id, as.id])
    assert.equal((await edit(one.id, { next_drama_id: id })).body.code, "NOT_FOUND");
  const page = (await call(`GET /api/v1/public/channels/${handle}`)).body;
  const shown = page.dramas.map((drama) => drama.id);
  assert.deepEqual([shown.includes(one.id), shown.includes(next.id)], [false, true]);
  assert.equal(page.drama_count, shown.length, "the count leaves unlisted dramas out too");
  const cleared = await edit(one.id, { planned_episodes: null, next_drama_id: null, listed: true });
  assert.deepEqual(members(cleared), [null, true, null]);
});

test("VD-110.05 an episode has a text, a rating and its reasons", async () => {
  const { id } = await draft(call, as);
  await slots(call, as, [id, 1]);
  const base = `/api/v1/dramas/${id}/episodes`;
  const [slot] = (await call(`GET ${base}`, { as })).body.episodes;
  /** @param {object} body */
  const change = (body) => call(`PATCH ${base}/${String(slot?.id)}`, { as, match: 1, body });
  const bare = await change({ rating: "UA16" });
  assert.deepEqual([bare.status, bare.body.code], [409, "DETAILS_MISSING"]);
  assert.equal((await change({ rating: "A" })).status, 400);
  const full = { synopsis: "Meera leaves.", rating: "UA16", descriptors: ["violence", "sex"] };
  const done = await change(full);
  const { synopsis, rating, descriptors } = done.body;
  assert.deepEqual({ synopsis, rating, descriptors }, full);
});
