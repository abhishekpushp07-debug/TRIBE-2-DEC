// VD-303.02 and 303.09: who is given a pass, the one word everybody else is told, and what a call costs the database.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  creator,
  dramaA,
  grant,
  pass,
  signed,
  sites,
  stranger,
  tokenEnv,
  viewer,
} from "../../../db/test/play-lab.ts";
import {
  admin,
  ask,
  asWorker,
  boot,
  newAccount,
  newDrama,
  read,
  rowsOf,
} from "../../../db/test/drama-lab.ts";

const { api, env } = sites.cloudfront;
const UNKNOWN = "00000000-0000-4000-8000-000000000000";
/** The package names of these dramas, those before a move as well. @type {Set<string>} */
const names = new Set(dramaA.episodes.map((/** @type {any} */ e) => e.package));
/** @param {any} drama */
const know = async (drama) => {
  const rows = await rowsOf("select package from app.media_assets where drama_id = $1", [drama.id]);
  for (const row of rows) names.add(row.package);
};
/** What a refused caller reads: the status, the word, the reason, and nothing that names a file. @param {Response} r */
async function told(r) {
  const text = await r.text();
  for (const name of names) assert.ok(!text.includes(name), "no package name");
  assert.ok(!/passes|https?:\/\/127|Policy|bcdn/u.test(text), text);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const { code, reason } = JSON.parse(text);
  return [r.status, code, ...(reason === undefined ? [] : [reason])];
}

test("VD-303.02 a live session with a live grant and the owner get a pass; five others get one word each and no address", async () => {
  await grant(viewer, dramaA.id);
  assert.equal((await pass(api, dramaA.id, viewer)).status, 200);
  assert.equal((await pass(api, dramaA.id, creator)).status, 200);
  const ended = await newAccount();
  await grant(ended, dramaA.id);
  await rowsOf("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  const gone = await newDrama(creator.id, { released: 6 });
  await know(gone);
  await grant(viewer, gone.id);
  await rowsOf("update app.dramas set state = 'removed' where id = $1", [gone.id]);
  await know(gone);
  assert.deepEqual(await told(await pass(api, dramaA.id, null)), [401, "NOT_AUTHENTICATED"]);
  assert.deepEqual(await told(await pass(api, dramaA.id, ended)), [401, "SESSION_EXPIRED"]);
  assert.deepEqual(await told(await pass(api, dramaA.id, stranger)), [403, "EPISODE_LOCKED"]);
  assert.deepEqual(await told(await pass(api, UNKNOWN, viewer)), [404, "NOT_FOUND"]);
  assert.deepEqual(await told(await pass(api, gone.id, viewer)), [410, "GONE", "rules"]);
});

test("VD-303.02 a drama that left says why in the word of its public page, to its holder and its creator alike", async () => {
  /** @type {[change: string, word: string, creator: number][]} */
  const ways = [
    ["app.dramas set state = 'hidden' where id = $1", "unavailable", 200],
    ["app.dramas set held = true where id = $1", "unavailable", 410],
    ["app.dramas set state = 'removed' where id = $1", "rules", 410],
    ["app.dramas set state = 'removed', by_law = true where id = $1", "legal", 410],
    [
      "app.channels set state = 'closed' where id = (select channel_id from app.dramas where id = $1)",
      "creator",
      410,
    ],
  ];
  for (const [change, word, own] of ways) {
    const maker = await newAccount();
    const drama = await newDrama(maker.id, { released: 6 });
    await grant(viewer, drama.id);
    await know(drama);
    await asWorker(`update ${change}`, [drama.id]);
    await know(drama);
    const page = await ask(api, `GET /api/v1/public/dramas/${String(drama.id)}`);
    assert.equal((await read(page)).reason, word, change);
    assert.deepEqual(await told(await pass(api, drama.id, viewer)), [410, "GONE", word], change);
    assert.deepEqual(await told(await pass(api, drama.id, stranger)), [410, "GONE", word], change);
    assert.equal((await pass(api, drama.id, maker)).status, own, change);
  }
  const draft = await newDrama(creator.id, { released: 6, state: "hidden" });
  await grant(viewer, draft.id);
  assert.deepEqual(await told(await pass(api, draft.id, viewer)), [404, "NOT_FOUND"], "never out");
});

test("VD-303.02 a guest is told to sign in, whatever drama the address names", async () => {
  const { ticket } = await read(await ask(api, "POST /api/v1/viewer/ticket"));
  const gone = await newDrama(creator.id, { released: 6 });
  await rowsOf("update app.dramas set state = 'removed' where id = $1", [gone.id]);
  for (const id of [dramaA.id, gone.id, UNKNOWN, "x"]) {
    const line = `POST /api/v1/dramas/${String(id)}/pass`;
    assert.deepEqual(await told(await ask(api, line, { ticket })), [401, "NOT_AUTHENTICATED"], id);
    assert.deepEqual(await told(await ask(api, line)), [401, "NOT_AUTHENTICATED"], id);
  }
});

test("VD-303.09 a pass call is one database statement", async () => {
  const own = await boot({ ...env, ...tokenEnv });
  const who = await newAccount();
  await grant(who, dramaA.id);
  const phone = await signed(who);
  await admin.query("create extension if not exists pg_stat_statements");
  await admin.query(
    "select pg_stat_statements_reset(0, oid) from pg_database where datname = current_database()",
  );
  const CALLS = 100;
  for (let i = 0; i < CALLS; i++) assert.equal((await pass(own, dramaA.id, phone)).status, 200);
  const counted = await rowsOf(
    `select query, calls::int from pg_stat_statements s join pg_roles r on r.oid = s.userid
      where r.rolname = 'app_user' and s.dbid = (select oid from pg_database where datname = current_database())
        and toplevel and calls >= $1`,
    [CALLS / 2],
  );
  assert.deepEqual(
    counted.map((/** @type {any} */ row) => row.calls),
    [CALLS],
    counted.map((/** @type {any} */ row) => row.query.slice(0, 60)).join("\n"),
  );
  await own.stop();
});
