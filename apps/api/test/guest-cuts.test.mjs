// VD-506.03: a join that is cut at any of its steps, or sent five times at once, ends in one state.
import assert from "node:assert/strict";
import { test } from "node:test";
import { api, ticket } from "../../../db/test/beacon-lab.ts";
import { openLine } from "../../../db/test/cut-lab.ts";
import { dramas, held, joining, ruled, save, stuck, watch } from "../../../db/test/join-lab.ts";
import {
  admin,
  adminOf,
  ask,
  boot,
  DAY,
  links,
  newAccount,
  read,
  refusal,
  rowsOf,
  uuid,
  wait,
} from "../../../db/test/drama-lab.ts";

const shelf = await dramas(6);
const [one = "", two = "", three = ""] = shelf.map((x) => x.episode).toSorted();
/** @param {number} n @param {number} ago */
const saved = (n, ago) => ({ drama: shelf[n]?.id ?? "", at: Date.now() - ago * DAY });

// Only here: whoever holds this lock stops a join between its last statement and its commit.
const COMMIT = 506;
await admin.query(`create function app.stop_commit() returns trigger language plpgsql as $$
  begin perform pg_advisory_xact_lock(${COMMIT}); return null; end $$`);
await admin.query(`create constraint trigger stop_commit after insert on app.watch_joins
  deferrable initially deferred for each row execute function app.stop_commit()`);

/** A guest and an account that share episodes and dramas. `first`: how the guest's id begins. @param {string} [first] */
async function twoSides(first = "8") {
  const who = await newAccount();
  const guest = first + uuid().slice(1);
  const place = (/** @type {number} */ ago, finished = false) => ({
    position: ago * 1000,
    finished,
    at: Date.now() - ago * 60_000,
  });
  await watch(who.id, { [one]: place(9, true), [two]: place(2) }, true);
  const text = await watch(guest, { [one]: place(3), [two]: place(8, true), [three]: place(7) });
  await save(who.id, [saved(0, 5), saved(1, 5)]);
  const list = [saved(2, 3), saved(1, 9), saved(3, 4)];
  const [theirs, own] = [await held(guest), await held(who.id)];
  const want = ruled({ ...theirs, list }, own);
  return { who, guest, text, list, own, theirs, want };
}
/** @typedef {Awaited<ReturnType<typeof twoSides>>} Sides */
/** To the minute, in which the phone and the server agree. @param {import("../../../db/test/join-lab.ts").Holding} holding */
const plain = ({ places, list }) => ({
  places,
  list: list.map(({ drama, at }) => [drama, Math.round(at / 60_000)]),
});
const joinsOf = (/** @type {string} */ guest) =>
  rowsOf("select account_id from app.watch_joins where guest_id = $1", [guest]);

/** Five at once: each is told the same, and the state is the one of the rule. @param {Sides} s @param {number} moved */
async function fiveMore({ who, guest, text, list, want }, moved) {
  const all = await Promise.all(Array.from({ length: 5 }, () => joining(who, text, { list })));
  const said = await Promise.all(all.map(read));
  assert.deepEqual(
    said.map((x) => [x.state, x.listed]),
    Array(5).fill(["joined", 3]),
  );
  assert.equal(
    said.reduce((/** @type {number} */ sum, x) => sum + Number(x.moved), 0),
    moved,
  );
  assert.deepEqual(plain(await held(who.id)), plain(want));
  assert.deepEqual(await held(guest), { places: {}, list: [] });
  assert.deepEqual(await joinsOf(guest), [{ account_id: who.id }]);
}

const TERMINATE =
  "select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and usename = 'app_user' and wait_event_type = 'Lock'";
/** What a second session holds, so that the join waits right there. @type {[step: string, hold: string, (s: Sides) => unknown[]][]} */
const STEPS = [
  [
    "before the guest is bound",
    "insert into app.watch_joins (guest_id, account_id, joined_ms) values ($1, $2, 1)",
    (s) => [s.guest, s.who.id],
  ],
  [
    "before my list is taken",
    "select pg_advisory_xact_lock(hashtextextended($1::text, 31))",
    (s) => [s.who.id],
  ],
  [
    "inside my list",
    "select from app.marks where account_id = $1 and target_id = $2 for update",
    (s) => [s.who.id, shelf[1]?.id],
  ],
  [
    "between two places of the account",
    "select from app.watch_state where viewer_id = $1 and episode_id = $2 for update",
    (s) => [s.who.id, two],
  ],
  [
    "between two places of the guest",
    "select from app.watch_state where viewer_id = $1 and episode_id = $2 for update",
    (s) => [s.guest, two],
  ],
];
const BEFORE_COMMIT = "select pg_advisory_xact_lock($1)";

/** @typedef {{ at: typeof api, first: string, cut: () => Promise<unknown> }} Way */
/** @type {Way} The database ends the connection. */
const ended = { at: api, first: "0", cut: () => admin.query(TERMINATE) };
/** The line to the database breaks, and the database goes on with a join that nobody will commit. @returns {Promise<Way>} */
async function broken() {
  const line = await openLine(links.app_user);
  return { at: await boot({ DATABASE_URL: line.url }), first: "f", cut: line.cut };
}
/**
 * One join that waits where `hold` stops it, and is cut there. Answers the two sides, and lets go of the lock when told to.
 * @param {import("node:test").TestContext} t @param {Way} way @param {{ hold: string, values: (s: Sides) => unknown[] }} step
 */
async function cutAt(t, { at, first, cut }, { hold, values }) {
  const lock = await adminOf();
  t.after(() => lock.end());
  const s = await twoSides(first);
  await lock.query("begin");
  await lock.query(hold, values(s));
  const call = joining(s.who, s.text, { list: s.list, at });
  await stuck();
  await cut();
  assert.deepEqual(await refusal(await call), [503, "PLAYBACK_UNAVAILABLE"]);
  const seen = await Promise.all([held(s.guest), held(s.who.id), joinsOf(s.guest)]);
  assert.deepEqual(seen, [s.theirs, s.own, []], "all of it or nothing");
  return { s, go: () => lock.query("rollback") };
}

for (const [step, hold, values] of STEPS)
  test(`VD-506.03 cut ${step}: nothing is kept of it, and five at once end in the one state`, async (t) => {
    for (const way of [ended, await broken()]) {
      const { s, go } = await cutAt(t, way, { hold, values });
      const more = fiveMore(s, 3);
      await wait(20);
      await go();
      await more;
    }
  });

test("VD-506.03 cut before the commit: nothing is kept of it, and five at once end in the one state", async (t) => {
  const step = { hold: BEFORE_COMMIT, values: () => [COMMIT] };
  const { s, go } = await cutAt(t, ended, step);
  await go();
  await fiveMore(s, 3);
});

test("VD-506.03 the database commits and its answer is lost on the way to the API: five more are told the same", async (t) => {
  const step = { hold: BEFORE_COMMIT, values: () => [COMMIT] };
  const { s, go } = await cutAt(t, await broken(), step);
  await go();
  await fiveMore(s, 0);
});

test("VD-506.03 the answer is lost on the way to the phone: five more are told the same", async (t) => {
  const lock = await adminOf();
  t.after(() => lock.end());
  const s = await twoSides();
  await lock.query("begin");
  await lock.query(BEFORE_COMMIT, [COMMIT]);
  const phone = await openLine(api.url);
  const at = { ...api, url: phone.url.replace(/\/$/u, "") };
  const call = joining(s.who, s.text, { list: s.list, at });
  const lost = assert.rejects(call);
  await stuck();
  await phone.cut();
  await lost;
  await lock.query("rollback");
  await fiveMore(s, 0);
});

test("VD-506.03 five at once from the first try on are one join", async () => {
  await fiveMore(await twoSides("0"), 3);
  await fiveMore(await twoSides("f"), 3);
});

test("VD-506.04 five people claim one guest at the same moment: one gets all of it, the others nothing", async (t) => {
  const lock = await adminOf();
  t.after(() => lock.end());
  for (const first of ["0", "f"]) {
    const { guest, text, list, theirs } = await twoSides(first);
    const all = await Promise.all(Array.from({ length: 5 }, () => newAccount()));
    await lock.query("begin");
    await lock.query(STEPS[0]?.[1] ?? "", [guest, all[0]?.id]);
    const calls = all.map(async (who) => read(await joining(who, text, { list })));
    await stuck(5);
    await lock.query("rollback");
    const said = await Promise.all(calls);
    const winner = said.findIndex((x) => x.state === "joined");
    const taken = { moved: 0, listed: 0, state: "taken" };
    assert.deepEqual(
      said,
      Array(5).fill(taken).with(winner, { moved: 3, listed: 3, state: "joined" }),
    );
    const holds = await Promise.all(all.map(async ({ id }) => plain(await held(id))));
    const nothing = { places: {}, list: [] };
    assert.deepEqual(
      holds,
      Array(5)
        .fill(nothing)
        .with(winner, plain({ ...theirs, list })),
    );
    assert.deepEqual(await joinsOf(guest), [{ account_id: all[winner]?.id }]);
  }
});

test("VD-506.03 a session that ends in the middle keeps nothing, and the guest is still free", async (t) => {
  const lock = await adminOf();
  t.after(() => lock.end());
  const s = await twoSides();
  await lock.query("begin");
  await lock.query("select from app.watch_state where viewer_id = $1 for update", [s.guest]);
  const call = joining(s.who, s.text, { list: s.list });
  await stuck();
  await admin.query("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [
    s.who.id,
  ]);
  await lock.query("rollback");
  assert.deepEqual(await refusal(await call), [401, "SESSION_EXPIRED"]);
  assert.deepEqual(await Promise.all([held(s.guest), held(s.who.id)]), [s.theirs, s.own]);
  const other = await newAccount();
  const said = await read(await joining(other, s.text, { list: s.list }));
  assert.deepEqual(said, { moved: 3, listed: 3, state: "joined" });
  assert.equal(
    (await ask(api, "GET /api/v1/viewer/history", { ticket: ticket(s.guest) })).status,
    200,
  );
});
