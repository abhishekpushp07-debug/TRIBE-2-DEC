// VD-701, VD-705: anyone can report, signed in or not; the receipt exists only after the save and shows a state only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { TEST_KEY, served } from "../../../db/test/safety-api.ts";
import { caller, shown } from "../../../db/test/safety-kit.ts";
import { ticketDesk } from "../dist/src/drama/watch/ticket.js";
import { startApi } from "../dist/test/harness.js";

const TICKETS = "synthetic-viewer-ticket-key-of-this-test"; // used nowhere else
const { db, api, call, close } = await served("reports", { VIEWER_TICKET_KEYS: TICKETS });
after(close);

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

/** @param {Record<string, unknown>} ticket */
const look = (ticket) =>
  call("POST /public/reports/state", { receipt: ticket.receipt, code: ticket.code });

test("signed out: a ticket with a code and its due time comes back; both together open a state and nothing else", async () => {
  const d = await db.drama();
  const r = await report(about(d.id, { second: 41, part: "video" }));
  assert.equal(r.status, 201);
  assert.match(String(r.body.receipt), /^R[0-9A-HJKMNP-TV-Z]{16}$/);
  assert.match(String(r.body.code), /^[0-9A-HJKMNP-TV-Z]{10}$/);
  assert.equal(r.cache, "no-store");
  const due = r.body.dueAt;
  const hours = (Date.parse(String(due)) - Date.now()) / 3_600_000;
  assert.ok(hours > 35.9 && hours <= 36);
  const known = { state: "received", result: null, dueAt: due, secondLook: null };
  assert.deepEqual((await look(r.body)).body, known);
  // A wrong code, an unknown ticket and a ticket with another's code look the same.
  const other = await report(about(d.id));
  const wrong = [
    { ...r.body, code: "0000000000" },
    { ...r.body, code: other.body.code },
    { receipt: "R0000000000000000", code: r.body.code },
  ];
  const answers = await Promise.all(wrong.map(look));
  assert.deepEqual(
    answers.map((a) => a.status),
    [404, 404, 404],
  );
  assert.equal(new Set(answers.map((a) => shown(a))).size, 1);
  assert.doesNotMatch(api.logs.join("\n"), new RegExp(String(r.body.code)));
});

test("a drama, an episode, a channel, an account and the service can be reported, and what was removed still can", async () => {
  const d = await db.drama();
  await db.admin("update app.dramas set held = true where id = $1", [d.id]);
  const targets = [
    { kind: "drama", id: d.id, part: "cover" },
    { kind: "episode", id: d.episodes[0], second: 3 },
    { kind: "channel", id: d.channel },
    { kind: "account", id: d.owner },
    { kind: "service", id: undefined },
  ];
  for (const t of targets) assert.equal((await report({ ...about(d.id), ...t })).status, 201);
  const rows = await db.admin(
    "select part, at_second, media_id is not null as file from app.reports where target_id = any ($1) order by created_at",
    [[d.id, d.episodes[0]]],
  );
  assert.deepEqual(rows, [
    { part: "cover", at_second: null, file: false },
    { part: null, at_second: 3, file: true },
  ]);
});

test("the ticket exists only after the save: an answered ticket is a row, a refused report is none", async () => {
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
  assert.equal(
    new Set(sent.map((r) => `${String(r.body.receipt)} ${String(r.body.code)}`)).size,
    1,
  );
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
  assert.equal(row?.size, 3 + 28 + 23, "key id, nonce and tag, words");
  assert.doesNotMatch(String(row.raw), /example/);
  assert.doesNotMatch(api.logs.join("\n"), /marker-7781|example\.invalid/);
});

test("without the key a contact is refused, never stored readable; the report itself still works", async () => {
  const d = await db.drama();
  const bare = await startApi({ DATABASE_URL: db.urls.app_user, API_ENABLE_TEST_PROBE: "0" });
  try {
    const send = caller(bare.url);
    const refused = about(d.id, { contact: "x@example.invalid" });
    assert.equal((await send("POST /public/reports", refused)).status, 503);
    const plain = await send("POST /public/reports", about(d.id));
    assert.deepEqual([plain.status, plain.body.code], [201, null]);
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
  const [draft] = await db.admin(
    "insert into app.dramas (channel_id, owner_id, title, language) select channel_id, owner_id, 'D', 'hi' from app.dramas where id = $1 returning id",
    [d.id],
  );
  assert.equal((await report(about(String(draft?.id)))).status, 404);
});

test("a flood from one account stops; 500 people behind one address do not", async () => {
  const [d, flooder] = [await db.drama(), await db.person()];
  const flood = await statuses(25, () => report(about(d.id), flooder));
  assert.equal(flood.filter((s) => s === 201).length, 20);
  assert.equal(flood.filter((s) => s === 429).length, 5);
  const crowd = [];
  for (let i = 0; i < 10; i++) crowd.push(...(await statuses(50, () => report(about(d.id)))));
  assert.equal(crowd.filter((s) => s === 201).length, 500);
  assert.equal((await db.admin("select 1 from app.cases where target_id = $1", [d.id])).length, 1);
});

test("a flood from one guest stops too, counted by the phone's viewer ticket, and the report keeps that guest", async () => {
  const d = await db.drama();
  /** @param {boolean} member */
  const phone = (member) => {
    const viewer = randomUUID();
    const expires = Math.floor(Date.now() / 1000) - 3600; // ran out an hour ago: a guest stays the same guest
    const claims = { viewer, member, grown: false, beacons: 100, expires };
    return { viewer, ticket: ticketDesk(TICKETS).make(claims) };
  };
  const [guest, member] = [phone(false), phone(true)];
  const flood = await statuses(25, () => report(about(d.id), guest));
  assert.equal(flood.filter((s) => s === 201).length, 20);
  assert.equal(flood.filter((s) => s === 429).length, 5);
  assert.equal((await report(about(d.id), member)).status, 201);
  const kept = `select reporter_id as account, viewer_id as guest, count(*)::int as n from app.reports
    where case_id in (select id from app.cases where target_id = $1) group by 1, 2 order by n desc`;
  assert.deepEqual(await db.admin(kept, [d.id]), [
    { account: null, guest: guest.viewer, n: 20 },
    { account: null, guest: null, n: 1 }, // an account is only who signed in: a member's ticket alone names nobody
  ]);
});

test("who was just refused is refused from memory, without a question to the database; nobody else is", async () => {
  const [d, bot, other] = [await db.drama(), await db.person(), await db.person()];
  await statuses(21, () => report(about(d.id), bot));
  await db.admin("delete from app.velocity_counts");
  const again = await report(about(d.id), bot);
  assert.equal(again.status, 429, "the database would let it through now");
  assert.equal((await report(about(d.id), other)).status, 201);
  assert.equal((await report(about(d.id))).status, 201);
});

test("a contact sealed under an older key still opens after the key changes", async () => {
  const [d, staff] = [await db.drama(), await db.staff("reviewer")];
  const r = await report(about(d.id, { contact: "old@example.invalid" }));
  const next = await startApi({
    DATABASE_URL: db.urls.app_user,
    API_ENABLE_TEST_PROBE: "0",
    SAFETY_KEY: `t2:${"22".repeat(32)},${TEST_KEY}`,
  });
  try {
    const send = caller(next.url);
    const [c] = await db.admin("select id from app.cases where target_id = $1", [d.id]);
    const file = await send(`GET /staff/cases/${String(c?.id)}`, null, staff);
    assert.match(JSON.stringify(file.body), /old@example\.invalid/);
    const state = await send("POST /public/reports/state", {
      receipt: r.body.receipt,
      code: r.body.code,
    });
    assert.equal(state.status, 200);
  } finally {
    await next.stop();
  }
});
