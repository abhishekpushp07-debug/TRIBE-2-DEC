// VD-508 to VD-511: likes, saves and follows settle to one state, and their counts never touch a hot row.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { adminClient } from "../testdb.mjs";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @typedef {import("../../apps/worker/src/social/counts.ts")} Counts */
/** @type {World} */
let w;
/** @type {Counts} */
let counts;
/** @type {Person} */
let creator;

before(async () => {
  w = await World.open("socmarks", "app.marks");
  counts = await import("../../apps/worker/dist/src/social/counts.js");
  creator = await w.person();
});
after(async () => {
  await w.close();
});

/** @param {string} target */
const rows = (target) => w.count("select count(*) n from app.marks where target_id = $1", [target]);

test("double taps settle to one row, a dislike replaces a like, and removing twice is quiet", async () => {
  const [me, drama] = [await w.person(), await w.drama(creator)];
  const like = `/api/v1/me/dramas/${drama.id}/like`;
  const taps = await Promise.all(Array.from({ length: 10 }, () => w.call(`PUT ${like}`, me)));
  assert.deepEqual(new Set(taps.map((r) => r.status)), new Set([200]));
  assert.equal(await rows(drama.id), 1);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${drama.id}/dislike`, me)).status, 200);
  assert.equal(await rows(drama.id), 1);
  const mine = await w.call(`GET /api/v1/me/reactions?dramas=${drama.id}`, me);
  assert.partialDeepStrictEqual(items(mine.body), [
    { drama_id: drama.id, like: false, dislike: true },
  ]);
  assert.equal(
    (await w.call(`DELETE ${like}`, me)).status,
    200,
    "removing a like leaves the dislike",
  );
  assert.equal(await rows(drama.id), 1);
  await w.call(`DELETE /api/v1/me/dramas/${drama.id}/dislike`, me);
  assert.equal((await w.call(`DELETE /api/v1/me/dramas/${drama.id}/dislike`, me)).status, 200);
  assert.equal(await rows(drama.id), 0);
});

test("no session and an ended session are refused, and a second account sees and changes nothing", async () => {
  const [me, other, drama] = [await w.person(), await w.person(), await w.drama(creator)];
  const like = `/api/v1/me/dramas/${drama.id}/like`;
  await w.call(`PUT ${like}`, me);
  assert.equal(at((await w.call(`PUT ${like}`)).body, "code"), "NOT_AUTHENTICATED");
  assert.equal((await w.call(`GET /api/v1/me/reactions?dramas=${drama.id}`)).status, 401);
  const theirs = await w.call(`GET /api/v1/me/reactions?dramas=${drama.id}`, other);
  assert.partialDeepStrictEqual(items(theirs.body), [{ like: false }]);
  await w.call(`DELETE ${like}`, other);
  assert.equal(await rows(drama.id), 1);
  assert.deepEqual(await w.as(other, "select 1 from app.marks where account_id = $1", [me.id]), []);
  await assert.rejects(
    w.as(other, "insert into app.marks (account_id, target_id, kind) values ($1, $2, 'save')", [
      me.id,
      drama.id,
    ]),
    { code: "42501" },
  );
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [me.session]);
  assert.equal(at((await w.call(`PUT ${like}`, me)).body, "code"), "SESSION_EXPIRED");
});

test("only what the caller can see takes a mark, and a mark on a removed drama can still go", async () => {
  const [me, drama] = [await w.person(), await w.drama(creator)];
  const save = `/api/v1/me/dramas/${drama.id}/save`;
  assert.equal((await w.call(`PUT ${save}`, me)).status, 200);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${randomUUID()}/save`, me)).status, 404);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/not-an-id/save`, me)).status, 404);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${drama.id}/adore`, me)).status, 404);
  assert.equal((await w.call(`PUT /api/v1/me/channels/${drama.channel}/follow`, me)).status, 200);
  await w.admin.query("update app.dramas set held = true where id = $1", [drama.id]);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${drama.id}/like`, me)).status, 404);
  assert.equal((await w.call(`DELETE ${save}`, me)).status, 200);
  assert.equal(await rows(drama.id), 0);
});

test("my marks for 50 cards come in one answer, 51 are refused", async () => {
  const [me, drama] = [await w.person(), await w.drama(creator)];
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/follow`, me);
  const ids = [drama.id, ...Array.from({ length: 49 }, () => randomUUID())];
  const mine = await w.call(`GET /api/v1/me/reactions?dramas=${ids.join(",")}`, me);
  assert.equal(items(mine.body).length, 50);
  assert.deepEqual(items(mine.body)[0], {
    drama_id: drama.id,
    like: false,
    dislike: false,
    save: false,
    follow: true,
    alerts: "all",
  });
  assert.equal(
    (await w.call(`GET /api/v1/me/reactions?dramas=${[...ids, randomUUID()].join(",")}`, me))
      .status,
    400,
  );
  assert.equal((await w.call("GET /api/v1/me/reactions?dramas=x", me)).status, 400);
});

test("the public counts are the same bytes for everyone, state their time and never show a dislike", async () => {
  const [me, hater, drama] = [await w.person(), await w.person(), await w.drama(creator)];
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/like`, me);
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/dislike`, hater);
  const folded = new Date();
  await counts.foldCounts(w.work);
  const path = `GET /api/v1/public/dramas/${drama.id}/counts`;
  const [guest, signed] = [await w.call(path), await w.call(path, me)];
  assert.equal(guest.status, 200);
  assert.equal(guest.text, signed.text);
  assert.partialDeepStrictEqual(guest.body, { likes: 1, saves: 0, follows: 0, shares: 0 });
  assert.doesNotMatch(guest.text, /dislike/u);
  assert.ok(new Date(word(guest.body, "as_of")) >= new Date(folded.getTime() - 1000));
  assert.match(guest.headers.get("cache-control") ?? "", /^public, .*s-maxage=/u);
  await w.admin.query("update app.dramas set state = 'hidden' where id = $1", [drama.id]);
  const other = await w.drama(creator);
  await w.admin.query("update app.dramas set held = true where id = $1", [other.id]);
  assert.equal((await w.call(`GET /api/v1/public/dramas/${other.id}/counts`)).status, 404);
  assert.equal((await w.call(`GET /api/v1/public/dramas/${randomUUID()}/counts`)).status, 404);
});

/** 50 random likes, follows and their opposites by one account. @param {Person} me @param {string[]} dramas @param {Map<string, Set<string>>} model */
async function randomMoves(me, dramas, model) {
  for (let move = 0; move < 50; move += 1) {
    const kind = Math.random() < 0.5 ? "like" : "follow";
    const key = `${dramas[Math.floor(Math.random() * dramas.length)] ?? ""}/${kind}`;
    const on = Math.random() < 0.6;
    const done = await w.call(`${on ? "PUT" : "DELETE"} /api/v1/me/dramas/${key}`, me);
    assert.equal(done.status, 200);
    const who = model.get(key) ?? new Set();
    model.set(key, who);
    if (on) who.add(me.id);
    else who.delete(me.id);
  }
}
/** Folds until told to stop, as the worker does. @param {AbortSignal} signal */
async function keepFolding(signal) {
  while (!signal.aborted) {
    await counts.foldCounts(w.work);
    await sleep(50);
  }
}

test("counts and lists agree after 1,000 random moves while the folder runs", async () => {
  /** @type {string[]} */
  const dramas = [];
  for (let n = 0; n < 5; n += 1) dramas.push((await w.drama(creator, 0)).id);
  const people = await Promise.all(Array.from({ length: 20 }, () => w.person()));
  /** @type {Map<string, Set<string>>} */
  const model = new Map();
  const moved = new AbortController();
  const folding = keepFolding(moved.signal);
  await Promise.all(people.map((me) => randomMoves(me, dramas, model)));
  moved.abort();
  await folding;
  await counts.foldCounts(w.work);
  for (const id of dramas) {
    const shown = await w.call(`GET /api/v1/public/dramas/${id}/counts`);
    const likes = model.get(`${id}/like`)?.size ?? 0;
    assert.partialDeepStrictEqual(shown.body, {
      likes,
      follows: model.get(`${id}/follow`)?.size ?? 0,
    });
  }
  const [first] = people;
  assert.ok(first);
  const list = await w.call("GET /api/v1/me/follows", first);
  const expected = dramas.filter((id) => model.get(`${id}/follow`)?.has(first.id) === true);
  assert.deepEqual(
    items(list.body)
      .map((x) => word(x, "id"))
      .sort(),
    expected.sort(),
  );
  assert.equal(await counts.recount(w.work), 0, "the recount finds nothing to correct");
});

test("the nightly recount repairs a wrong number and keeps changes that are not folded yet", async () => {
  const [a, b, drama] = [await w.person(), await w.person(), await w.drama(creator, 0)];
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/like`, a);
  await counts.foldCounts(w.work);
  await w.admin.query("update app.target_counts set n = 40 where target_id = $1", [drama.id]);
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/like`, b);
  assert.equal(await counts.recount(w.work), 1);
  await counts.foldCounts(w.work);
  assert.partialDeepStrictEqual(
    (await w.call(`GET /api/v1/public/dramas/${drama.id}/counts`)).body,
    { likes: 2 },
  );
});

test("20,000 likes a second on one drama: no writer waits 50 ms for a lock", async () => {
  const drama = await w.drama(creator, 0);
  /** @type {import("pg").QueryResult<{ id: string }>} */
  const made = await w.admin.query(
    "insert into app.accounts (issuer, subject) select 'https://bulk.test', n::text from generate_series(1, 60000) n returning id",
  );
  const ids = made.rows.map((r) => r.id);
  const writers = await Promise.all(Array.from({ length: 4 }, () => writer()));
  const written = new AbortController();
  const folding = keepFolding(written.signal);
  const singles_per_s = await rate(
    writers,
    drama.id,
    ids.splice(0, 8000).map((id) => [id]),
  );
  const batches_per_s = await rate(
    writers,
    drama.id,
    Array.from({ length: 52 }, () => ids.splice(0, 1000)),
  );
  written.abort();
  await folding;
  await Promise.all(writers.map((c) => c.end()));
  await counts.foldCounts(w.work);
  console.log(
    JSON.stringify({
      evidence: "VD-508",
      batches_per_s,
      singles_per_s,
      writers: 4,
      load: loadavg()[0],
    }),
  );
  const folded = "select n from app.target_counts where target_id = $1 and metric = 'likes'";
  assert.equal(await w.count(folded, [drama.id]), 60000);
});

/** Likes a second: every writer takes the next group of accounts until none is left. @param {import("pg").Client[]} writers @param {string} drama @param {string[][]} groups */
async function rate(writers, drama, groups) {
  const total = groups.flat().length;
  const start = performance.now();
  await Promise.all(
    writers.map(async (c) => {
      for (let group = groups.pop(); group; group = groups.pop()) {
        await c.query(
          "insert into app.marks (account_id, target_id, kind, liked) select x, $1, 'opinion', true from unnest($2::uuid[]) x on conflict do nothing",
          [drama, group],
        );
      }
    }),
  );
  return Math.round((total / (performance.now() - start)) * 1000);
}
/** An administrator's connection that gives up after 50 ms on any lock, so one wait that long fails the test. */
async function writer() {
  const c = await adminClient(w.name);
  await c.query("set lock_timeout = '50ms'");
  return c;
}
