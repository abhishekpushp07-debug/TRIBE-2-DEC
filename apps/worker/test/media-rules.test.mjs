// The rules of 0023, held by the database itself: the AI label, the verdict on one exact file, and what a drama may show.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { doors, finished, one, seed, signedIn } from "../dist/test/media/kit.js";
import {
  answerOf,
  decide,
  live,
  machine,
  OTHER,
  settle,
  SHA,
  stand,
} from "../dist/test/media/verdicts.js";

await ensureTemplate();
const { admin, api, pool } = await doors(await cloneDb("medrules"), adminClient);
/** @param {string} who @param {string} sql @param {unknown[]} args */
const as = (who, sql, args) => signedIn(api, who, [sql, args]);
/** @param {string} drama @returns {Promise<{ ai_made: boolean }>} */
const label = (drama) => one(admin, "select ai_made from app.dramas where id = $1", [drama]);

/** @param {Parameters<typeof finished>[1]} [file] */
const converted = (file) => finished(admin, file);
const work = answerOf(pool);
const staff = async () => (await seed(admin)).owner;

test("a mark found in a file sets the drama's AI label and the creator cannot take it off", async () => {
  const s = await seed(admin);
  const change = "update app.dramas set ai_made = $2 where id = $1";
  await as(s.owner, change, [s.drama, false]);
  assert.equal((await label(s.drama)).ai_made, false, "without a mark the creator decides");
  await admin.query('update app.media_assets set ai_marks = \'{"ai": "yes"}\' where id = $1', [
    s.asset,
  ]);
  assert.equal((await label(s.drama)).ai_made, true);
  assert.equal(await as(s.owner, change, [s.drama, false]), 1);
  assert.equal((await label(s.drama)).ai_made, true);
  await as(s.owner, change, [s.drama, null]);
  assert.equal((await label(s.drama)).ai_made, true);
  await assert.rejects(
    as(s.owner, "update app.media_assets set ai_marks = null where id = $1", [s.asset]),
    /permission denied/,
  );
});

test("VD-221 no code can make a file ready without a pass on that exact file", async () => {
  const s = await converted();
  const force =
    "update app.media_assets set state = 'ready' where id = $1 returning state as answer";
  await assert.rejects(work(force, [s.asset]), /no pass/);
  await machine(admin, s, ["pass", OTHER]);
  await assert.rejects(work(force, [s.asset]), /no pass/, "a pass on another file");
  assert.equal(await settle(pool, s), "review");
  assert.deepEqual(
    [(await stand(admin, s)).state, (await stand(admin, s)).reason],
    ["review", "SAFETY_REVIEW"],
  );
  const good = await converted();
  await machine(admin, good, ["pass"]);
  assert.equal(await settle(pool, good), "ready");
  assert.equal(await live(admin, good), true, "the episode points at it");
});

test("VD-221 the file is replaced while the old one is judged: its late pass opens nothing", async () => {
  const s = await converted();
  await admin.query(
    "update app.media_assets set generation = 2, sha256 = $2, state = 'processing' where id = $1",
    [s.asset, OTHER],
  );
  const late = { verdict: "pass", judge: "m", policy: "p", worst: 0, frames: [] };
  await work("select app.judge_media($1, $2, $3) as answer", [s.asset, SHA, late]);
  assert.equal(await settle(pool, s), "review");
  assert.equal(await live(admin, s), false);
  await machine(admin, s, ["pass", OTHER]);
  assert.equal(await settle(pool, s), "ready", "a pass on the new bytes counts");
});

test("VD-213 an older file that finishes late never replaces a newer one", async () => {
  const older = await converted();
  const newer = await converted({ beside: older });
  for (const s of [newer, older]) await machine(admin, s, ["pass"]);
  assert.equal(await settle(pool, newer), "ready");
  assert.equal(await settle(pool, older), "superseded");
  assert.equal(await live(admin, newer), true);
  assert.equal(await live(admin, older), false);
});

test("VD-223 a cover in doubt holds the release of the drama; a passed one frees it", async () => {
  const cover = await converted({ kind: "cover" });
  await machine(admin, cover, ["review"]);
  await settle(pool, cover);
  const release = "update app.dramas set state = 'published', published_at = now() where id = $1";
  await assert.rejects(as(cover.owner, release, [cover.drama]), { code: "TR004" });
  assert.equal(await decide(pool, cover, ["pass", await staff()]), "ready");
  assert.equal(await live(admin, cover), true);
  assert.equal(await as(cover.owner, release, [cover.drama]), 1);
  const bare = await seed(admin);
  assert.equal(await as(bare.owner, release, [bare.drama]), 1, "no cover, nothing to hold");
});

test("VD-223 a cover or trailer is a ready file of the right kind of the same drama, whoever writes it", async () => {
  const cover = await converted({ kind: "cover" });
  const film = await converted({ beside: cover });
  await admin.query("update app.episodes set number = 9 where id = $1", [film.episode]);
  const trail = await converted({ kind: "trailer", beside: cover });
  const early = await seed(admin, { kind: "cover", beside: cover });
  await admin.query("update app.media_assets set state = 'uploading' where id = $1", [early.asset]);
  const other = await converted({ kind: "cover" });
  const point = "update app.dramas set cover_id = $2 where id = $1";
  for (const [why, id] of [
    ["not ready", cover.asset],
    ["still uploading", early.asset],
    ["an episode", film.asset],
    ["another drama", other.asset],
  ])
    await assert.rejects(as(cover.owner, point, [cover.drama, id]), /ready file/, why);
  await assert.rejects(admin.query(point, [cover.drama, cover.asset]), { code: "TR004" });
  for (const s of [cover, film, trail, other]) {
    await machine(admin, s, ["pass"]);
    await settle(pool, s);
  }
  await assert.rejects(as(cover.owner, point, [cover.drama, film.asset]), { code: "TR004" });
  await assert.rejects(as(cover.owner, point, [cover.drama, other.asset]));
  const trailer = "update app.dramas set trailer_id = $2 where id = $1";
  for (const wrong of [cover.asset, film.asset])
    await assert.rejects(as(cover.owner, trailer, [cover.drama, wrong]), { code: "TR004" });
  assert.equal(await as(cover.owner, trailer, [cover.drama, null]), 1);
  assert.equal(await as(cover.owner, trailer, [cover.drama, trail.asset]), 1);
  assert.equal(await as(cover.owner, point, [cover.drama, null]), 1);
  assert.equal(await as(cover.owner, point, [cover.drama, cover.asset]), 1);
});

test("VD-202 the owner's own move into the line passes all media rules", async () => {
  const s = await seed(admin);
  await admin.query("delete from app.media_jobs where asset_id = $1", [s.asset]);
  await admin.query("update app.media_assets set state = 'uploading' where id = $1", [s.asset]);
  const move = "update app.media_assets set state = 'queued' where id = $1";
  assert.equal(await as(s.owner, move, [s.asset]), 1);
  const line = "insert into app.media_jobs (asset_id, generation) values ($1, 1)";
  assert.equal(await as(s.owner, line, [s.asset]), 1);
  await assert.rejects(
    as((await seed(admin)).owner, line, [s.asset]),
    /row-level security/,
    "a second account",
  );
  const row = await one(
    admin,
    "select j.kind, j.place, j.owner_id = $2 as own from app.media_jobs j where asset_id = $1",
    [s.asset, s.owner],
  );
  assert.deepEqual(row, { kind: "episode", place: 1, own: true });
});

test("VD-206 the early preview belongs to its creator alone", async () => {
  const s = await converted();
  await admin.query(
    "update app.media_jobs set package = repeat('c', 32), preview = true where id = $1",
    [s.job],
  );
  const see = "select package from app.media_jobs where preview and asset_id = $1";
  assert.equal(await as(s.owner, see, [s.asset]), 1);
  assert.equal(await as((await seed(admin)).owner, see, [s.asset]), 0);
});

test("VD-213 a file that ends while its drama is being removed goes nowhere", async () => {
  const s = await converted();
  await machine(admin, s, ["pass"]);
  await admin.query("begin");
  await admin.query("update app.dramas set state = 'removed' where id = $1", [s.drama]);
  const settled = settle(pool, s);
  await pause(300);
  await admin.query("commit");
  assert.equal(await settled, "ready");
  assert.equal(await live(admin, s), false);
});
