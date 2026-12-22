// VD-307 and the block list: a hidden, held or replaced episode, and a viewer who is cut off, are refused at the edge within 60 s.
import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, afterEach, before, test } from "node:test";
import pg from "pg";
import * as fixtures from "@tribe/fixtures";
import { TestClock } from "@tribe/policy";
import { adminClient, cloneDb, urls } from "../../../db/testdb.mjs";
import { Outbox } from "../dist/src/outbox.js";

const DOUBLE = new URL("../../../scripts/drama/edge-double.ts", import.meta.url);
const HANDLER = new URL("../dist/src/watch/edge-purge.js", import.meta.url);
const PURGE = new URL("../dist/src/watch/edge.js", import.meta.url);
const SIGN = new URL("../../api/dist/src/drama/playback/edge.js", import.meta.url);
const FILES = ["master.m3u8", "270/init.mp4", "270/000.m4s"];
let d, admin, user, worker, creator, folder;
/** Everything a test opened, closed again whether it passed or not. */
const opened = [];
afterEach(async () => { while (opened.length) await opened.pop()(); });

before(async () => {
  assert.ok(existsSync(DOUBLE), "the edge double exists");
  d = await cloneDb("purge");
  admin = await adminClient(d.name);
  user = new pg.Pool({ connectionString: urls(d.name).app_user, max: 2 });
  worker = new pg.Pool({ connectionString: urls(d.name).app_worker, max: 2 });
  creator = await fixtures.seedAccount(user);
  folder = await mkdtemp(join(tmpdir(), "purge-"));
});
after(async () => {
  await Promise.all([user?.end(), worker?.end(), admin?.end()]);
  await d?.drop();
  if (folder) await rm(folder, { recursive: true });
});

/** One statement as the creator, through the API's own login. */
async function asCreator(sql, args) {
  const c = await user.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true)", [creator.id]);
    await c.query(sql, args);
    await c.query("commit");
  } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
}
const events = async (drama) => (await admin.query("select payload, state, attempts from app.outbox_events where topic = 'edge.purge' and subject_id = $1 order by created_at", [drama])).rows;
const packages = async (drama) => (await admin.query("select m.package from app.episodes e join app.media_assets m on m.id = e.media_id where e.drama_id = $1 order by e.number", [drama])).rows.map((r) => r.package);
const seed = (more = {}) => fixtures.seedDrama(admin, creator.id, { released: 6, ...more });

test("every way out of the public state gives the files a new address and one event, in the same transaction", async () => {
  const ways = [
    ["the creator hides an episode", 1, (x) => asCreator("update app.episodes set state = 'hidden' where id = $1", [x.episodes[0].id])],
    ["the platform holds an episode", 1, (x) => admin.query("update app.episodes set held = true where id = $1", [x.episodes[0].id])],
    ["the platform removes an episode", 1, (x) => admin.query("update app.episodes set state = 'removed' where id = $1", [x.episodes[0].id])],
    ["the file is judged again and blocked", 1, (x) => admin.query("update app.media_assets set state = 'rejected', reason = 'NUDITY' where package = $1", [x.episodes[0].package])],
    ["the creator hides the drama", 6, (x) => asCreator("update app.dramas set state = 'hidden' where id = $1", [x.id])],
    ["the platform holds the drama", 6, (x) => admin.query("update app.dramas set held = true where id = $1", [x.id])],
  ];
  for (const [name, count, leave] of ways) {
    const x = await seed();
    await leave(x);
    const now = await packages(x.id);
    const old = x.episodes.slice(0, count).map((e) => e.package);
    const [event, ...rest] = await events(x.id);
    assert.equal(rest.length, 0, name);
    assert.deepEqual(event.payload.moves, Object.fromEntries(old.map((p, i) => [p, now[i]])), name);
    assert.ok(now.slice(0, count).every((p) => /^[0-9a-f]{32}$/u.test(p) && !old.includes(p)), name);
    assert.deepEqual(now.slice(count), x.episodes.slice(count).map((e) => e.package), name);
  }
});

test("a new package on a released episode deletes the old one; other edits and drafts make no event", async () => {
  const x = await seed({ drafts: 1 });
  const [one] = x.episodes;
  await admin.query("update app.media_assets set package = $2 where package = $1", [one.package, "f".repeat(32)]);
  assert.deepEqual((await events(x.id)).map((e) => e.payload.moves), [{ [one.package]: null }]);
  await asCreator("update app.episodes set title = 'x' where drama_id = $1", [x.id]);
  await asCreator("update app.episodes set season = 2, state = 'hidden' where drama_id = $1 and number = 7", [x.id]);
  await asCreator("update app.dramas set title = 'x', completed = true where id = $1", [x.id]);
  assert.equal((await events(x.id)).length, 1);
  await admin.query("begin");
  await admin.query("update app.dramas set state = 'hidden' where id = $1", [x.id]);
  assert.equal((await events(x.id)).length, 2);
  await admin.query("rollback");
  assert.equal((await events(x.id)).length, 1, "a rolled back hide leaves nothing");
});

test("the API's login cannot move an address, write a purge or touch the block list by hand", async () => {
  const x = await seed();
  for (const [sql, args] of [
    ["update app.media_assets set package = null where drama_id = $1", [x.id]],
    ["select app.reseal($1, null)", [x.id]],
    ["insert into app.outbox_events (topic, op_key) values ('edge.purge', 'edge.purge:by-hand')", []],
    ["insert into app.pass_blocks (viewer_id, case_ref, reason) values ($1, 'C', 'SPITE')", [x.id]],
    ["update app.pass_blocks set until = now()", []],
    ["delete from app.pass_blocks", []],
    ["insert into app.edge_blocks (kind, name, until) values ('drama', $1, now())", [x.id]],
    ["select * from app.edge_blocks", []],
  ]) await assert.rejects(asCreator(sql, args), { code: "42501" }, sql);
});

/** The package store as a folder. */
const store = {
  list: async (prefix) => (await readdir(join(folder, prefix), { recursive: true, withFileTypes: true }).catch(() => []))
    .filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(folder.length + 1)),
  copy: async (from, to) => { await mkdir(dirname(join(folder, to)), { recursive: true }); await cp(join(folder, from), join(folder, to)); },
  remove: (prefix) => rm(join(folder, prefix), { recursive: true, force: true }),
  put: async (key, text) => { await mkdir(dirname(join(folder, key)), { recursive: true }); await writeFile(join(folder, key), text); },
};
const freePort = () => new Promise((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
async function site(supplier) {
  const base = `http://127.0.0.1:${await freePort()}`;
  const pem = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } }).privateKey;
  return { EDGE_SUPPLIER: supplier, EDGE_BASE_URL: base, EDGE_KEY_ID: "K2TESTKEY", EDGE_SIGNING_KEY: supplier === "bunny" ? "a-zone-key-for-tests" : pem,
    EDGE_PURGE_URL: base, EDGE_PURGE_TARGET: "E2TESTZONE", EDGE_PURGE_KEY_ID: "purge-id-for-tests", EDGE_PURGE_SECRET: "purge-secret-for-tests" };
}
async function put(x) {
  for (const e of x.episodes) for (const f of FILES) await store.put(`p/${x.id}/${e.package}/${f}`, f);
}
const ask = async (signed, file) => (await fetch(`${signed.base}${file}${signed.query ? `?${signed.query}` : ""}`)).status;
const hour = () => Math.floor(Date.now() / 1000) + 3600;
/** The real outbox engine, polling as the worker does. */
function engine(handlers) {
  const outbox = new Outbox(worker, { now: () => new Date() }, "w-edge", handlers, { leaseMs: 30_000, batch: 5, maxAttempts: 5, backoffMs: 100 });
  let stopped = false;
  opened.push(() => { stopped = true; return done; });
  const done = (async () => { while (!stopped) { for (const j of await outbox.claim()) await outbox.process(j); await new Promise((r) => setTimeout(r, 100)); } })();
  return async () => { stopped = true; await done; };
}
async function refusedAfter(check) {
  const from = performance.now();
  while (!(await check())) {
    assert.ok(performance.now() - from < 60_000, "refused within 60 s");
    await new Promise((r) => setTimeout(r, 10));
  }
  return Math.round(performance.now() - from);
}

test("commit to refused: a warm playlist and segment stop at both suppliers, and the files wait at the new address", async () => {
  const [{ edgeHandlers }, { openPurge }, { openEdge }, { startEdge }] = await Promise.all([HANDLER, PURGE, SIGN, DOUBLE].map((u) => import(u)));
  for (const supplier of ["cloudfront", "bunny"]) {
    const env = await site(supplier);
    const edge = await startEdge(env, folder);
  opened.push(() => edge.close().catch(() => {}));
    const x = await seed();
    await put(x);
    const signed = openEdge(env)(`p/${x.id}/`, hour());
    const old = FILES.map((f) => `${x.episodes[5].package}/${f}`);
    assert.deepEqual(await Promise.all(old.map((f) => ask(signed, f))), [200, 200, 200], supplier);
    const stop = engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));
    await asCreator("update app.dramas set state = 'hidden' where id = $1", [x.id]);
    const ms = await refusedAfter(async () => (await Promise.all(old.map((f) => ask(signed, f)))).every((s) => s !== 200));
    console.log(JSON.stringify({ evidence: "VD-307", supplier, commit_to_refused_ms: ms }));
    await new Promise((r) => setTimeout(r, 200));
    await stop();
    const now = (await packages(x.id))[5];
    assert.equal(await ask(signed, `${now}/master.m3u8`), 200, "the owner's copy lives on at its new address");
    const [first, second] = (await admin.query("select state, run_after > now() + interval '20 seconds' as later, payload from app.outbox_events where topic = 'edge.purge' and subject_id = $1 order by created_at", [x.id])).rows;
    assert.equal(first.state, "done");
    assert.ok(second.later, "one more sweep follows, for a file that was on its way into the cache");
    assert.ok(Object.values(second.payload.moves).every((to) => to === null));
    await edge.close();
  }
});

test("a purge is retried until it is done, and nothing is lost on the way", async () => {
  const [{ edgeHandlers }, { openPurge }, { startEdge }] = await Promise.all([HANDLER, PURGE, DOUBLE].map((u) => import(u)));
  const env = await site("cloudfront");
  const x = await seed();
  await put(x);
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  await asCreator("update app.episodes set state = 'hidden' where id = $1", [x.episodes[0].id]);
  await admin.query("update app.outbox_events set state = 'done' where topic = 'edge.block'");
  const clock = new TestClock(new Date(Date.now() + 1000));
  const outbox = new Outbox(worker, clock, "w-retry", edgeHandlers({ purge: openPurge(env), store, pool: worker }), { leaseMs: 30_000, batch: 5, maxAttempts: 2, backoffMs: 1000 });
  for (let i = 0; i < 9; i++) {
    const [job] = await outbox.claim();
    assert.ok(job, `attempt ${i + 1}: never more than a minute and a half apart`);
    assert.equal(await outbox.process(job), "retry", "an edge that is down never makes the job dead");
    clock.advance(90_000);
  }
  const edge = await startEdge(env, folder);
  opened.push(() => edge.close().catch(() => {}));
  const [job] = await outbox.claim();
  assert.equal(await outbox.process(job), "done");
  assert.equal(edge.stats.purges, 1);
  await edge.close();
  const [now] = await packages(x.id);
  assert.equal((await store.list(`p/${x.id}/${now}/`)).length, FILES.length);
  assert.equal((await store.list(`p/${x.id}/${x.episodes[0].package}/`)).length, 0);
});

/** An edge with the block list and a running worker, and a pass as the API makes and records it. */
async function blockSite(supplier = "cloudfront") {
  const [{ edgeHandlers }, { openPurge }, { openEdge }, { startEdge }] = await Promise.all([HANDLER, PURGE, SIGN, DOUBLE].map((u) => import(u)));
  const env = await site(supplier);
  const edge = await startEdge(env, folder);
  opened.push(() => edge.close().catch(() => {}));
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  const stop = engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));
  const give = async (who, drama, session = null) => {
    const number = randomBytes(8).toString("hex");
    await admin.query("insert into app.passes (day, number, viewer_id, drama_id, session_id, ends_at) values (current_date, $1, $2, $3, $4, now() + interval '1 hour')", [number, who.id, drama.id, session]);
    return { number, ...openEdge(env)(`p/${drama.id}/`, hour(), number) };
  };
  const free = (drama, at) => openEdge(env)(`p/${drama.id}/${drama.episodes[at].package}/`, hour());
  return { give, free, end: stop };
}
const list = async () => JSON.parse(await readFile(join(folder, "edge/blocked.json"), "utf8"));
const file = (drama) => `${drama.episodes[5].package}/master.m3u8`;

test("one viewer cut off a drama or off everything: those passes stop within 60 s at both suppliers, all others play on", async () => {
  for (const supplier of ["cloudfront", "bunny"]) {
    const s = await blockSite(supplier);
    const [bad, good] = [await fixtures.seedAccount(user), await fixtures.seedAccount(user)];
    const [x, y] = [await seed(), await seed()];
    await put(x);
    await put(y);
    const [badX, badY, goodX] = [await s.give(bad, x), await s.give(bad, y), await s.give(good, x)];
    assert.deepEqual([await ask(badX, file(x)), await ask(badY, file(y)), await ask(goodX, file(x))], [200, 200, 200]);
    const block = (drama) => admin.query("insert into app.pass_blocks (viewer_id, drama_id, case_ref, reason) values ($1, $2, 'CASE-7', 'SHARED_PASS')", [bad.id, drama]);
    await block(x.id);
    const ms = await refusedAfter(async () => (await ask(badX, file(x))) === 403);
    console.log(JSON.stringify({ evidence: "VD-305.09", supplier, commit_to_refused_ms: ms }));
    assert.deepEqual([await ask(badY, file(y)), await ask(goodX, file(x))], [200, 200]);
    assert.ok(!JSON.stringify(await list()).includes(bad.id), "the list holds no account id");
    assert.deepEqual(Object.keys(await list()).filter((k) => k.startsWith("pass:")), [`pass:${badX.number}`]);
    await block(null);
    await refusedAfter(async () => (await ask(badY, file(y))) === 403);
    await admin.query("update app.pass_blocks set until = now() where viewer_id = $1", [bad.id]);
    await refusedAfter(async () => (await ask(badX, file(x))) === 200 && (await ask(badY, file(y))) === 200);
    await s.end();
  }
});

test("a phone signed out from another phone loses its running pass, the other phone keeps its own", async () => {
  const s = await blockSite();
  const who = await fixtures.seedAccount(user);
  const x = await seed();
  await put(x);
  const [a] = (await admin.query("select id from app.sessions where account_id = $1", [who.id])).rows;
  const b = (await admin.query("insert into app.sessions (account_id, generation, token_hash, expires_at) select $1, generation, sha256(uuid_send(gen_random_uuid())), expires_at from app.sessions where id = $2 returning id", [who.id, a.id])).rows[0];
  const [onA, onB] = [await s.give(who, x, a.id), await s.give(who, x, b.id)];
  await admin.query("update app.sessions set revoked_at = now() where id = $1", [b.id]);
  await refusedAfter(async () => (await ask(onB, file(x))) === 403);
  assert.equal(await ask(onA, file(x)), 200);
  await s.end();
});

test("a free episode that goes behind the lock, or a rating raised to UA16, ends the shared address while passes play on", async () => {
  const s = await blockSite();
  const x = await seed({ released: 8 });
  await put(x);
  await admin.query("update app.dramas set free_episodes = 8 where id = $1", [x.id]);
  const holder = await s.give(await fixtures.seedAccount(user), x);
  const [first, seventh] = [s.free(x, 0), s.free(x, 6)];
  const both = async () => [await ask(first, "master.m3u8"), await ask(seventh, "master.m3u8"), await ask(holder, `${x.episodes[6].package}/master.m3u8`)];
  assert.deepEqual(await both(), [200, 200, 200]);
  await admin.query("update app.dramas set free_episodes = 5 where id = $1", [x.id]);
  await refusedAfter(async () => (await ask(seventh, "master.m3u8")) === 403);
  assert.deepEqual(await both(), [200, 403, 200]);
  await admin.query("update app.dramas set rating = 'UA16' where id = $1", [x.id]);
  await refusedAfter(async () => (await ask(first, "master.m3u8")) === 403);
  assert.deepEqual(await both(), [403, 403, 200]);
  await admin.query("update app.dramas set rating = 'U', free_episodes = 8 where id = $1", [x.id]);
  await refusedAfter(async () => (await both()).every((code) => code === 200));
  await s.end();
});

test("a removal holds by the block list alone while the supplier's purge fails, and its line goes when the files are gone", async () => {
  const [{ edgeHandlers }, { openEdge }, { startEdge }] = await Promise.all([HANDLER, SIGN, DOUBLE].map((u) => import(u)));
  const env = await site("cloudfront");
  const edge = await startEdge(env, folder);
  opened.push(() => edge.close().catch(() => {}));
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  let up = false;
  const steps = [];
  const watched = { ...store, put: async (key, text) => { steps.push("block"); await store.put(key, text); }, remove: async (prefix) => { steps.push("close"); await store.remove(prefix); } };
  const purge = () => { steps.push("purge"); return up ? Promise.resolve() : Promise.reject(new Error("supplier down")); };
  const x = await seed();
  await put(x);
  const signed = openEdge(env)(`p/${x.id}/`, hour());
  assert.equal(await ask(signed, file(x)), 200);
  await admin.query("update app.dramas set held = true where id = $1", [x.id]);
  const clock = new TestClock(new Date(Date.now() + 1000));
  const outbox = new Outbox(worker, clock, "w-order", edgeHandlers({ purge, store: watched, pool: worker }), { leaseMs: 30_000, batch: 1, maxAttempts: 5, backoffMs: 1000 });
  const work = async (topic) => { for (let i = 0; i < 5; i++) { const [job] = await outbox.claim(); if (!job) break; const got = await outbox.process(job); if (job.topic === topic) return got; } return null; };
  assert.equal(await work("edge.purge"), "retry");
  assert.deepEqual(steps.slice(steps.indexOf("close") - 1, steps.indexOf("purge") + 1).filter((step, i, all) => step !== all[i - 1]), ["block", "close", "purge"], "never a moment with the store open and the block off");
  await refusedAfter(async () => (await ask(signed, file(x))) === 403);
  assert.ok((await list())[`package:${x.episodes[5].package}`]);
  up = true;
  for (let i = 0; i < 6; i++) { clock.advance(90_000); await work("none"); }
  assert.equal((await list())[`package:${x.episodes[5].package}`], undefined, "the line leaves the list");
  assert.notEqual(await ask(signed, file(x)), 200);
  await edge.close();
});

test("an edge without a package store, or with bad purge settings, never says done", async () => {
  const [{ edgeHandlers }, { openPurge }] = await Promise.all([HANDLER, PURGE].map((u) => import(u)));
  const env = await site("cloudfront");
  assert.equal(openPurge({ ...env, EDGE_SUPPLIER: "" }), null);
  for (const [key, value] of [["EDGE_SUPPLIER", "other"], ["EDGE_PURGE_TARGET", ""], ["EDGE_PURGE_KEY_ID", ""], ["EDGE_PURGE_SECRET", ""]])
    assert.throws(() => openPurge({ ...env, [key]: value }), new RegExp(`Invalid ${key}`, "u"));
  const job = { id: "1", op_key: "edge.purge:1", subject_id: creator.id, payload: { moves: { ["a".repeat(32)]: null } } };
  const handlers = edgeHandlers({ purge: openPurge(env), store: null, pool: worker });
  for (const topic of ["edge.purge", "edge.block"]) await assert.rejects(handlers[topic].remote(job), /package store/u);
});

test("the AWS signature matches the worked example in the AWS documentation", async () => {
  const { signV4 } = await import(PURGE);
  const headers = signV4(
    { method: "GET", url: "https://iam.amazonaws.com/?Action=ListUsers&Version=2010-05-08", type: "application/x-www-form-urlencoded; charset=utf-8", body: "" },
    { id: "AKIDEXAMPLE", secret: ["wJalrXUtnFEMI", "K7MDENG+bPxRfiCYEXAMPLEKEY"].join("/"), region: "us-east-1", service: "iam" },
    new Date("2015-08-30T12:36:00Z"),
  );
  assert.match(headers.authorization, /Signature=5d672d79c15b13162d9279b0855cfba6789a8edb4c82c400e06b5924a6f2b5d7$/u);
});
