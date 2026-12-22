// VD-703.04: one page with every hold that a drama, its episodes and its channel ever had, for staff alone.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { decide, lift } from "../../../db/test/removal-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("holdshistory", { RATE_LIMIT_PER_MIN: "100000" });
after(close);
/** Ten thousand holds of other dramas, half of them lifted. */
const MANY = `with t as (select d.id, d.owner_id from app.dramas d limit 1), c as (select id from app.cases limit 1),
    r as (insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule, case_id)
      select 'episode', gen_random_uuid(), t.owner_id, 'hold', 'match', 'spam', c.id from t, c, generate_series(1, 10000) returning id)
  insert into app.restriction_lifts (restriction_id, why) select id, 'CLEARED' from r where random() < 0.5`;

const RULES = ["violence", "copyright", "spam", "age_rating", "hate", "privacy"];
const WHY = ["REASON_A", "REASON_B", "", "REASON_D", "", "REASON_F"];
/** The first three by a person, the others by a machine; two on each of three episodes. @param {string[]} episodes */
async function holds(episodes) {
  const [reviewer, senior] = [await db.staff("reviewer"), await db.staff("senior")];
  for (const [i, rule] of RULES.entries()) {
    const episode = String(episodes[i % 3]);
    if (i < 3) {
      const c = await db.report(episode, rule, { kind: "episode" });
      assert.equal((await decide(call, [reviewer, c.id])).status, 200);
    } else
      await db.worker("select app.restrict('episode', $1, 'hold', 'match', $2, null)", [
        episode,
        rule,
      ]);
  }
  const mine = "select id from app.restrictions where target_id = any($1) order by created_at, id";
  const ids = (await db.admin(mine, [episodes])).map((r) => r.id);
  for (const i of [3, 0, 5, 1])
    assert.equal((await lift(call, [senior, ids[i]], WHY[i])).status, 200);
  return { reviewer, senior, ids };
}
/** The name that the kit gives a member of staff. @param {{ id: string }} who */
const nameOf = ({ id }) => `t${id.replaceAll("-", "")}`;

test("6 holds on 3 episodes, 4 lifted: order, persons and reasons equal the rows, under 500 ms among 10,000, and the look is logged", async (t) => {
  const [d, other] = [await db.drama(), await db.drama()];
  await db.report(other.id, "spam");
  await db.admin(MANY);
  const { reviewer, senior, ids } = await holds(d.episodes);
  const page = `GET /staff/holds/drama/${d.id}`;
  const times = [];
  for (let i = 0; i < 5; i++) {
    const from = performance.now();
    assert.equal((await call(page, null, reviewer)).status, 200);
    times.push(Math.round(performance.now() - from));
  }
  t.diagnostic(`opened in ${times.join(", ")} ms`);
  assert.ok(Math.max(...times) < 500, `${times.join(", ")} ms`);
  const seen = rowsOf((await call(page, null, reviewer)).body.items);
  assert.deepEqual(
    seen.map((h) => [h.id, h.rule, h.by, h.episode]),
    RULES.map((rule, i) => [ids[i], rule, i < 3 ? nameOf(reviewer) : null, (i % 3) + 1]),
  );
  assert.deepEqual(
    seen.map((h) => [h.why, h.liftedBy, h.liftedAt !== null]),
    WHY.map((why) => [why || null, why ? nameOf(senior) : null, why !== ""]),
  );
  const looks = `select count(*)::int as n from app.staff_log
    where act = 'holds.read' and subject = $1 and staff_id = $2 and not refused`;
  assert.deepEqual(await db.admin(looks, [d.id, reviewer.id]), [{ n: 6 }]);
  const channel = await call(`GET /staff/holds/channel/${d.channel}`, null, reviewer);
  assert.equal(rowsOf(channel.body.items).length, 6, "the channel's page holds the same rows");
});

test("the page of holds is for staff, and a case about a child names itself to its own staff only", async () => {
  const [d, reviewer] = [await db.drama(), await db.staff("reviewer")];
  const page = `GET /staff/holds/drama/${d.id}`;
  assert.equal((await call(page)).status, 401);
  assert.equal((await call(page, null, await db.person())).status, 404, "no such page");
  assert.equal((await call(page, null, await db.staff("admin"))).status, 403);
  const nothing = `GET /staff/holds/drama/${randomUUID()}`;
  assert.equal((await call(nothing, null, reviewer)).status, 404);
  await db.report(d.id, "child_safety");
  const [hidden] = rowsOf((await call(page, null, reviewer)).body.items);
  assert.deepEqual([hidden?.rule, hidden?.sealed, hidden?.caseId], ["safety_review", true, null]);
  const [plain] = rowsOf((await call(page, null, await db.staff("child_safety"))).body.items);
  assert.deepEqual([plain?.rule, typeof plain?.caseId], ["child_safety", "string"]);
});

test("each try to bring a held file in again stands on the case of the first hold, for whoever may read it", async () => {
  const [d, other, reviewer] = [await db.drama(), await db.drama(), await db.staff("reviewer")];
  const [hold] = await db.worker(
    "select app.restrict('episode', $1, 'hold', 'match', 'violence', null) as id",
    [d.episodes[0]],
  );
  const files =
    "select id from app.media_assets where drama_id = $1 and episode_id is not null order by id limit 2";
  for (const { id } of await db.admin(files, [other.id]))
    assert.deepEqual(await db.worker("select app.note_try($1, $2) as reason", [id, hold?.id]), [
      { reason: "HELD_VIOLENCE" },
    ]);
  const [c] = await db.admin("select case_id as id from app.restrictions where id = $1", [
    hold?.id,
  ]);
  const page = `GET /staff/cases/${String(c?.id)}`;
  const seen = await call(page, null, reviewer);
  const tries = rowsOf(seen.body.tries);
  assert.deepEqual(
    tries.map((t) => [t.door, t.account, t.drama]),
    [1, 2].map(() => ["replacement", other.owner, other.id]),
  );
  assert.equal((await call(page, null, await db.staff("admin"))).status, 403);
  // A case that turns out to be about a child shows them to its own staff alone.
  await db.report(String(d.episodes[0]), "child_safety", { kind: "episode" });
  assert.equal((await call(page, null, reviewer)).status, 404);
  const child = await call(page, null, await db.staff("child_safety"));
  assert.equal(rowsOf(child.body.tries).length, 2);
});
