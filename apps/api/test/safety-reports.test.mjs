// VD-701, VD-705: anyone can report, signed in or not; the receipt exists only after the save and shows a state only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { caller, lab } from "../../../db/test/safety-kit.ts";
import { startApi } from "../dist/test/harness.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
/** @type {import("../dist/test/harness.js").Api} */
let api;
/** @type {import("../../../db/test/safety-kit.ts").Call} */
let call;
/** @param {string} key */
const start = (key) =>
  startApi({ DATABASE_URL: db.urls.app_user, SAFETY_KEY: key, API_ENABLE_TEST_PROBE: "0" });
before(async () => {
  db = await lab("reports");
  api = await start("11".repeat(32)); // a test key, used nowhere else
  call = caller(api.url);
});
after(async () => {
  await api.stop();
  await db.close();
});

/** @param {string} id @param {object} [more] */
const about = (id, more = {}) => ({
  kind: "drama",
  id,
  category: "violence",
  text: "too much",
  ...more,
});
/** @param {object} body @param {import("../../../db/test/safety-kit.ts").Sender} [sender] */
const report = (body, sender) => call("POST /public/reports", body, sender);
/** @param {number} n @param {() => ReturnType<typeof report>} send */
const statuses = async (n, send) =>
  (await Promise.all(Array.from({ length: n }, send))).map((r) => r.status);

test("signed out: a receipt comes back, and it names a state and nothing else", async () => {
  const d = await db.drama();
  const r = await report(about(d.id));
  assert.equal(r.status, 201);
  assert.match(String(r.body.receipt), /^R[0-9A-HJKMNP-TV-Z]{16}$/);
  assert.equal(r.cache, "no-store");
  const seen = await call(`GET /public/reports/${String(r.body.receipt)}`);
  assert.deepEqual([seen.status, seen.body], [200, { state: "received" }]);
  assert.equal((await call("GET /public/reports/R0000000000000000")).status, 404);
  assert.equal((await call("GET /public/reports/nonsense")).status, 404);
});

test("the receipt exists only after the save: an answered receipt is a row, a refused report is none", async () => {
  const d = await db.drama();
  const good = await report(about(d.id));
  const rows = await db.admin("select reporter_id, target_id from app.reports where receipt = $1", [
    good.body.receipt,
  ]);
  assert.deepEqual(rows, [{ reporter_id: null, target_id: d.id }]);
  const bad = await report(about(randomUUID()));
  assert.deepEqual([bad.status, bad.body.receipt], [404, undefined]);
});

test("signed in: the report belongs to the account; a second account and an ended session never see it", async () => {
  const [d, a, b] = [await db.drama(), await db.person(), await db.person()];
  const r = await report(about(d.id), a);
  assert.equal(r.status, 201);
  /** @param {{ token: string }} who */
  const mine = async (who) => (await call("GET /me/reports", null, who)).body.items;
  assert.match(JSON.stringify(await mine(a)), new RegExp(String(r.body.receipt)));
  assert.deepEqual(await mine(b), []);
  assert.equal((await call("GET /me/reports")).status, 401);
  await db.admin("update app.sessions set revoked_at = now() where account_id = $1", [a.id]);
  assert.equal((await call("GET /me/reports", null, a)).status, 401);
  // An ended session still reports, as a guest: nobody is turned away.
  assert.equal((await report(about(d.id), a)).status, 201);
  const own = await db.admin("select 1 from app.reports where reporter_id = $1", [a.id]);
  assert.equal(own.length, 1);
});

test("a lost answer is asked again: ten sends make one row and one receipt; another body is refused", async () => {
  const d = await db.drama();
  const key = randomUUID();
  const sent = await Promise.all(Array.from({ length: 10 }, () => report(about(d.id), { key })));
  assert.deepEqual([...new Set(sent.map((r) => r.status))], [201]);
  assert.equal(new Set(sent.map((r) => r.body.receipt)).size, 1);
  const rows = await db.admin("select 1 from app.reports where target_id = $1", [d.id]);
  assert.equal(rows.length, 1);
  assert.equal((await report(about(d.id, { text: "other" }), { key })).status, 409);
});

test("the contact is unreadable in the table, and neither it nor the text reaches a log", async () => {
  const d = await db.drama();
  const r = await report(about(d.id, { contact: "someone@example.invalid", text: "marker-7781" }));
  const [row] = await db.admin(
    "select length(contact) as size, encode(contact, 'escape') as raw from app.reports where receipt = $1",
    [r.body.receipt],
  );
  assert.equal(row?.size, 28 + 23);
  assert.doesNotMatch(String(row.raw), /example/);
  assert.doesNotMatch(api.logs.join("\n"), /marker-7781|example\.invalid/);
});

test("without the key a contact is refused, never stored readable; the report itself still works", async () => {
  const d = await db.drama();
  const bare = await start("");
  try {
    const send = caller(bare.url);
    const refused = about(d.id, { contact: "x@example.invalid" });
    assert.equal((await send("POST /public/reports", refused)).status, 503);
    assert.equal((await send("POST /public/reports", about(d.id))).status, 201);
  } finally {
    await bare.stop();
  }
});

test("wrong input is refused by name, a file is refused, and a draft looks like nothing", async () => {
  const d = await db.drama();
  const bodies = [
    about(d.id, { category: "nonsense" }),
    about(d.id, { category: "court_order" }),
    about(d.id, { text: "x".repeat(1001) }),
    about(d.id, { attachment: "x" }),
    about("not-an-id"),
  ];
  const got = await Promise.all(bodies.map((b) => report(b)));
  assert.deepEqual(
    got.map((r) => r.status),
    [400, 400, 400, 400, 400],
  );
  await db.admin("update app.dramas set state = 'draft', published_at = null where id = $1", [
    d.id,
  ]);
  assert.equal((await report(about(d.id))).status, 404);
});

test("a flood from one account stops; 500 people behind one address do not", async () => {
  const [d, flooder] = [await db.drama(), await db.person()];
  const flood = await statuses(25, () => report(about(d.id), flooder));
  assert.equal(flood.filter((s) => s === 201).length, 20);
  assert.equal(flood.filter((s) => s === 429).length, 5);
  const crowd = [];
  for (let i = 0; i < 10; i++) crowd.push(...(await statuses(50, () => report(about(d.id)))));
  assert.equal(crowd.filter((s) => s === 201).length, 500);
  const cases = await db.admin("select reports from app.cases where target_id = $1", [d.id]);
  assert.deepEqual(cases, [{ reports: 520 }]);
});
