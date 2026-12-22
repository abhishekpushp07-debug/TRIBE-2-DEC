// VD-705: what hides before a person has looked, how far that goes, and how an attack's hides are undone in one act.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("hides");
  assert.equal(await db.has("app.restrictions"), true, "the restrictions table exists");
});
after(() => db.close());

/** The worker restricts, as a copy check does. @param {string} id */
const restrict = (id) =>
  db.worker("select app.restrict('drama', $1, 'hold', 'match', 'copyright', null)", [id]);
/** @param {string} id */
const seen = async (id) =>
  (await db.as(null, "select id from app.dramas where id = $1", [id])).length === 1;

/** The worker's round, some minutes on. @param {number} minutes */
const unseen = (minutes) =>
  db.worker("select app.hide_unseen($1)", [new Date(Date.now() + minutes * 60_000)]);

test("two-hour and child-safety reports hide first; what a person has cleared is not hidden again unseen", async () => {
  for (const category of ["intimate_image", "impersonation", "child_safety"]) {
    const [d, staff] = [await db.drama(), await db.staff("reviewer", "child_safety")];
    const c = await db.report(d.id, category);
    assert.equal(await seen(d.id), false, category);
    await db.report(d.id, category);
    const rows = await db.admin("select 1 from app.restrictions where case_id = $1", [c.id]);
    assert.equal(rows.length, 1);
    await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
    await db.as(staff.id, "select app.case_decide($1, 2, 'no_breach', false)", [c.id]);
    assert.equal(await seen(d.id), true, `${category} cleared`);
    await db.report(d.id, category);
    assert.equal(await seen(d.id), true, `${category} again`);
    await unseen(3);
    assert.equal(await seen(d.id), category !== "child_safety", `${category} after two minutes`);
  }
  const plain = await db.drama();
  await db.report(plain.id, "violence");
  assert.equal(await seen(plain.id), true);
});

test("a cleared file that a second reviewer opens within two minutes stays up; the first one looking does not count", async () => {
  /** @param {boolean} second */
  const cleared = async (second) => {
    const [d, first] = [await db.drama(), await db.staff("child_safety")];
    const c = await db.report(d.id, "child_safety");
    await db.as(first.id, "select app.case_claim($1, $2)", [c.id, c.version]);
    await db.as(first.id, "select app.case_decide($1, 2, 'no_breach', false)", [c.id]);
    const again = await db.report(d.id, "child_safety");
    const who = second ? await db.staff("child_safety") : first;
    await unseen(1);
    assert.equal(await seen(d.id), true, "inside the two minutes");
    await db.as(who.id, "select app.case_claim($1, $2)", [again.id, again.version]);
    await Promise.all([unseen(3), unseen(3)]);
    return seen(d.id);
  };
  assert.deepEqual([await cleared(true), await cleared(false)], [true, false]);
});

test("ten items an hour from one address, however many phones it says it has", async () => {
  const report = "select outcome from app.file_report($1, null, $2)";
  let hidden = 0;
  for (let i = 0; i < 12; i++) {
    const d = await db.drama(1);
    const row = {
      receipt: `R${String(i).padStart(16, "9")}`,
      key: `mob-key-${String(i).padStart(4, "0")}`,
      hash: "b".repeat(64),
      kind: "drama",
      id: d.id,
      category: "intimate_image",
    };
    const keys = { viewer: `guest-${String(i)}`, address: "one-address" };
    const [r] = await db.as(null, report, [row, keys]);
    assert.equal(r?.outcome, "filed");
    hidden += (await seen(d.id)) ? 0 : 1;
  }
  assert.equal(hidden, 10);
});

test("one person cannot hide drama after drama: the fourth waits for a person, first in line", async () => {
  const angry = await db.person();
  const all = [];
  for (let i = 0; i < 4; i++) {
    const d = await db.drama();
    await db.report(d.id, "intimate_image", { who: angry.id });
    all.push(await seen(d.id));
  }
  assert.deepEqual(all, [false, false, false, true]);
});

test("one act returns what an attack hid; another reason, a child's case and the look at each case stay", async () => {
  const senior = await db.staff("senior");
  /** @type {string[]} */
  const hidden = [];
  /** @type {string[]} */
  const stays = [];
  /** @type {unknown[]} */
  const cases = [];
  /** @type {string[]} */
  const owners = [];
  const phones = await Promise.all(Array.from({ length: 17 }, () => db.person()));
  for (let i = 0; i < 51; i++) {
    const d = await db.drama();
    const kind = i === 0 ? "child_safety" : "intimate_image";
    const c = await db.report(d.id, kind, { who: String(phones[i % 17]?.id) });
    assert.equal(await seen(d.id), false);
    if (i > 0 && i < 5) await restrict(d.id);
    (i < 5 ? stays : hidden).push(d.id);
    cases.push(c.id);
    if (i > 0) owners.push(d.owner);
  }
  const one = String(hidden[0]);
  const undo = "select app.undo_hides($1) as n";
  await assert.rejects(db.as((await db.staff("reviewer")).id, undo, [cases]), { code: "TS003" });
  assert.deepEqual(await db.as(senior.id, undo, [cases]), [{ n: 50 }]);
  assert.equal(hidden.length, 46);
  assert.deepEqual(
    await Promise.all(hidden.map(seen)),
    hidden.map(() => true),
  );
  assert.deepEqual(
    await Promise.all(stays.map(seen)),
    stays.map(() => false),
  );
  assert.deepEqual(await db.as(senior.id, undo, [cases]), [{ n: 0 }]);
  const open = "select count(*)::int as n from app.cases where id = any ($1) and state = 'open'";
  assert.deepEqual(await db.admin(open, [cases]), [{ n: 51 }], "a person still looks at each");
  await db.report(one, "intimate_image", { who: (await db.person()).id });
  assert.equal(await seen(one), true, "the same case hides it only once");
  const told =
    "select count(*)::int as n, count(distinct owner_id)::int as people from app.notices where owner_id = any ($1) and kind = 'lifted'";
  assert.deepEqual(await db.admin(told, [owners]), [{ n: 50, people: 50 }], "one line each");
});
