// VD-704.07: nobody alone takes away a big channel, nor more than twenty dramas an hour in one act or in many.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("holdssecond");
});
after(() => db.close());

/** @param {string} channel @param {number} n */
const followers = (channel, n) =>
  db.admin(
    "insert into app.target_counts (target_id, metric, n) values ($1, 'follows', $2) on conflict (target_id, metric) do update set n = excluded.n",
    [channel, n],
  );
/** One removal of a channel by this person: the version it answers, below nothing when it waits, and whether the channel is hidden.
 * @param {string} staff @param {string} channel @param {string} category */
async function remove(staff, channel, category) {
  const c = await db.report(channel, category, { kind: "channel" });
  await db.as(staff, "select app.case_claim($1, $2)", [c.id, c.version]);
  const sql = "select app.case_decide($1, 2, 'remove', false) as version";
  const [answer] = await db.as(staff, sql, [c.id]);
  const [now] = await db.admin("select held from app.channels where id = $1", [channel]);
  return { id: String(c.id), version: Number(answer?.version), held: now?.held };
}

test("a channel with more than 10,000 followers waits for a second senior; urgent cases hide at once", async () => {
  const [one, two] = [await db.staff("senior"), await db.staff("senior")];
  const [big, small, urgent, child] = [
    await db.drama(),
    await db.drama(),
    await db.drama(),
    await db.drama(),
  ];
  await followers(big.channel, 10_001);
  await followers(small.channel, 10_000);
  await followers(urgent.channel, 2_000_000);
  assert.deepEqual((await remove(one.id, small.channel, "spam")).held, true, "10,000 is not more");
  const waits = await remove(one.id, big.channel, "spam");
  assert.deepEqual([waits.version, waits.held], [-3, false]);
  const yes = "select app.case_decide($1, 3, 'remove', false) as version";
  await assert.rejects(db.as(one.id, yes, [waits.id]), { code: "TS004" }, "not twice the same");
  assert.deepEqual(await db.as(two.id, yes, [waits.id]), [{ version: 4 }]);
  assert.deepEqual(
    (await db.admin("select held from app.channels where id = $1", [big.channel]))[0],
    { held: true },
  );
  assert.equal(
    (await remove(one.id, urgent.channel, "impersonation")).held,
    true,
    "a two-hour case",
  );
  await followers(child.channel, 50_000);
  await db.report(child.channel, "child_safety", { kind: "channel" });
  assert.equal(
    (await db.admin("select held from app.channels where id = $1", [child.channel]))[0]?.held,
    true,
    "hidden before anyone looks",
  );
});

test("one channel with 21 dramas waits as the 21st drama of an hour does", async () => {
  const [staff, d] = [await db.staff("senior"), await db.drama()];
  const more = `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
    select $1, $2, 'T', 'hi', '{family}', 'U', false, 'published', now() from generate_series(1, 20)`;
  await db.admin(more, [d.channel, d.owner]);
  assert.deepEqual((await remove(staff.id, d.channel, "spam")).held, false);
  const nineteen = await db.drama();
  await db.admin(more.replace("20)", "18)"), [nineteen.channel, nineteen.owner]);
  assert.equal(
    (await remove(staff.id, nineteen.channel, "spam")).held,
    true,
    "19 dramas in one act",
  );
  assert.equal((await remove(staff.id, (await db.drama()).channel, "spam")).held, true, "the 20th");
  assert.equal(
    (await remove(staff.id, (await db.drama()).channel, "spam")).held,
    false,
    "the 21st",
  );
});
