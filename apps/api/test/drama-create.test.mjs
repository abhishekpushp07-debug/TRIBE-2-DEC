// VD-109, VD-110, VD-112 (plan 07): a drama's details: made, edited under a revision, listed and deleted by its owner alone.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, draft, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("dramas", startApi);
after(close);

const DRAMAS = "/api/v1/dramas";
/** @typedef {import("../../../db/test/drama-api.ts").Call} Call */
/** Every route on one drama, with a body it would accept. @param {string} id @returns {Record<string, Call>} */
const routes = (id) => ({
  [`GET ${DRAMAS}/${id}`]: {},
  [`PATCH ${DRAMAS}/${id}`]: { match: 1, body: { title: "Mine" } },
  [`DELETE ${DRAMAS}/${id}`]: { match: 1 },
  [`GET ${DRAMAS}/${id}/episodes`]: {},
  [`POST ${DRAMAS}/${id}/episodes`]: { key: key(), body: { episodes: [{}] } },
  [`POST ${DRAMAS}/${id}/episodes/rename`]: {
    key: key(),
    body: { episodes: [{ id, title: "x" }] },
  },
  [`POST ${DRAMAS}/${id}/episodes/order`]: { key: key(), body: { ids: [id, randomUUID()] } },
  [`PATCH ${DRAMAS}/${id}/episodes/${id}`]: { match: 1, body: { title: "x" } },
  [`POST ${DRAMAS}/${id}/release`]: { key: key() },
  [`POST ${DRAMAS}/${id}/schedule`]: { key: key(), body: { release_at: null } },
  [`POST ${DRAMAS}/${id}/hide`]: { key: key() },
  [`POST ${DRAMAS}/${id}/show`]: { key: key() },
  [`POST ${DRAMAS}/${id}/episodes/release`]: { key: key(), body: { from: 1 } },
  [`POST ${DRAMAS}/${id}/episodes/schedule`]: { key: key(), body: { from: 1, release_at: null } },
  [`POST ${DRAMAS}/${id}/episodes/hide`]: { key: key(), body: { from: 1 } },
  [`POST ${DRAMAS}/${id}/episodes/show`]: { key: key(), body: { from: 1 } },
});

test("VD-109 a draft is made once for one key, with the caller as its owner", async () => {
  const { account: as } = await creator(s, call);
  const send = { as, key: key(), body: { title: "  Rang  ", language: "hi" } };
  const [one, two] = await Promise.all([
    call(`POST ${DRAMAS}`, send),
    call(`POST ${DRAMAS}`, send),
  ]);
  assert.deepEqual([one.status, two.status], [201, 201]);
  assert.equal(one.text, two.text);
  assert.deepEqual([one.body.title, one.body.state, one.body.revision], ["Rang", "draft", 1]);
  const rows = await s.seed("select owner_id as id from app.dramas where owner_id = $1", [as.id]);
  assert.equal(only(rows).id, as.id);
  const other = await call(`POST ${DRAMAS}`, { ...send, body: { title: "B", language: "hi" } });
  assert.deepEqual([other.status, other.body.code], [409, "IDEMPOTENCY_CONFLICT"]);
});

test("VD-109 no channel, a bad detail or an owner in the body makes no drama", async () => {
  const lone = await s.account();
  const good = { title: "Rang", language: "hi" };
  const none = await call(`POST ${DRAMAS}`, { as: lone, key: key(), body: good });
  assert.deepEqual([none.status, none.body.code], [409, "CHANNEL_REQUIRED"]);
  const { account: as } = await creator(s, call);
  for (const [path, extra] of Object.entries({
    title: { title: " " },
    language: { language: "xx" },
    genres: { genres: ["family", "family"] },
    rating: { rating: "A" },
    "descriptors.0": { descriptors: ["nudity"] },
    free_episodes: { free_episodes: 4 },
    "(root)": { owner_id: lone.id },
  })) {
    const refused = await call(`POST ${DRAMAS}`, { as, key: key(), body: { ...good, ...extra } });
    assert.deepEqual([refused.status, refused.body.code], [400, "VALIDATION_FAILED"], path);
    assert.deepEqual(
      refused.body.issues.map((issue) => issue.path),
      [path],
    );
  }
  const keyless = await call(`POST ${DRAMAS}`, { as, body: good });
  assert.deepEqual([keyless.status, keyless.body.code], [400, "IDEMPOTENCY_KEY_REQUIRED"]);
  assert.equal((await s.seed("select from app.dramas where owner_id = $1", [as.id])).length, 0);
});

test("VD-109 an edit needs the revision last read; two at once have one winner", async () => {
  const { account: as } = await creator(s, call);
  const { id } = await draft(call, as);
  const route = `PATCH ${DRAMAS}/${id}`;
  const none = await call(route, { as, body: { title: "X" } });
  assert.deepEqual([none.status, none.body.code], [428, "PRECONDITION_REQUIRED"]);
  const both = await Promise.all(
    ["A", "B"].map((title) => call(route, { as, match: 1, body: { title } })),
  );
  assert.deepEqual(both.map((a) => a.status).toSorted(), [200, 412]);
  const now = await call(`GET ${DRAMAS}/${id}`, { as });
  assert.equal(now.body.revision, 2);
  assert.equal(now.body.title, both.find((a) => a.status === 200)?.body.title);
  const fewer = await call(route, { as, match: 2, body: { free_episodes: 4 } });
  assert.deepEqual([fewer.status, fewer.body.code], [400, "VALIDATION_FAILED"]);
  const all = { synopsis: "", genres: ["crime"], rating: "UA16", descriptors: ["violence"] };
  const whole = await call(route, {
    as,
    match: 2,
    body: { ...all, ai_made: true, free_episodes: 7, completed: true, language: "ta" },
  });
  assert.equal(whole.status, 200, whole.text);
  for (const [name, value] of Object.entries({ ...all, ai_made: true, completed: true }))
    assert.deepEqual(Object.entries(whole.body).find(([member]) => member === name)?.[1], value);
});

test("VD-109 a second account finds nothing on any route, released or not; no session and an ended one are refused", async () => {
  const [{ account: as }, stranger, ended] = [
    await creator(s, call),
    await creator(s, call),
    await creator(s, call),
  ];
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [
    ended.account.id,
  ]);
  const { id } = await draft(call, as, 1);
  for (const release of [false, true]) {
    if (release)
      assert.equal((await call(`POST ${DRAMAS}/${id}/release`, { as, key: key() })).status, 200);
    for (const [route, send] of Object.entries(routes(id))) {
      const other = await call(route, { ...send, as: stranger.account });
      assert.deepEqual([other.status, other.body.code], [404, "NOT_FOUND"], route);
      assert.equal((await call(route, send)).body.code, "NOT_AUTHENTICATED", route);
      const gone = await call(route, { ...send, as: ended.account });
      assert.equal(gone.body.code, "SESSION_EXPIRED", route);
    }
  }
  const rows = await s.seed("select title as code, state from app.dramas where id = $1", [id]);
  assert.deepEqual(rows, [{ code: "Rang", state: "published" }]);
});

test("VD-109 the owner's list pages by 30, newest first, and holds only the owner's", async () => {
  const [{ account: as }, other] = [await creator(s, call), await creator(s, call)];
  await draft(call, other.account);
  await s.seed(
    `insert into app.dramas (channel_id, owner_id, title, language)
     select c.id, c.owner_id, 'D' || n, 'hi' from app.channels c, generate_series(1, 61) n where c.owner_id = $1`,
    [as.id],
  );
  const pages = [];
  /** @type {string | null} */
  let next = "";
  while (next !== null) {
    const page = await call(`GET /api/v1/me/dramas${next && `?after=${next}`}`, { as });
    pages.push(page);
    next = page.body.next;
  }
  assert.deepEqual(
    pages.map((page) => page.body.dramas.length),
    [30, 30, 1],
  );
  const ids = pages.flatMap((page) => page.body.dramas.map((d) => d.id));
  assert.deepEqual(ids, ids.toSorted().toReversed());
  assert.equal(new Set(ids).size, 61);
  assert.equal((await call("GET /api/v1/me/dramas")).status, 401);
  assert.equal((await call("GET /api/v1/me/dramas?after=x", { as })).status, 400);
});

test("VD-109 a drama that never went out can be deleted with its files; a released one cannot", async () => {
  const { account: as } = await creator(s, call);
  const { id } = await draft(call, as, 6);
  await s.ready(id);
  assert.equal((await call(`DELETE ${DRAMAS}/${id}`, { as })).status, 428);
  assert.equal((await call(`DELETE ${DRAMAS}/${id}`, { as, match: 9 })).status, 412);
  const gone = await call(`DELETE ${DRAMAS}/${id}`, { as, match: 1 });
  assert.deepEqual([gone.status, gone.text], [200, '{"deleted":true}']);
  for (const table of ["episodes", "media_assets"])
    assert.equal((await s.seed(`select from app.${table} where drama_id = $1`, [id])).length, 0);
  const events = await s.seed("select topic as code from app.outbox_events where subject_id = $1", [
    id,
  ]);
  assert.deepEqual(events, [{ code: "drama.deleted" }], "the worker clears the stored files");
  const out = await draft(call, as);
  await call(`POST ${DRAMAS}/${out.id}/release`, { as, key: key() });
  const kept = await call(`DELETE ${DRAMAS}/${out.id}`, { as, match: 2 });
  assert.deepEqual([kept.status, kept.body.code], [409, "MOVE_REFUSED"]);
});

test("VD-106 a suspended channel makes and edits nothing", async () => {
  const { account: as, channel } = await creator(s, call);
  const { id } = await draft(call, as);
  await s.asWorker("update app.channels set state = 'suspended' where id = $1", [channel.id]);
  const body = { title: "Rang", language: "hi" };
  for (const refused of [
    await call(`POST ${DRAMAS}`, { as, key: key(), body }),
    await call(`PATCH ${DRAMAS}/${id}`, { as, match: 1, body: { title: "X" } }),
  ])
    assert.deepEqual([refused.status, refused.body.code], [403, "REMOVED_BY_PLATFORM"]);
});
