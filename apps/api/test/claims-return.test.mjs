// VD-709.12: 21 days after the removal, and without an order of a court, everything is as it was before the claim.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { claim, decide, named, playable, states, until } from "../../../db/test/claims-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const { db, call, close } = await served("claimsreturn");
after(close);

// What a claim, its decision and its end write themselves; the files get a new folder name with every takedown (0024).
const OWN =
  `claims claim_targets cases restrictions restriction_lifts notices strikes strike_cases staff_log staff_sessions staff_members
  staff_roles outbox_events departures episodes_gone edge_blocks log_links outside_lines velocity_counts case_alerts media_assets accounts sessions session_epochs`.split(
    /\s+/u,
  );
/** Every row of every other table, so that nothing can move unseen. @returns {Promise<Record<string, unknown>>} */
async function world() {
  const tables = `select c.relname as name from pg_class c where c.relnamespace = 'app'::regnamespace and c.relkind = 'r'
    and not c.relispartition and c.relname <> all ($1) and c.relname not like 'staff_log%' order by 1`;
  /** @type {Record<string, unknown>} */
  const all = {};
  for (const { name } of await db.admin(tables, [OWN])) {
    const rows = `select coalesce(jsonb_agg(to_jsonb(t) - 'updated_at' order by t::text), '[]') as rows from app.${String(name)} t`;
    all[String(name)] = (await db.admin(rows))[0]?.rows;
  }
  return all;
}
/** Two people hold the drama, one of them the episode alone; it has been watched and liked. @param {import("../../../db/test/safety-kit.ts").Drama} d @param {string} id */
async function audience(d, id) {
  const [one, two] = [await db.person(), await db.person()];
  const give = `insert into app.grants (account_id, drama_id, episode_id, source, source_key)
    values ($1, $2, $3, 'promo', gen_random_uuid()::text)`;
  await db.admin(give, [one.id, d.id, null]);
  await db.admin(give, [two.id, d.id, id]);
  for (const [metric, n] of [
    ["likes", 12],
    ["comments", 3],
  ])
    await db.admin("insert into app.target_counts (target_id, metric, n) values ($1, $2, $3)", [
      id,
      metric,
      n,
    ]);
  await db.admin(
    "insert into app.watch_state (viewer_id, episode_id, position_ms, seq) values ($1, $2, 41000, 7)",
    [one.id, id],
  );
  const days =
    "select column_name as name from information_schema.columns where table_schema = 'app' and table_name = 'episode_days' and data_type in ('integer', 'bigint')";
  const counts = (await db.admin(days)).map((c) => String(c.name));
  await db.admin(
    `insert into app.episode_days (episode_id, drama_id, day, ${counts.join(", ")}) values ($1, $2, current_date - 1, ${counts.map((_, i) => 700 + i).join(", ")})`,
    [id, d.id],
  );
}
/** The date in India. @param {Date} at */
const india = (at) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(at);
const MINUTE = 1 / 1440;
/** What his page about his standing and the table say of the strike. @param {import("../../../db/test/safety-kit.ts").Person} owner */
async function strike(owner) {
  const shown = rowsOf((await call("GET /me/standing", null, owner)).body.strikes).length;
  const sql = "select voided_at is not null as ended from app.strikes where account_id = $1";
  return { shown, rows: (await db.admin(sql, [owner.id])).map((s) => s.ended) };
}
/** The day his notice names for the return. @param {import("../../../db/test/safety-kit.ts").Person} owner */
async function dayOfReturn(owner) {
  const { items } = (await call("GET /me/notices", null, owner)).body;
  const notice = rowsOf(items).find((n) => n.kind === "removed");
  return india(new Date(String({ ...Object(notice?.claim) }.returnAt)));
}

test("VD-709.12 day 20 down, day 21 and 22 back: same link, number, watch count and grants, and its strike has ended", async () => {
  const { d, owner } = await owned(db);
  const id = String(d.episodes[2]);
  await named(db, d);
  await audience(d, id);
  const [share] = await db.admin("select code from app.share_codes where episode_id = $1", [id]);
  const link = `GET /public/s/${String(share?.code)}`;
  const [before, page] = [await world(), await call(link)];
  assert.equal(page.status, 200);
  const removedOn = new Date();
  const receipt = await claim(db, [id]);
  await decide(db, id, "remove");
  assert.deepEqual(await strike(owner), { shown: 1, rows: [false] });

  for (const days of [20, 21 - MINUTE]) {
    await shift(db, days).round();
    assert.deepEqual(await playable(db, d), [1, 2, 4, 5, 6], `day ${days}`);
  }
  await until(async () => (await call(link)).body.reason === "legal");

  assert.equal(await dayOfReturn(owner), india(new Date(removedOn.getTime() + 21 * 86_400_000)));
  for (const days of [21 + MINUTE, 22]) {
    await shift(db, days).round();
    assert.deepEqual(await playable(db, d), [1, 2, 3, 4, 5, 6], `day ${days}`);
  }
  assert.deepEqual(await states(db, receipt), ["returned"]);
  await until(async () => (await call(link)).status === 200);
  assert.deepEqual((await call(link)).body, page.body);
  const now = await world();
  for (const [table, rows] of Object.entries(before)) assert.deepEqual(now[table], rows, table);
  assert.deepEqual(await strike(owner), { shown: 0, rows: [true] });
  const lifted =
    "select count(*)::int as n from app.notices where owner_id = $1 and kind = 'lifted'";
  assert.deepEqual(await db.admin(lifted, [owner.id]), [{ n: 1 }], "told once");
});
