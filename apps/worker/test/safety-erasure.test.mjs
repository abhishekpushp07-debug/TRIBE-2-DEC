// VD-719.06 to .08: every table is a task of its own; what fails is tried again and named; what the law keeps goes later.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { lab, owned } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("erasure");
  assert.equal(await db.has("app.erase_tasks"), true, "the erase tasks exist");
});
after(() => db.close());

/** A person with a marker in every place a person can write, and what somebody else has in the same tables. */
async function planted() {
  const [{ d, owner }, other] = [await owned(db), await owned(db)];
  for (const [who, mark] of /** @type {const} */ ([
    [owner, "marker-me"],
    [other.owner, "marker-other"],
  ])) {
    const drama = who === owner ? d.id : other.d.id;
    await db.admin("update app.channels set name = $2, bio = $2 where owner_id = $1", [
      who.id,
      mark,
    ]);
    await db.admin("update app.dramas set title = $2, synopsis = $2 where id = $1", [drama, mark]);
    await db.admin("update app.drama_rights set proof = $2 where drama_id = $1", [drama, mark]);
    await db.admin(
      "insert into app.watch_state (viewer_id, episode_id, position_ms, seq) values ($1, $2, 5, 1)",
      [who.id, d.episodes[0]],
    );
    await db.admin(
      "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', $3)",
      [who.id, d.id, randomUUID()],
    );
    await db.report(d.id, "violence", { who: who.id, text: mark });
  }
  await db.as(owner.id, "select app.delete_account(gen_random_uuid()::text)");
  return { d, owner, other };
}
/** Which tables still hold the text. @param {string} mark */
async function holding(mark) {
  const tables = await db.admin(
    "select relname from pg_class c where relnamespace = 'app'::regnamespace and relkind = 'r' order by 1",
  );
  const found = [];
  for (const { relname } of tables) {
    const rows = await db.admin(
      `select 1 from app.${String(relname)} t where t::text like $1 limit 1`,
      [`%${mark}%`],
    );
    if (rows.length > 0) found.push(relname);
  }
  return found;
}

test("after 14 days only the law's rows are left, after 180 more none; the other person keeps everything", async () => {
  const { d, owner, other } = await planted();
  /** @type {string[]} */
  const removed = [];
  const remove = (/** @type {string} */ prefix) => Promise.resolve(void removed.push(prefix));
  await shift(db, 13).round({ remove });
  assert.ok((await holding("marker-me")).length >= 4);
  await shift(db, 15).round({ remove });
  assert.deepEqual(await holding("marker-me"), ["cases", "reports"]);
  assert.ok(removed.includes(`m/${String(d.episodes[0])}`));
  assert.deepEqual(
    await db.admin("select state from app.deletions where account_id = $1", [owner.id]),
    [{ state: "done" }],
  );
  const left =
    "select (select count(*) from app.watch_state where viewer_id = $1)::int as w, (select count(*) from app.grants where account_id = $1)::int as g";
  assert.deepEqual(await db.admin(left, [owner.id]), [{ w: 0, g: 0 }]);
  assert.deepEqual(await db.admin(left, [other.owner.id]), [{ w: 1, g: 1 }]);
  assert.equal(
    (await db.admin("select status from app.accounts where id = $1", [owner.id]))[0]?.status,
    "closed",
  );
  await shift(db, 200).round({ remove });
  assert.deepEqual(await holding("marker-me"), []);
  assert.ok((await holding("marker-other")).length >= 4);
});

test("a dead store or a broken table keeps the request open and names it; the rest is done once", async () => {
  const { owner } = await planted();
  const state =
    "select d.state, array_agg(t.relation order by t.relation) filter (where t.done_at is null and t.due_at < now() + interval '16 days') as open from app.deletions d join app.erase_tasks t on t.deletion_id = d.id where d.account_id = $1 group by d.id";
  await db.admin("alter table app.grants rename column account_id to gone");
  const dead = () => Promise.reject(new Error("the store is away"));
  const lines = await shift(db, 15).round({ remove: dead });
  assert.deepEqual(await db.admin(state, [owner.id]), [
    { state: "erasing", open: ["grants", "media_assets"] },
  ]);
  assert.match(lines.join(), /erase_task_failed.*grants/);
  assert.match((await shift(db, 31).round({ remove: dead })).join(), /erase_late/);
  await db.admin("alter table app.grants rename column gone to account_id");
  await Promise.all([1, 2].map(() => shift(db, 15).round({ remove: () => Promise.resolve() })));
  assert.deepEqual(await db.admin(state, [owner.id]), [{ state: "done", open: null }]);
});

test("a legal hold on anything of the person stops the erase until it ends", async () => {
  const { d, owner } = await planted();
  const admin = await db.staff("admin");
  const hold = "select app.legal_hold('drama', $1, 'court 7', current_date + 300) as id";
  const [h] = await db.as(admin.id, hold, [d.id]);
  const lines = await shift(db, 15).round({ remove: () => Promise.resolve() });
  assert.match(lines.join(), /erase_waits_for_hold/);
  assert.ok((await holding("marker-me")).length >= 4);
  await db.as(admin.id, "select app.legal_hold_end($1)", [h?.id]);
  await shift(db, 15).round({ remove: () => Promise.resolve() });
  assert.deepEqual(
    await db.admin("select state from app.deletions where account_id = $1", [owner.id]),
    [{ state: "done" }],
  );
});
