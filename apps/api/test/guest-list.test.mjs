// VD-506.01 and VD-506.02: the list a guest kept on his phone becomes the account's at the sign-in.
import assert from "node:assert/strict";
import { test } from "node:test";
import { call, ticket } from "../../../db/test/beacon-lab.ts";
import { dramas, held, join, joining, save } from "../../../db/test/join-lab.ts";
import {
  admin,
  DAY,
  newAccount,
  read,
  refusal,
  rowsOf,
  uuid,
  uuids,
} from "../../../db/test/drama-lab.ts";

/** @typedef {import("../../../db/test/join-lab.ts").Entry} Entry */

const [a = "", b = "", c = "", d = "", e = "", gone = ""] = (await dramas(6)).map((x) => x.id);
await admin.query("update app.dramas set state = 'hidden' where id = $1", [gone]);
/** @param {string} drama @param {number} ago days */
const entry = (drama, ago) => ({ drama, at: Date.now() - ago * DAY });
/** The phone and the server agree to the minute. @param {readonly Entry[]} list */
const byMinute = (list) => list.map(({ drama, at }) => [drama, Math.round(at / 60_000)]);
/** The guest had two of the account's three, and one drama twice. */
const theirs = () => [
  entry(d, 3),
  entry(b, 9),
  entry(e, 4),
  entry(c, 1),
  entry(gone, 6),
  entry(d, 8),
];
async function own() {
  const who = await newAccount();
  await save(who.id, [entry(a, 5), entry(b, 5), entry(c, 5)]);
  return who;
}

test("VD-506.01 my list: the guest's order on top, the account's own below it, the earliest day, each drama once", async () => {
  const who = await own();
  const answer = await join(who, ticket(), theirs());
  assert.deepEqual(answer, { moved: 0, listed: 5, state: "joined" });
  assert.deepEqual(
    byMinute((await held(who.id)).list),
    byMinute([entry(d, 8), entry(e, 4), entry(gone, 6), entry(a, 5), entry(b, 9), entry(c, 5)]),
  );
  const { items } = await read(await call("GET ../me/list", { who }));
  assert.deepEqual(
    items.map((/** @type {any} */ x) => [x.drama_id, x.gone !== null]),
    [d, e, gone, a, b, c].map((drama) => [drama, drama === gone]),
    "one that went away stays in the list and is said to be away",
  );
});

test("VD-506.01 what the account takes out of its list after the join does not come back with a repeated call", async () => {
  const [who, text] = [await own(), ticket()];
  await join(who, text, theirs());
  await call(`DELETE ../me/dramas/${d}/save`, { who });
  assert.deepEqual(await join(who, text, theirs()), { moved: 0, listed: 4, state: "joined" });
  assert.deepEqual(
    (await held(who.id)).list.map((x) => x.drama),
    [e, gone, a, b, c],
  );
});

test("VD-506.01 what the account cleared a moment ago and the guest had kept stands in the list once, and an undo adds nothing", async () => {
  const who = await newAccount();
  await save(who.id, [entry(gone, 5), entry(a, 5)]);
  const cleared = await call("POST ../me/list/clear", { who, body: { what: "gone" } });
  assert.deepEqual(await read(cleared), { undo: 1 });
  await join(who, ticket(), [entry(gone, 3), entry(d, 3)]);
  const back = await call("POST ../me/list/undo", { who });
  assert.deepEqual(await read(back), { back: 0 });
  assert.deepEqual(
    (await held(who.id)).list.map((x) => x.drama),
    [gone, d, a],
  );
});

test("VD-506.01 each new entry counts as one save, one that the account had counts no second time, and no shared number is written", async () => {
  const who = await own();
  await admin.query("truncate app.count_deltas");
  const text = ticket();
  for (let i = 0; i < 2; i++) await join(who, text, theirs());
  const deltas = await rowsOf(
    "select target_id, sum(delta)::int as n from app.count_deltas where metric = 'saves' group by 1 having sum(delta) <> 0",
  );
  assert.deepEqual(
    new Map(deltas.map((/** @type {any} */ x) => [x.target_id, x.n])),
    new Map([
      [d, 1],
      [e, 1],
      [gone, 1],
    ]),
  );
  assert.equal((await rowsOf("select from app.target_counts")).length, 0);
});

test("VD-506.01 a list that is nearly full takes the guest's first entries and refuses nobody", async () => {
  const who = await newAccount();
  await admin.query("begin");
  await admin.query("set local session_replication_role = replica");
  await admin.query(
    "insert into app.marks (account_id, target_id, kind, position) select $1, gen_random_uuid(), 'save', n * 4294967296 from generate_series(1, 4998) n",
    [who.id],
  );
  await admin.query("commit");
  const list = [a, b, c, d, e].map((drama) => entry(drama, 1));
  assert.deepEqual(await join(who, ticket(), list), { moved: 0, listed: 2, state: "joined" });
  const now = (await held(who.id)).list.map((x) => x.drama);
  assert.deepEqual([now.length, ...now.slice(0, 2)], [5000, a, b]);
});

const NOW = Date.now();
/** @type {[body: unknown, path: string][]} */
const WRONG = [
  [{ list: [] }, "sent"],
  [{ sent: -1, list: [] }, "sent"],
  [{ sent: NOW }, "list"],
  [{ sent: NOW, list: "all" }, "list"],
  [{ sent: NOW, list: uuids(501).map((/** @type {string} */ id) => entry(id, 1)) }, "list"],
  [{ sent: NOW, list: [entry(a, 1), entry("x", 1)] }, "list.1.drama"],
  [{ sent: NOW, list: [{ drama: a, at: 1.5 }] }, "list.0.at"],
  [{ sent: NOW, list: [{ drama: a }] }, "list.0.at"],
];
test("VD-506.01 a wrong field is refused by its name, nobody without a session joins anything, and a clock that is far off loses no list", async () => {
  const [who, text] = [await newAccount(), ticket()];
  for (const [body, path] of WRONG) {
    const refused = await call("POST merge", { who, ticket: text, body });
    const { code, issues } = await read(refused);
    assert.deepEqual([refused.status, code, issues?.[0]?.path], [400, "VALIDATION_FAILED", path]);
  }
  const list = [
    { drama: a, at: Number.MAX_SAFE_INTEGER },
    { drama: b, at: 0 },
    { drama: uuid(), at: NOW },
  ];
  const nobody = await call("POST merge", { ticket: text, body: { sent: NOW, list } });
  assert.deepEqual(await refusal(nobody), [401, "NOT_AUTHENTICATED"]);
  assert.equal(
    (await rowsOf("select from app.watch_joins where account_id = $1", [who.id])).length,
    0,
  );

  assert.equal((await joining(who, text, { list })).status, 200);
  const now = await held(who.id);
  assert.deepEqual(
    now.list.map((x) => x.drama),
    [a, b],
    "a drama that nobody knows is left out",
  );
  assert.ok(now.list.every((x) => x.at >= 0 && x.at <= Date.now()));
});
