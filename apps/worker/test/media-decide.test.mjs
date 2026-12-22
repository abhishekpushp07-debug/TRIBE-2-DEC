// VD-224 and VD-221: who decides about one exact file, what a person can overrule, and what happens to a live one.
import assert from "node:assert/strict";
import { test } from "node:test";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { doors, finished, one, rows, seed, signedIn } from "../dist/test/media/kit.js";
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
const { admin, api, pool } = await doors(await cloneDb("meddecide"), adminClient);
/** @param {string} who @param {string} sql @param {unknown[]} args */
const as = (who, sql, args) => signedIn(api, who, [sql, args]);
/** @param {Parameters<typeof finished>[1]} [file] */
const converted = (file) => finished(admin, file);
const work = answerOf(pool);
const staff = async () => (await seed(admin)).owner;

test("VD-224 a person decides on the exact file they saw, once, and never on their own", async () => {
  const s = await converted();
  await machine(admin, s, ["review"]);
  assert.equal(await settle(pool, s), "review");
  const person = await staff();
  assert.equal(await decide(pool, s, ["pass", person, OTHER]), "stale");
  assert.equal(await decide(pool, s, ["pass", s.owner]), "self");
  assert.equal((await stand(admin, s)).state, "review");
  const both = await Promise.all([
    decide(pool, s, ["pass", person]),
    decide(pool, s, ["block", await staff()]),
  ]);
  assert.equal(both.filter((answer) => answer === "stale").length, 1, String(both));
  const rowsNow = await rows(
    admin,
    "select from app.safety_verdicts where asset_id = $1 and staff_id is not null",
    [s.asset],
  );
  assert.equal(rowsNow.length, 1);
  const audited = await rows(
    admin,
    "select from app.audit_log where action = 'media.decided' and subject = $1",
    [s.asset],
  );
  assert.equal(audited.length, 1);
  await assert.rejects(decide(pool, s, ["maybe", person]), /verdict/);
});

test("VD-224 pass makes it ready at once, block ends it, and a person outranks the machine", async () => {
  const person = await staff();
  const passed = await converted();
  await machine(admin, passed, ["review"]);
  await settle(pool, passed);
  assert.equal(await decide(pool, passed, ["pass", person]), "ready");
  assert.equal(await live(admin, passed), true);
  await machine(admin, passed, ["block"]);
  assert.equal(
    (await one(admin, "select app.media_verdict($1, $2) as v", [passed.asset, SHA])).v,
    "pass",
  );
  const ended = await converted();
  await settle(pool, ended);
  assert.equal(await decide(pool, ended, ["block", person]), "rejected");
  const { state, reason, package: left } = await stand(admin, ended);
  assert.deepEqual([state, reason, left], ["rejected", "SAFETY_REJECTED", null]);
  assert.equal(await live(admin, ended), false);
  const stray = await one(admin, "select package from app.media_jobs where id = $1", [ended.job]);
  assert.match(String(stray.package), /^[0-9a-f]{32}$/, "the sweep still knows its package");
});

test("VD-224 a pass on a file that was blocked before conversion sends it to conversion", async () => {
  const s = await converted();
  await admin.query(
    "update app.media_assets set package = null, digest = null, manifest = null where id = $1",
    [s.asset],
  );
  await machine(admin, s, ["block"]);
  assert.equal(await settle(pool, s), "review");
  assert.equal((await stand(admin, s)).reason, "SAFETY_BLOCKED");
  assert.equal(await decide(pool, s, ["pass", await staff()]), "queued");
  assert.equal((await stand(admin, s)).generation, 2);
  const jobs = await rows(
    admin,
    "select state from app.media_jobs where asset_id = $1 order by generation",
    [s.asset],
  );
  assert.deepEqual(jobs, [{ state: "done" }, { state: "queued" }]);
});

test("VD-221 a live file found unsafe later is closed in the same moment; a person's pass outranks it", async () => {
  const s = await converted();
  /** @param {string} verdict */
  const judged = (verdict) =>
    work("select app.judge_media($1, $2, $3) as answer", [
      s.asset,
      SHA,
      { verdict, judge: "m", policy: "p", worst: 0.5, frames: [] },
    ]);
  assert.equal(await judged("pass"), "pass");
  assert.equal(await settle(pool, s), "ready");
  assert.equal(await judged("block"), "block");
  assert.deepEqual(
    [(await stand(admin, s)).state, (await stand(admin, s)).reason],
    ["review", "SAFETY_BLOCKED"],
  );
  assert.equal(await decide(pool, s, ["pass", await staff()]), "ready");
  assert.equal(await judged("block"), "pass");
  assert.equal((await stand(admin, s)).state, "ready");
});

test("VD-224 the machine refuses, a person passes, the machine refuses again: still passed, three rows, none changed", async () => {
  const s = await converted();
  const refused = { verdict: "block", judge: "m", policy: "p", worst: 0.95, frames: [] };
  const judge = () => work("select app.judge_media($1, $2, $3) as answer", [s.asset, SHA, refused]);
  const record = () =>
    rows(admin, "select * from app.safety_verdicts where asset_id = $1 order by created_at, id", [
      s.asset,
    ]);
  assert.equal(await judge(), "block");
  assert.equal(await settle(pool, s), "review");
  assert.equal(await decide(pool, s, ["pass", await staff()]), "ready");
  const two = await record();
  assert.equal(await judge(), "pass", "the person's word still counts");
  assert.equal((await stand(admin, s)).state, "ready");
  const three = await record();
  assert.deepEqual([two.length, three.length], [2, 3]);
  assert.deepEqual(three.slice(0, 2), two);
  await assert.rejects(
    work("update app.safety_verdicts set verdict = 'pass' where asset_id = $1", [s.asset]),
    /permission denied/,
    "no code can change one",
  );
});

test("VD-221 without a judge the file waits and says so", async () => {
  const s = await converted();
  await work("select app.judge_media($1, $2, $3) as answer", [
    s.asset,
    SHA,
    { verdict: "review", judge: "away", policy: "p", worst: 0, frames: [] },
  ]);
  assert.equal(await settle(pool, s), "review");
  assert.equal((await stand(admin, s)).reason, "JUDGE_AWAY");
});

test("VD-221 after two refused files in 30 days a person sees every new file of the channel", async () => {
  const first = await converted();
  const files = [first, await converted({ beside: first })];
  for (const s of files) {
    await settle(pool, s);
    await decide(pool, s, ["block", await staff()]);
  }
  const next = await converted({ beside: first });
  await machine(admin, next, ["pass"]);
  assert.equal(await settle(pool, next), "review", "a clean score is not enough");
  await admin.query(
    "update app.media_assets set updated_at = now() - interval '31 days' where id = $1",
    [first.asset],
  );
  assert.equal(await settle(pool, next), "ready", "it ends by itself");
});

test("VD-224 creators can neither decide nor read a verdict", async () => {
  const s = await converted();
  for (const sql of [
    "select app.decide_media($1, repeat('a', 64), 'pass', $1)",
    "select app.settle_media($1)",
    "select verdict from app.safety_verdicts where asset_id = $1",
  ])
    await assert.rejects(as(s.owner, sql, [s.asset]), /permission denied/);
});
