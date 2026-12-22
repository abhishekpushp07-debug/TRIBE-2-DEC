// VD-704, VD-719: what must not come back stands in a list outside the database, and a restored database is told again.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { lab, owned, removal } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";
import { shelf } from "../../../db/test/shelf.ts";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
/** @type {typeof import("../dist/src/safety/outside.js")} */
let outside;
/** @type {import("../../../db/test/shelf.ts").Folder} */
let store;
/** @type {{ d: string, lifted: string, leaver: Awaited<ReturnType<typeof owned>>, asker: string, ordered: string }} */
let things;
before(async () => {
  db = await lab("outside");
  assert.equal(await db.has("app.outside_lines"), true, "the outside lines exist");
  outside = await import("../dist/src/safety/outside.js");
  store = await shelf();
});
after(() => db.close());

/** @param {string} drama */
const visible = async (drama) =>
  (await db.as(null, "select id from app.dramas where id = $1", [drama])).length === 1;
/** Takes the database back to a time before: what the list knows is forgotten here. */
async function rewind() {
  for (const table of [
    "notices",
    "appeals",
    "strike_cases",
    "strikes",
    "restriction_lifts",
    "deletions",
    "legal_orders",
    "restrictions",
    "outside_lines",
  ])
    await db.admin(`delete from app.${table}`);
  await db.admin("alter table app.consents disable trigger consents_kept");
  await db.admin("delete from app.consents");
  await db.admin("alter table app.consents enable trigger consents_kept");
  await db.admin("update app.channels set held = false");
  await db.admin("update app.dramas set held = false");
}

test("removals, orders, deletions and withdrawn consents reach the store once, without a name or a text", async () => {
  const [{ d }, lifted, leaver, asker] = [
    await removal(db),
    await removal(db),
    await owned(db),
    await db.person(),
  ];
  const [r] = await db.admin(
    "select id from app.restrictions where case_id = $1 and effect = 'removal'",
    [lifted.caseId],
  );
  const senior = await db.staff("senior");
  await db.as(senior.id, "select app.restriction_lift($1, 'TEST')", [r?.id]);
  await db.as(leaver.owner.id, "select app.delete_account($1)", [randomUUID()]);
  await db.as(asker.id, "select app.consent('offers', false, 1, 'en', now())");
  const ordered = await db.drama();
  const order = {
    kind: "drama",
    id: ordered.id,
    receivedAt: new Date(),
    officer: "Marker Officer",
  };
  await db.as(senior.id, "select * from app.order_enter($1)", [order]);
  await shift(db).round({ shelf: store });
  await shift(db).round({ shelf: store });
  const lines = await store.lines("outside/");
  const kinds = lines.map((l) => String(JSON.parse(l).kind)).sort();
  assert.deepEqual(kinds, ["consent", "deletion", "lift", "order", "removal", "removal"]);
  assert.doesNotMatch(lines.join(), /Marker/);
  things = { d: d.id, lifted: lifted.d.id, leaver, asker: asker.id, ordered: ordered.id };
});

test("an old copy of the database is told all of it again, once", async () => {
  const { d, lifted, leaver, asker, ordered } = things;
  await rewind();
  for (const x of [d, lifted, leaver.d.id])
    assert.equal(await visible(x), true, "an old copy knows nothing");
  const { outbox } = shift(db);
  assert.deepEqual(await outside.replayOutside(outbox, store), { applied: 6, known: 0, gone: 0 });
  assert.deepEqual(
    [await visible(d), await visible(lifted), await visible(leaver.d.id)],
    [false, true, false],
  );
  assert.deepEqual(
    await db.admin(
      "select app.may_use($1, 'offers') as yes, (select count(*)::int from app.consents) as n",
      [asker],
    ),
    [{ yes: false, n: 1 }],
  );
  const waits =
    "select state, erase_at > now() + interval '13 days' as later from app.deletions where account_id = $1";
  assert.deepEqual(await db.admin(waits, [leaver.owner.id]), [{ state: "waiting", later: true }]);
  const due = "select category from app.cases where target_id = $1 and state = 'open'";
  assert.ok((await db.admin(due, [ordered])).some((c) => c.category === "court_order"));
  assert.deepEqual(await outside.replayOutside(outbox, store), { applied: 0, known: 6, gone: 0 });
  await shift(db).round({ shelf: store });
  assert.equal((await store.lines("outside/")).length, 6, "a replay writes no new lines");
});

test("a store that is away loses nothing: the lines wait", async () => {
  await removal(db);
  const before = (await store.lines("outside/")).length;
  const putJson = () => Promise.reject(new Error("the store is away"));
  assert.ok(
    (await shift(db).round({ shelf: { ...store, putJson } })).some((l) =>
      l.includes("outside_waits"),
    ),
  );
  await shift(db).round({ shelf: store });
  assert.equal((await store.lines("outside/")).length, before + 1);
});

test("every edge asks for an emergency list again after five seconds, as for the one the worker writes", async () => {
  const other = await shelf();
  const block = {
    kind: /** @type {const} */ ("package"),
    name: "one",
    hours: 1,
    by: "duty.officer",
    why: "test",
  };
  await outside.blockNow(other, block);
  assert.equal(other.asked.get("edge/blocked.json"), 5);
});

test("with the database dead one command still blocks a drama at the edge, and the database learns of it later", async () => {
  const { d } = await removal(db);
  const order = {
    kind: /** @type {const} */ ("drama"),
    name: d.id,
    hours: 24,
    by: "duty.officer",
    why: "court order 12",
  };
  await outside.blockNow(store, { ...order, name: "other" });
  await outside.blockNow(store, order);
  const list = JSON.parse((await store.lines("edge/blocked.json")).join(""));
  assert.deepEqual(Object.keys(list), ["drama:other", `drama:${d.id}`]);
  assert.ok(list[`drama:${d.id}`] > Date.now() / 1000 + 23 * 3600);
  // The table the edge's list is written from, once a minute at least; the removals of this file left their own lines there. The
  // smallest round, every ten seconds, brings the order in: until then the list without it could win.
  const lines = "select name from app.edge_blocks where kind = 'drama' order by name = 'other'";
  for (const size of /** @type {const} */ (["short", "hour"])) {
    await shift(db).round({ shelf: store, size });
    assert.deepEqual(await db.admin(lines), [{ name: d.id }, { name: "other" }], size);
  }
});
