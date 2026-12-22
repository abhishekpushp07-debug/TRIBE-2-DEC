// VD-716.08, VD-716.09 at the edge: a rating that a person raises, a drama that belongs above UA16, and one that lost its rating.
import assert from "node:assert/strict";
import { test } from "node:test";
import { admin, ask, atEnd, boot, clone, newAccount } from "../../../db/test/drama-lab.ts";
import { read, rowOf, rowsOf, wait, worker } from "../../../db/test/drama-lab.ts";
import { edgeEnv, get, openDouble, putFiles, store } from "../../../db/test/edge-lab.ts";
import { creator, edgeHandlers, engine, openPurge } from "../../../db/test/purge-lab.ts";
import { refusedAfter, seed } from "../../../db/test/purge-lab.ts";
import { decide, shift, TEST_KEY } from "../../../db/test/child-kit.ts";
import { caller, lab, rowsOf as rowsIn } from "../../../db/test/safety-kit.ts";
import { buildFeed } from "../dist/src/feed/build.js";

const env = await edgeEnv("cloudfront");
await openDouble(env);
const api = await boot({ ...env, SAFETY_KEY: TEST_KEY });
const db = await lab("ageedge", clone);
atEnd(() => db.close());
const call = caller(api.url);
const purging = () => engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));

const COVER = `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
  values ($1, $2, 'cover', 1, '{x}', gen_random_uuid()::text, 'ready', repeat('c', 64), replace(gen_random_uuid()::text, '-', ''), repeat('d', 64), '{}') returning id`;
const LISTED = `update app.dramas set title = $2, cover_id = $3, listed = true, rating = 'UA13', descriptors = '{violence}' where id = $1`;
const HANDLE = `insert into app.handles (handle, channel_id)
  select 'ageedge', id from app.channels where owner_id = $1 on conflict do nothing`;
/** A listed drama for 13 and older with its files. @param {string} title @param {number} [released] */
async function film(title, released = 6) {
  const x = await seed({ released });
  await admin.query(HANDLE, [creator.id]);
  await putFiles(x);
  for (const e of x.episodes)
    await store.putJson(`p/${String(x.id)}/${String(e.package)}/strip-01.jpg`, "strip");
  const cover = await rowOf(COVER, [creator.id, x.id]);
  await admin.query(LISTED, [x.id, title, cover.id]);
  return x;
}
/** @param {any} x */
const next = async (x) =>
  read(await ask(api, `GET /api/v1/public/dramas/${String(x.id)}/next?after=0`));
/** What a pass opens for this caller. @param {any} x @param {object} [more] */
const pass = (x, more) => ask(api, `POST /api/v1/dramas/${String(x.id)}/pass`, more);
const ticketOf = async (body = {}, more = {}) =>
  String((await read(await ask(api, "POST /api/v1/viewer/ticket", { ...more, body }))).ticket);

/** The notices about this drama that its creator reads. @param {any} x */
async function told(x) {
  const { items } = (await call("GET /me/notices", null, creator)).body;
  return rowsIn(items).filter((n) => n.targetId === x.id);
}
/** A hundred phones that go through the five free episodes with the addresses they already hold. @param {any[]} episodes */
function hundred(episodes) {
  /** When each phone last started an episode. */
  const started = Array.from({ length: 100 }, () => 0);
  const state = { on: true };
  const phones = started.map(async (_, i) => {
    for (let n = i; state.on; n++) {
      const { play } = episodes[n % 5];
      if ((await get(play, play.file)).status === 200) started[i] = performance.now();
      await wait(400);
    }
  });
  const stop = () => {
    state.on = false;
    return Promise.all(phones);
  };
  return { started, stop };
}

test("twenty people call a rating too low: one case; raised to UA16, a hundred phones without the yes start nothing new within 60 s, one with the yes plays on, and the creator is told", async () => {
  const x = await film("Raised");
  purging();
  const about = { kind: "drama", id: x.id, category: "age_rating", text: "not for a child of 13" };
  for (let i = 0; i < 20; i++)
    assert.equal((await call("POST /public/reports", about, await newAccount())).status, 201);
  const cases = await rowsOf(
    "select state, (select count(*)::int from app.reports r where r.case_id = c.id) as reports from app.cases c where target_id = $1",
    [x.id],
  );
  assert.deepEqual(cases, [{ state: "open", reports: 20 }]);

  const { started, stop } = hundred((await next(x)).episodes);
  await wait(1200);
  assert.ok(
    started.every((at) => at > 0),
    "all of them play",
  );
  const raise = { rating: "UA16", descriptors: ["violence"] };
  const rate = `POST /staff/dramas/${String(x.id)}/rating`;
  assert.equal((await call(rate, raise, await db.staff("reviewer"))).status, 200);
  const raised = performance.now();
  const quiet = () => started.every((at) => performance.now() - at > 3000);
  await refusedAfter(() => Promise.resolve(quiet()));
  await stop();
  assert.ok(started.every((at) => at - raised < 60_000));

  const { age_step, episodes } = await next(x);
  assert.deepEqual(
    [age_step, episodes.map((/** @type {any} */ e) => e.play)],
    [true, Array(5).fill(null)],
  );
  const open = await read(await pass(x, { ticket: await ticketOf({ age_confirmed: true }) }));
  assert.equal((await get(open.passes[0], "master.m3u8")).status, 200);
  assert.deepEqual(
    (await told(x)).map((n) => [n.kind, n.detail]),
    [["rated", "UA16"]],
  );
});

/** Whether a guest gets anything of this drama, at each kind of address it has. @param {any} x */
async function doors(x) {
  const [first] = (await next(x)).episodes;
  const link =
    "insert into app.share_codes (code, drama_id) values (app.share_code(), $1) returning code";
  const { code } = await rowOf(link, [x.id]);
  /** @param {string} path */
  const names = async (path) =>
    (await (await ask(api, `GET /api/v1/public/${path}`)).text()).includes(String(x.id));
  /** @param {string} file */
  const plays = async (file) => (await get(first.play, file)).status === 200;
  /** @type {[string, () => Promise<boolean>][]} */
  const kinds = [
    [
      "page",
      async () => (await ask(api, `GET /api/v1/public/dramas/${String(x.id)}`)).status === 200,
    ],
    ["playlist", () => plays("master.m3u8")],
    ["segment", () => plays("360/000.m4s")],
    ["captions", () => plays("captions/hi.vtt")],
    ["preview strip", () => plays("strip-01.jpg")],
    ["share page", () => names(`s/${String(code)}`)],
    ["feed card", () => names("feed?language=hi")],
    ["search result", () => names("search?q=Zanzibarstone")],
  ];
  /** The names of those that are open now. */
  return async () => {
    const all = await Promise.all(
      kinds.map(async ([name, isOpen]) => ((await isOpen()) ? name : "")),
    );
    return all.filter((name) => name !== "");
  };
}
test("a drama that belongs above UA16 has no rating to choose: removed, it is gone from its page, files, share link, list and search within 60 s, and the notice names the rule", async () => {
  const x = await film("Zanzibarstone");
  await buildFeed({ pool: worker, worker: "w-feed" }, new Date());
  purging();
  const open = await doors(x);
  assert.equal((await open()).length, 8, (await open()).join());

  const staff = await db.staff("reviewer");
  const adult = { rating: "A", descriptors: [] };
  assert.equal((await call(`POST /staff/dramas/${String(x.id)}/rating`, adult, staff)).status, 400);
  await assert.rejects(db.as(staff.id, "select app.staff_rate($1, 'A', '{}')", [x.id]));
  const { id } = await db.report(String(x.id), "age_rating");
  await decide(db, staff, { id, decision: "remove" });
  await refusedAfter(async () => (await open()).length === 0);
  assert.deepEqual(
    (await told(x)).map((n) => [n.kind, n.rule]),
    [["removed", "age_rating"]],
  );
});

/** Two public dramas whose ratings no code would write: none at all, and A. */
async function forced() {
  const [none, adult] = [await film("Unrated", 7), await film("Rated A", 7)];
  await admin.query(
    "alter table app.dramas drop constraint dramas_details_check, drop constraint dramas_rating_check",
  );
  await admin.query("set session_replication_role = replica");
  const force = "update app.dramas set rating = $2 where id = $1";
  await admin.query(force, [none.id, null]);
  await admin.query(force, [adult.id, "A"]);
  await admin.query("set session_replication_role = origin");
  return [none, adult];
}
/** A guest, a member and somebody with a grant for this drama, each with the yes. @param {any} x */
async function callers(x) {
  const [member, holder] = [await newAccount(), await newAccount()];
  await admin.query(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', gen_random_uuid()::text)",
    [holder.id, x.id],
  );
  const yes = { age_confirmed: true };
  return [
    { ticket: await ticketOf(yes) },
    { who: member, ticket: await ticketOf(yes, { who: member }) },
    { who: holder, ticket: await ticketOf(yes, { who: holder }) },
  ];
}
test("a rating that is missing or A, forced by hand: no play for a guest, a member or a holder of a grant, one alert, and the drama waits for a person", async () => {
  const dramas = await forced();
  for (const x of dramas) {
    const { episodes } = await next(x);
    assert.deepEqual(
      episodes.map((/** @type {any} */ e) => e.play),
      Array(5).fill(null),
    );
    for (const more of await callers(x)) {
      const answer = await pass(x, more);
      assert.deepEqual([answer.status, (await read(answer)).passes], [404, undefined]);
    }
  }
  const { round } = shift(db);
  const alerts = async () => (await round()).filter((l) => l.includes('"drama_unrated"')).sort();
  const lines = dramas.map((x) => JSON.stringify({ msg: "drama_unrated", drama: x.id }));
  assert.deepEqual(await alerts(), lines.sort());
  assert.deepEqual(await alerts(), [], "one alert, not one a minute");
  for (const x of dramas) {
    const [c] = await rowsOf("select category, state from app.cases where target_id = $1", [x.id]);
    assert.deepEqual(c, { category: "age_rating", state: "open" });
    assert.equal((await ask(api, `GET /api/v1/public/dramas/${String(x.id)}`)).status, 410);
  }
});
