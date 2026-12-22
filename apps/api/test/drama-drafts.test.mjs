// VD-109 (plan 07): a draft: made once however often the phone asks, saved without losing the other screen's work, unknown to
// everybody but its creator, and listed with five hundred others.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, draft, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

/** Uploads and playback are switched on; no question of these tests gets as far as a store or an edge. */
const AWAY = {
  STORE_ENDPOINT: "http://127.0.0.1:9",
  STORE_REGION: "test",
  STORE_BUCKET: "test",
  STORE_KEY_ID: "test",
  STORE_SECRET: "test",
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "http://127.0.0.1:9",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};
const { s, call, close } = await openApi("drafts", (env) => startApi({ ...env, ...AWAY }));
after(close);

const DRAMAS = "/api/v1/dramas";
/** @typedef {import("../../../db/test/drama-api.ts").Call} Call */
/** @typedef {import("../../../db/test/drama-api.ts").Answer} Answer */
/** @param {string} owner */
const count = async (owner) =>
  (await s.seed("select from app.dramas where owner_id = $1", [owner])).length;

test("VD-109.01 without title and language one 400 names both and no row is made", async () => {
  const { account: as } = await creator(s, call);
  const { status, body } = await call(`POST ${DRAMAS}`, { as, key: key(), body: {} });
  assert.deepEqual([status, body.code], [400, "VALIDATION_FAILED"]);
  assert.deepEqual(body.issues.map((issue) => issue.path).toSorted(), ["language", "title"]);
  assert.equal(await count(as.id), 0);
});

test("VD-109.01 one key and one body five times at once make one drama; another body under the key is a conflict", async () => {
  const { account: as } = await creator(s, call);
  const send = { as, key: key(), body: { title: "Rang", language: "hi" } };
  const five = await Promise.all(Array.from({ length: 5 }, () => call(`POST ${DRAMAS}`, send)));
  assert.deepEqual(
    five.map((a) => a.status),
    [201, 201, 201, 201, 201],
  );
  assert.equal(new Set(five.map((a) => a.body.id)).size, 1);
  assert.equal(await count(as.id), 1);
  const other = await call(`POST ${DRAMAS}`, { ...send, body: { title: "B", language: "hi" } });
  assert.deepEqual([other.status, other.body.code], [409, "IDEMPOTENCY_CONFLICT"]);
  assert.equal(await count(as.id), 1);
});

test("VD-109.02 a save from an old screen gets the newer drama back, and the revision rises by one", async () => {
  const { account: as } = await creator(s, call);
  const { id } = await draft(call, as);
  const route = `${DRAMAS}/${id}`;
  const blind = await call(`PATCH ${route}`, { as, body: { title: "X" } });
  assert.deepEqual([blind.status, blind.body.code], [428, "PRECONDITION_REQUIRED"]);
  const both = await Promise.all(
    ["A", "B"].map((title) => call(`PATCH ${route}`, { as, match: 1, body: { title } })),
  );
  const won = only(both.filter(({ status }) => status === 200)).body;
  const lost = only(both.filter(({ status }) => status === 412)).body;
  assert.equal(lost.code, "REVISION_CHANGED");
  assert.equal(won.revision, 2);
  assert.deepEqual(lost.current, won, "the newer version, member for member");
  assert.deepEqual((await call(`GET ${route}`, { as })).body, won);
  const late = await call(`DELETE ${route}`, { as, match: 1 });
  assert.deepEqual([late.status, late.body.current], [412, won]);
});

/** The creator's routes on one drama, each with a body it would accept. @param {string} id @returns {Record<string, Call>} */
const own = (id) => ({
  [`GET ${DRAMAS}/${id}`]: {},
  [`PATCH ${DRAMAS}/${id}`]: { match: 1, body: { title: "Mine" } },
  [`DELETE ${DRAMAS}/${id}`]: { match: 1 },
  [`GET ${DRAMAS}/${id}/episodes`]: {},
  [`POST ${DRAMAS}/${id}/episodes`]: { key: "same-key-1", body: { episodes: [{}] } },
  [`POST ${DRAMAS}/${id}/release`]: { key: "same-key-2" },
  [`POST ${DRAMAS}/${id}/schedule`]: { key: "same-key-3", body: { release_at: null } },
  [`POST ${DRAMAS}/${id}/hide`]: { key: "same-key-4" },
  [`POST ${DRAMAS}/${id}/show`]: { key: "same-key-5" },
  [`POST ${DRAMAS}/${id}/episodes/release`]: { key: "same-key-6", body: { from: 1 } },
  [`GET ${DRAMAS}/${id}/access`]: {},
  [`GET ${DRAMAS}/${id}/names`]: {},
  [`GET ${DRAMAS}/${id}/rights`]: {},
  [`POST ${DRAMAS}/${id}/uploads`]: {
    key: "same-key-7",
    body: { files: [{ kind: "trailer", type: "video/mp4", bytes: 9 }] },
  },
});
/** The routes that a guest may call, or that take a drama of anybody. @param {string} id @returns {Record<string, Call>} */
const open = (id) => ({
  [`GET /api/v1/public/dramas/${id}`]: {},
  [`GET /api/v1/public/dramas/${id}/episodes`]: {},
  [`GET /api/v1/public/dramas/${id}/next`]: {},
  [`GET /api/v1/public/dramas/${id}/related`]: {},
  [`POST ${DRAMAS}/${id}/pass`]: { body: {} },
  [`POST ${DRAMAS}/${id}/pass/renew`]: { body: {} },
  [`PUT /api/v1/me/dramas/${id}/save`]: {},
  [`PUT /api/v1/me/hides/dramas/${id}`]: {},
});
/** Everything of an answer but the second it was made in. @param {Answer} answer */
function told({ status, headers, text }) {
  const named = [...headers].filter(([name]) => name !== "date");
  return JSON.stringify({ status, headers: Object.fromEntries(named), text });
}

/** Ten drafts of one creator, each with an episode. */
async function tenDrafts() {
  const { account } = await creator(s, call);
  const made = [];
  for (let n = 0; n < 10; n += 1) made.push((await draft(call, account, 1)).id);
  return { account, drafts: made };
}

test("VD-109.03 ten drafts on every route: a stranger, a guest and an ended phone hear what they hear of an id nobody has", async () => {
  const [{ drafts }, stranger, ended] = [
    await tenDrafts(),
    await creator(s, call),
    await creator(s, call),
  ];
  const end = "update app.sessions set revoked_at = now() where account_id = $1";
  await s.seed(end, [ended.account.id]);
  const [nobody, trace] = [randomUUID(), randomUUID()];
  /** @type {[Call["as"], string][]} */
  const callers = [
    [stranger.account, "404 NOT_FOUND"],
    [undefined, "401 NOT_AUTHENTICATED"],
    [ended.account, "401 SESSION_EXPIRED"],
  ];
  for (const [as, says] of callers) {
    /** Every answer about this drama. @param {string} id */
    const hear = (id) =>
      Promise.all(
        Object.entries({ ...own(id), ...open(id) }).map(([route, send]) =>
          call(route, { ...send, as, trace }),
        ),
      );
    const known = await hear(nobody);
    assert.ok(Object.keys(own(nobody)).length >= 12);
    for (const { status, body } of known.slice(0, Object.keys(own(nobody)).length))
      assert.equal(`${status} ${body.code}`, says);
    for (const id of drafts) assert.deepEqual((await hear(id)).map(told), known.map(told));
  }
  const same = "select from app.dramas where id = any ($1) and revision = 1 and state = 'draft'";
  assert.equal((await s.seed(same, [drafts])).length, 10, "nobody changed one");
});

test("VD-109.03 by SQL as the API's login a stranger reads no row of ten drafts, and their creator reads them all", async () => {
  const [{ account, drafts }, stranger] = [await tenDrafts(), await s.account()];
  for (const from of ["dramas where id", "episodes where drama_id"]) {
    const sql = `select from app.${from} = any ($1)`;
    assert.equal((await s.as(stranger, sql, [drafts])).length, 0, from);
    assert.equal((await s.as(null, sql, [drafts])).length, 0, from);
    assert.equal((await s.as(account, sql, [drafts])).length, 10, from);
  }
});

test("VD-109.05 a draft that is held, has a held episode or is kept by law is not deleted, and no file of it is cleared", async () => {
  const { account: as } = await creator(s, call);
  const staff = await s.account();
  /** @type {Record<string, [string, unknown[]]>} */
  const holds = {
    "the drama is held": ["update app.dramas set held = true where id = $1", []],
    "an episode is held": ["update app.episodes set held = true where drama_id = $1", []],
    "a legal hold names it": [
      `insert into app.legal_holds (target_kind, target_id, reason, review_on, set_by)
       values ('drama', $1, 'a court asks', current_date, $2)`,
      [staff.id],
    ],
  };
  for (const [name, [hold, values]] of Object.entries(holds)) {
    const { id } = await draft(call, as, 1);
    await s.ready(id);
    await s.seed(hold, [id, ...values]);
    const kept = await call(`DELETE ${DRAMAS}/${id}`, { as, match: 1 });
    assert.deepEqual([kept.status, kept.body.code], [409, "MOVE_REFUSED"], name);
    for (const [table, column] of /** @type {const} */ ([
      ["dramas", "id"],
      ["episodes", "drama_id"],
      ["media_assets", "drama_id"],
    ])) {
      const rows = await s.seed(`select from app.${table} where ${column} = $1`, [id]);
      assert.equal(rows.length, 1, `${name}: ${table}`);
    }
    const told = "select from app.outbox_events where topic = 'drama.deleted' and subject_id = $1";
    assert.equal((await s.seed(told, [id])).length, 0, name);
  }
});

/** Reads the whole list; `between` works after every page but the last. @param {Call["as"]} as @param {(page: number) => Promise<unknown>} between */
async function walk(as, between) {
  const seen = [];
  /** @type {string | null} */
  let next = "";
  for (let page = 1; next !== null; page += 1) {
    const { status, body } = await call(`GET /api/v1/me/dramas${next && `?after=${next}`}`, { as });
    assert.equal(status, 200);
    seen.push(...body.dramas);
    next = body.next;
    if (next !== null) await between(page);
  }
  return seen;
}

test("VD-109.07 500 dramas in pages of 30 while two are edited: no gap, no repeat, the newest first; a second account has none", async () => {
  const [{ account: as }, other] = [await creator(s, call), await creator(s, call)];
  const made = await s.seed(
    `insert into app.dramas (channel_id, owner_id, title, language)
     select c.id, c.owner_id, 'D' || n, 'hi' from app.channels c, generate_series(1, 500) n where c.owner_id = $1 returning id`,
    [as.id],
  );
  const all = made.map(({ id }) => id);
  let edits = 0;
  const seen = await walk(as, async (page) => {
    for (const id of [all[3], all[496]]) {
      const send = { as, match: page, body: { title: `Edited ${page}` } };
      assert.equal((await call(`PATCH ${DRAMAS}/${String(id)}`, send)).status, 200);
      edits += 1;
    }
  });
  assert.equal(edits, 32, "17 pages, two edits between any two");
  assert.deepEqual(
    seen.map(({ id }) => id),
    all.toReversed(),
  );
  assert.deepEqual(new Set(seen.map(({ state }) => state)), new Set(["draft"]));
  const empty = await call("GET /api/v1/me/dramas", { as: other.account });
  assert.equal(empty.text, '{"dramas":[],"next":null}');
});
