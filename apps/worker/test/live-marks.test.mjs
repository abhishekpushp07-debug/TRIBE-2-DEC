// VD-913.10: a release, a changed rule, an alert and a new episode of a big channel, each made the way it is made in life, stand on
// the time line of the page.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { liveLab, look, onDuty } from "../../../db/test/live-lab.ts";
import { ops, rowsOf } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";
import { releaseDue } from "../dist/src/release.js";

const lab = await liveLab("live_marks");
const { db, call, close } = lab;
after(close);
const staff = await onDuty(lab, "admin");
const marks = async () =>
  rowsOf((await look(lab, staff)).body.marks).map(({ kind, what, who }) => ({ kind, what, who }));

/** Episode 7 of a drama is due, and its channel has so many followers. @param {number} followers */
async function episodeDue(followers) {
  const d = await db.drama(6, 7);
  await db.admin(
    "insert into app.target_counts (target_id, metric, n) values ($1, 'follows', $2)",
    [d.channel, followers],
  );
  const sql = "update app.episodes set state = 'scheduled', release_at = now() where id = $1";
  await db.as(d.owner, sql, [d.episodes[6]]);
}

test("one of each kind stands on the line at once, with who and what", async () => {
  const [began] = await db.admin("select now()::text as at");
  await ops(db, "mark", "release", "--what", "Android 1.4.2", "--by", "operator-1");
  const rules = { scope: "community", en: "new rules", hi: "नियम" };
  assert.equal((await call("POST /staff/rules", rules, staff)).status, 201);
  await db.report((await db.drama()).id, "intimate_image");
  await shift(db, 6 / 1440).round(); // nobody took the case for five minutes
  await episodeDue(12_000);
  assert.equal(await releaseDue(db.workers, "test-worker"), 1);
  const [name] = await db.admin("select name from app.staff_members where account_id = $1", [
    staff.id,
  ]);
  assert.deepEqual(await marks(), [
    { kind: "release", what: "Android 1.4.2", who: "operator-1" },
    { kind: "setting", what: "rules.publish", who: name?.name },
    { kind: "alert", what: "case unowned", who: "worker" },
    { kind: "episode", what: "T · 7", who: "Test" },
  ]);
  const [late] = await db.admin(
    "select count(*)::int as n from app.live_marks where at not between $1 and $1::timestamptz + interval '60 seconds'",
    [began?.at],
  );
  assert.equal(late?.n, 0, "all four within a minute of the first");
});

test("a small channel's episode, a second try of the same release round and a word the table refuses leave no mark", async () => {
  await ops(db, "mark", "setting", "--what", "WATCHER_URL at the host", "--by", "operator-1");
  const before = await marks();
  assert.equal(before.at(-1)?.what, "WATCHER_URL at the host");
  await episodeDue(9_999);
  assert.equal(await releaseDue(db.workers, "test-worker"), 1);
  assert.equal(await releaseDue(db.workers, "test-worker"), 0);
  await assert.rejects(ops(db, "mark", "party", "--what", "x", "--by", "operator-1"));
  await assert.rejects(ops(db, "mark", "release", "--what", "x"), "nobody signed it");
  assert.deepEqual(await marks(), before);
});
