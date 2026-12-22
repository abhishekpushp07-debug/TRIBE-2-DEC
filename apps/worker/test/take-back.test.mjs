// VD-117.14 (plan 07): the platform takes back every grant of a drama it removed, in small steps, by one command.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab, ops, removal } from "../../../db/test/safety-kit.ts";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("takeback");
});
after(() => db.close());

/** Many holders of a drama, each with one grant. @param {string} drama @param {number} count */
const holders = (drama, count) =>
  db.admin(
    `with a as (insert into app.accounts (id) select gen_random_uuid() from generate_series(1, $2::int) returning id)
     insert into app.grants (account_id, drama_id, source, source_key, why) select id, $1, 'promo', gen_random_uuid()::text, 'given' from a`,
    [drama, count],
  );
/** @param {string} drama */
const state = async (drama) => {
  const [row] = await db.admin(
    `select count(*) filter (where revoked_at is null)::int as open, count(*) filter (where revoked_at is not null)::int as back,
       (select count(*)::int from app.grant_events e join app.grants x on x.id = e.grant_id
         where x.drama_id = $1 and e.move = 'taken_back' and e.why = 'drama removed' and e.by_login = 'ops-cli') as lines
     from app.grants where drama_id = $1`,
    [drama],
  );
  return row;
};
/** @param {string} drama */
const takeBack = (drama) =>
  ops(db, "take-back", drama, "--by", "operator-7", "--reason", "decided in case 12");

test("VD-117.14 a removed drama's grants are taken back a hundred at a time, each with its line, and no other grant is touched", async () => {
  const [{ d }, other] = [await removal(db), await db.drama()];
  await holders(d.id, 1050);
  await holders(other.id, 20);
  assert.deepEqual(JSON.parse(await takeBack(d.id)), { takenBack: 1050 });
  assert.deepEqual(await state(d.id), { open: 0, back: 1050, lines: 1050 });
  assert.deepEqual(await state(other.id), { open: 20, back: 0, lines: 0 });
  const steps = await db.admin(
    "select count(*)::int as n from app.grants where drama_id = $1 group by revoked_at order by n desc",
    [d.id],
  );
  assert.deepEqual([steps.length, steps[0]?.n], [11, 100], "each step is a commit of its own");
  assert.deepEqual(JSON.parse(await takeBack(d.id)), { takenBack: 0 }, "again: nothing is left");
  const noted =
    "select actor_ref, subject, detail from app.audit_log where action = 'grants.take_back' order by created_at limit 1";
  assert.deepEqual(await db.admin(noted), [
    { actor_ref: "operator-7", subject: d.id, detail: { reason: "decided in case 12" } },
  ]);
});

test("VD-117.14 a drama that is on show keeps its grants, whoever types its id", async () => {
  const drama = await db.drama();
  await holders(drama.id, 3);
  await assert.rejects(takeBack(drama.id), { code: 1 });
  assert.deepEqual(await state(drama.id), { open: 3, back: 0, lines: 0 });
});
