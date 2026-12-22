// VD-708: a warning, one week, two weeks, then a person looks at the channel; every strike ends after 90 days.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab, removal } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("strikes");
  assert.equal(await db.has("app.strikes"), true, "the strikes table exists");
});
after(() => db.close());

/** @param {string} owner */
const limit = async (owner) => (await db.as(owner, "select * from app.upload_limit()"))[0];
/** One more released drama of the same channel. @param {import("./safety-kit.ts").Drama} d */
const another = async (d) => {
  const sql = `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
    values ($1, $2, 'T', 'hi', '{family}', 'U', false, 'published', now()) returning id`;
  return { ...d, id: String((await db.admin(sql, [d.channel, d.owner]))[0]?.id) };
};
/** Moves an account's strikes into the past. @param {string} owner @param {number} days */
const age = (owner, days) =>
  db.admin(
    "update app.strikes set created_at = created_at - $2 * interval '1 day', day = day - $2::int, ends_at = ends_at - $2 * interval '1 day', paused_until = paused_until - $2 * interval '1 day' where account_id = $1",
    [owner, days],
  );
/** @param {string} owner */
const perDay = async (owner) => Number((await limit(owner))?.per_day);
/** @param {string} channel */
const ending = (channel) =>
  db.admin("select id, version from app.cases where target_id = $1 and category = 'channel_end'", [
    channel,
  ]);
/** A strike on a new drama: uploads a day, then days of pause. @param {import("./safety-kit.ts").Drama} d */
async function strike(d) {
  await removal(db, { strike: true, drama: await another(d) });
  const now = await limit(d.owner);
  const pause = now?.paused_until instanceof Date ? now.paused_until.getTime() - Date.now() : 0;
  return [now?.per_day, Math.round(pause / 86_400_000)];
}

test("the ladder runs from dates alone, and the third strike within 90 days goes to a person", async () => {
  const d = await db.drama();
  const clean = await perDay(d.owner);
  assert.ok(clean > 0);
  assert.deepEqual(await strike(d), [clean, 0], "a warning costs nothing");
  assert.deepEqual(await strike(d), [0, 7]);
  await age(d.owner, 8);
  const reduced = await perDay(d.owner);
  assert.ok(reduced > 0 && reduced < clean, "fewer uploads while a strike counts");
  assert.deepEqual(await strike(d), [0, 14]);
  await age(d.owner, 83); // the first strike is 91 days old now, the second 83
  assert.deepEqual(await strike(d), [0, 14]);
  assert.deepEqual(await ending(d.channel), [], "only two count");
  await strike(d);
  const [c] = await ending(d.channel);
  const [reviewer, senior] = [await db.staff("reviewer"), await db.staff("senior")];
  const held = async () =>
    (await db.admin("select held from app.channels where id = $1", [d.channel]))[0]?.held;
  assert.equal(await held(), false, "nothing ends by itself");
  await db.as(senior.id, "select app.case_claim($1, $2)", [c?.id, c?.version]);
  const decide = "select app.case_decide($1, 2, 'remove', false)";
  await assert.rejects(db.as(reviewer.id, decide, [c?.id]), { code: "TS004" });
  await db.as(senior.id, decide, [c?.id]);
  assert.equal(await held(), true);
});

test("a third strike 89 or 90 days after the first goes to a person; 91 days after it the ladder starts again at 7 days", async () => {
  for (const [days, pause, cases] of /** @type {const} */ ([
    [89, 14, 1],
    [90 - 1 / 1440, 14, 1], // the last minute of the 90th day
    [91, 7, 0],
  ])) {
    const d = await db.drama();
    for (let i = 0; i < 3; i++) await strike(d); // the warning, then two strikes on one day
    assert.deepEqual(await ending(d.channel), []);
    await age(d.owner, days);
    assert.deepEqual(await strike(d), [0, pause], String(days));
    assert.equal((await ending(d.channel)).length, cases, String(days));
  }
});

test("a pause ends to the second without any job, and takes neither the other strike's pause nor a hold with it", async () => {
  const d = await db.drama();
  const other = await another(d);
  await db.worker("select app.restrict('drama', $1, 'hold', 'match', 'copyright', null)", [
    other.id,
  ]);
  for (let i = 0; i < 3; i++) await strike(d); // one pause of 7 days and one of 14
  /** May the channel upload `seconds` after that day? Read inside one transaction, where the time stands still. @param {number} day @param {number} seconds */
  const open = async (day, seconds) => {
    await db.admin("begin");
    await db.admin(
      "update app.strikes set paused_until = now() + case when paused_until < created_at + interval '10 days' then interval '7 days' else interval '14 days' end - $2 * interval '1 day' - $3 * interval '1 second' where account_id = $1 and paused_until is not null",
      [d.owner, day, seconds],
    );
    const [r] = await db.admin("select per_day > 0 as yes from app.upload_limit_of($1)", [d.owner]);
    await db.admin("rollback");
    return r?.yes;
  };
  assert.deepEqual([await open(7, -1), await open(7, 1)], [false, false], "the other pause holds");
  assert.deepEqual([await open(14, -1), await open(14, 1)], [false, true]);
  await age(d.owner, 15);
  const held = "select held from app.dramas where id = $1";
  assert.deepEqual(await db.admin(held, [other.id]), [{ held: true }]);
});

test("one fault in ten episodes on one day is one strike; deleting them does not lift it; another rule is another strike", async () => {
  const d = await db.drama(11, 11);
  const staff = await db.staff("reviewer");
  /** @param {string} id @param {string} rule */
  const remove = async (id, rule) => {
    const c = await db.report(id, rule, { kind: "episode" });
    await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
    await db.as(staff.id, "select app.case_decide($1, 2, 'remove', true)", [c.id]);
  };
  for (const id of d.episodes.slice(0, 10)) await remove(id, "violence");
  const mine =
    "select s.id, s.ends_at, (select count(*)::int from app.strike_cases c where c.strike_id = s.id) as faults from app.strikes s where voided_at is null order by created_at";
  const before = await db.as(d.owner, mine);
  assert.deepEqual(
    before.map((s) => s.faults),
    [10],
  );
  await db.admin("alter table app.episodes disable trigger user");
  await db.admin("update app.episodes set media_id = null where drama_id = $1", [d.id]);
  await db.admin("delete from app.media_assets where drama_id = $1", [d.id]);
  await db.admin("delete from app.episodes where drama_id = $1 and number < 11", [d.id]);
  await db.admin("alter table app.episodes enable trigger user");
  assert.deepEqual(await db.as(d.owner, mine), before, "the strike and its end stay");
  await remove(String(d.episodes[10]), "hate");
  assert.equal((await db.as(d.owner, mine)).length, 2);
  assert.deepEqual(await db.as((await db.person()).id, mine), []);
});

test("strikes given at the same moment all count, and none is given without a person", async () => {
  const d = await db.drama();
  const all = await Promise.all(Array.from({ length: 4 }, () => another(d)));
  await Promise.all(all.map((drama) => removal(db, { strike: true, drama })));
  const rows = await db.as(d.owner, "select level from app.strikes order by created_at, id");
  assert.deepEqual(rows.map((r) => r.level).sort(), ["strike", "strike", "strike", "warning"]);
  assert.equal((await ending(d.channel)).length, 1);
  const byHand =
    "insert into app.strikes (account_id, about, rule, day, level, ends_at) values ($1, $1, 'violence', '2020-01-01', 'strike', now())";
  await assert.rejects(db.admin(byHand, [d.owner]), { code: "23502" });
});

test("a paused channel is refused new dramas, uploads and releases; it still watches and reads its record", async () => {
  const d = await db.drama(5);
  await strike(d);
  await strike(d);
  const refused = { code: "TS008" };
  const add =
    "insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'N', 'hi')";
  await assert.rejects(db.as(d.owner, add, [d.channel, d.owner]), refused);
  const upload =
    "insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key) values ($1, $2, $3, 'episode', 1, '{x}', 'm/x')";
  await assert.rejects(db.as(d.owner, upload, [d.owner, d.id, d.episodes[5]]), refused);
  const release =
    "update app.episodes set state = 'published', published_at = now() where id = $1 returning id";
  await assert.rejects(db.as(d.owner, release, [d.episodes[5]]), refused);
  // The worker's own release round passes over the episode and goes on with the others.
  assert.deepEqual(await db.worker(release, [d.episodes[5]]), []);
  assert.equal((await db.as(d.owner, "select id from app.dramas where id = $1", [d.id])).length, 1);
  await age(d.owner, 8);
  assert.equal((await db.worker(release, [d.episodes[5]])).length, 1);
});

test("the number of uploads a day grows with a clean record, and the one too many is refused", async () => {
  const [fresh, known] = [await db.drama(0), await db.drama()];
  await db.admin("update app.accounts set created_at = now() - interval '40 days' where id = $1", [
    known.owner,
  ]);
  const [low, high] = [await perDay(fresh.owner), await perDay(known.owner)];
  assert.ok(low > 0 && high > low);
  await db.admin(
    "insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key) select $1, $2, 'cover', 1, '{x}', 'c/' || n from generate_series(1, $3) n",
    [fresh.owner, fresh.id, low - 6],
  );
  const upload =
    "insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key) values ($1, $2, 'cover', 1, '{x}', 'c/last')";
  await assert.rejects(db.as(fresh.owner, upload, [fresh.owner, fresh.id]), { code: "TS009" });
  assert.deepEqual(await db.as(known.owner, upload, [known.owner, known.id]), []);
});

test("the 21st removal in an hour waits for a second person's yes; court orders and urgent cases go on", async () => {
  const [staff, senior] = [await db.staff("senior"), await db.staff("senior")];
  /** @param {string} category */
  const remove = async (category) => {
    const c = await db.report((await db.drama(0)).channel, category, { kind: "channel" });
    await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
    const decide = "select app.case_decide($1, 2, 'remove', false) as version";
    return {
      id: c.id,
      target: c.target_id,
      answer: (await db.as(staff.id, decide, [c.id]))[0]?.version,
    };
  };
  for (let i = 0; i < 20; i++) assert.equal((await remove("spam")).answer, 3);
  const waits = await remove("spam");
  assert.equal(waits.answer, -3, "below nothing: it waits");
  const held = "select held from app.channels where id = $1";
  assert.deepEqual(await db.admin(held, [waits.target]), [{ held: false }]);
  const yes = "select app.case_decide($1, 3, 'remove', false) as version";
  await assert.rejects(db.as(staff.id, yes, [waits.id]), { code: "TS004" }, "not twice the same");
  const reviewer = await db.staff("reviewer");
  await assert.rejects(db.as(reviewer.id, yes, [waits.id]), { code: "TS004" }, "a senior");
  assert.deepEqual(await db.as(senior.id, yes, [waits.id]), [{ version: 4 }]);
  assert.deepEqual(await db.admin(held, [waits.target]), [{ held: true }]);
  const log =
    "select act, staff_id from app.staff_log where case_id = $1 and act in ('case.second', 'case.decide') order by at";
  assert.deepEqual(await db.admin(log, [waits.id]), [
    { act: "case.second", staff_id: staff.id },
    { act: "case.decide", staff_id: senior.id },
  ]);
  assert.equal((await remove("impersonation")).answer, 3);
  const [o] = await db.as(staff.id, "select app.case_open('channel', $1, 'court_order') as id", [
    (await db.drama(0)).channel,
  ]);
  await db.as(staff.id, "select app.case_claim($1, 1)", [o?.id]);
  const order = "select app.case_decide($1, 2, 'remove', false) as version";
  assert.deepEqual(await db.as(staff.id, order, [o?.id]), [{ version: 3 }]);
});
