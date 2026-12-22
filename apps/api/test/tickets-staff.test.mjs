// VD-624.08: staff read tickets by due time and answer under a role; every look leaves a line; no ticket goes from user to user.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";
import { answer, creator, HOUR, plan, time, WORDS } from "../../../db/test/ticket-kit.ts";
import { OPERATIONS } from "../dist/src/drama/studio/index.js";

const world = await served("tickets_staff");
const { db, api, call, close } = world;
after(close);
const LOG = `select l.staff_id, l.act, l.case_id, l.subject, l.reason, l.refused, l.at > now() - interval '1 minute' as now from app.staff_log l
  where l.act like 'ticket.%' or l.refused order by l.at, l.id`;
/** The fields of a route's body, as the contract names them. @param {(typeof OPERATIONS)[number]} operation */
const fieldsOf = ({ requestBody }) =>
  Object.keys(requestBody?.content["application/json"].schema.properties ?? {}).sort();

test("fifty tickets stand in the order of their due time, and the list holds nobody's words", async () => {
  const people = await Promise.all([1, 2, 3, 4, 5].map(() => creator(world)));
  for (const [i, me] of people.entries()) {
    await plan(world, me.episode(7), (6 - i) * HOUR);
    await plan(world, me.episode(8), (i + 8) * HOUR);
    for (let n = 0; n < 10; n++) {
      const made = await me.ask({ id: me.episode([2, 7, 8][n % 3] ?? 1) });
      assert.equal(made.status, 201);
    }
  }
  const staff = await db.staff("support");
  const list = await call("GET /staff/tickets", null, staff);
  assert.deepEqual([list.status, list.cache], [200, "no-store"]);
  const items = rowsOf(list.body.items);
  const due = items.map((t) => time(t.dueAt));
  assert.equal(items.length, 50);
  assert.deepEqual(
    due,
    due.toSorted((a, b) => a - b),
  );
  assert.ok(new Set(due).size >= 15, "due times of many kinds");
  assert.equal(JSON.stringify(list.body).includes(WORDS), false);
  for (const { id } of people) assert.equal(JSON.stringify(list.body).includes(id), false);
});

/** Our staff's side of one ticket. @param {unknown} id */
function deskOf(id) {
  const page = `/staff/tickets/${String(id)}`;
  /** @typedef {import("../../../db/test/safety-kit.ts").Person} Person */
  return {
    read: (/** @type {Person} */ who) => call(`GET ${page}`, null, who),
    claim: (/** @type {Person} */ who, /** @type {number} */ version) =>
      call(`POST ${page}/claim`, { version }, who),
    say: (/** @type {Person} */ who, /** @type {object} */ words) =>
      call(`POST ${page}/answer`, words, who),
  };
}
const HINDI = { text: "आपका एपिसोड अब ठीक है।", language: "hi" };
const ENGLISH = { text: "Please send it again.", language: "en" };

test("answers in Hindi and in English reach the creator, from whoever has taken the ticket and has read its last line", async () => {
  const [me, a, b] = [await creator(world), await db.staff("support"), await db.staff("support")];
  const made = (await me.ask()).body;
  const { read, claim, say } = deskOf(made.id);
  const seen = await read(a);
  assert.deepEqual([seen.status, seen.cache], [200, "no-store"]);
  assert.deepEqual(rowsOf(seen.body.lines), rowsOf(made.lines));
  const { number, drama, episode, version } = seen.body;
  assert.deepEqual([number, drama, episode, version], [made.number, "T", 2, 1]);
  assert.equal(JSON.stringify(seen.body).includes(me.id), false, "no account id");

  assert.equal((await say(a, { ...HINDI, version: 1 })).status, 409, "nobody has taken it");
  assert.deepEqual((await claim(a, 1)).body, { version: 2 });
  assert.equal((await say(b, { ...HINDI, version: 2 })).status, 409, "somebody else is on it");
  assert.equal((await say(a, { ...HINDI, version: 1 })).status, 412, "an old page");
  assert.deepEqual((await say(a, { ...HINDI, version: 2 })).body, { version: 3 });
  assert.equal((await say(a, { ...HINDI, version: 2 })).status, 412, "the same answer sent twice");
  const own = `/me/studio/tickets/${String(made.id)}`;
  const more = { text: "Thank you, one more thing", language: "en" };
  assert.equal((await call(`POST ${own}/lines`, more, me)).body.state, "open");
  assert.deepEqual((await claim(b, 4)).body, { version: 5 });
  assert.equal((await say(b, { ...ENGLISH, version: 5 })).status, 200);
  const told = (await call(`GET ${own}`, null, me)).body;
  assert.deepEqual(
    rowsOf(told.lines).map((l) => [l.from, l.language, l.text]),
    [
      ["creator", "hi", WORDS],
      ["staff", "hi", HINDI.text],
      ["creator", "en", more.text],
      ["staff", "en", ENGLISH.text],
    ],
  );
  assert.equal(JSON.stringify(told).includes(a.id) || JSON.stringify(told).includes(b.id), false);
});

test("each look and each act is one line of the log with who, what, when, the ticket and its reason, and no word of it", async () => {
  const [me, a, b] = [await creator(world), await db.staff("support"), await db.staff("support")];
  const start = (await db.admin(LOG)).length;
  const { id } = (await me.ask()).body;
  const { read, claim, say } = deskOf(id);
  await read(a);
  await read(b);
  await say(b, { ...HINDI, version: 1 });
  await claim(a, 1);
  await say(a, { ...HINDI, version: 2 });
  const line = { case_id: id, subject: me.id, reason: "SAFETY_REVIEW", refused: false, now: true };
  const no = { act: "staff.refused", case_id: null, subject: id, refused: true, now: true };
  assert.deepEqual((await db.admin(LOG)).slice(start), [
    { staff_id: a.id, act: "ticket.read", ...line },
    { staff_id: b.id, act: "ticket.read", ...line },
    { staff_id: b.id, ...no, reason: "answerTicket_MOVE_REFUSED" },
    { staff_id: a.id, act: "ticket.claim", ...line },
    { staff_id: a.id, act: "ticket.answer", ...line },
  ]);
  for (const sql of ["update app.staff_log set reason = 'none'", "delete from app.staff_log"])
    await assert.rejects(db.as(a.id, sql), { code: "42501" }, "no staff member mends the log");
  const all = JSON.stringify(await db.admin("select l::text as row from app.staff_log l"));
  for (const word of [WORDS, "98765", HINDI.text, a.token])
    assert.equal(all.includes(word) || api.logs.join("\n").includes(word), false, word);
});

test("no sending route has a field for a person, and no id of another account is a place to write to", async () => {
  const [me, other] = [await creator(world), await creator(world)];
  const { id } = (await me.ask()).body;
  const sends = OPERATIONS.filter((o) => o.method === "post" && o.path.includes("/tickets"));
  assert.deepEqual(Object.fromEntries(sends.map((o) => [o.operationId, fieldsOf(o)])), {
    openTicket: ["id", "kind", "language", "reason", "text"],
    addToTicket: ["language", "text"],
    claimTicket: ["version"],
    answerTicket: ["language", "text", "version"],
  });
  for (const target of [me.id, me.d.channel, String(id)])
    for (const kind of ["channel", "drama", "episode"])
      assert.equal((await other.ask({ kind, id: target })).status, 404);
  // The people a ticket knows: who asked, who wrote a line, who added a file, who of our staff is on it. No receiver.
  const known = `select c.conrelid::regclass::text || '.' || a.attname as at from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'app.accounts'::regclass and c.conrelid::regclass::text like 'app.ticket%' order by 1`;
  assert.deepEqual(
    (await db.admin(known)).map((r) => r.at),
    [
      "app.ticket_files.account_id",
      "app.ticket_lines.account_id",
      "app.tickets.account_id",
      "app.tickets.handler_id",
    ],
  );
});

test("the database gives another account nothing of a ticket, and staff never handle one of their own channel", async () => {
  const [me, other] = [await creator(world), await creator(world)];
  const { id } = (await me.ask()).body;
  for (const table of ["tickets", "ticket_lines"]) {
    assert.deepEqual(await db.as(other.id, `select id from app.${table} where true`), []);
    for (const sql of [`delete from app.${table}`, `insert into app.${table} default values`])
      await assert.rejects(db.as(other.id, sql), { code: "42501" }, sql);
  }
  for (const act of [
    "ticket_say($1, 'en', 'hello')",
    "ticket_read($1)",
    "ticket_claim($1, 1)",
    "ticket_answer($1, 1, 'en', 'hello')",
  ])
    await assert.rejects(db.as(other.id, `select app.${act}`, [id]), { code: /^TS00[13]$/ }, act);
  assert.deepEqual(await db.as(other.id, "select * from app.ticket_desk()"), []);

  const both = await db.staff("support");
  await db.admin("update app.channels set owner_id = $2 where id = $1", [me.d.channel, both.id]);
  assert.equal((await deskOf(id).claim(both, 1)).status, 403);
  const lines = await db.admin("select id from app.ticket_lines where ticket_id = $1", [id]);
  assert.equal(lines.length, 1);
});

/** Hours from the question to the first answer, or how long it waits already. @type {[string, number, boolean][]} */
const MONTH = [
  ["hi", 1, true],
  ["hi", 3, true],
  ["hi", 23.9, true],
  ["hi", 30, true],
  ["en", 2, true],
  ["en", 5, true],
  ["en", 26, false],
  ["en", 1, false],
  ["en", 31 * 24, false], // older than the page
];

test("one page tells the time to the first answer over 30 days, in each language, and equals a count by hand", async () => {
  await db.admin("delete from app.tickets");
  const [me, staff] = [await creator(world), await db.staff("support")];
  // Only the time of the question moves; the answer keeps the time at which it was given.
  const back =
    "update app.tickets set opened_at = opened_at - make_interval(secs => $2) where id = $1";
  for (const [language, hours, answered] of MONTH) {
    const { id } = (await me.ask({ language })).body;
    if (answered) assert.equal((await answer(world, staff, { id })).status, 200);
    await db.admin(back, [id, hours * 3600]);
  }
  const page = await call("GET /staff/tickets/times", null, staff);
  assert.equal(page.status, 200);
  const { from, to, lines } = page.body;
  assert.equal(time(to) - time(from), 30 * 24 * HOUR);
  assert.ok(Math.abs(time(to) - Date.now()) < 60_000, "the page carries its date");
  const hours = (/** @type {unknown} */ minutes) => Math.round(Number(minutes) / 6) / 10;
  assert.deepEqual(
    rowsOf(lines).map(({ medianMinutes, slowestMinutes, ...line }) => ({
      ...line,
      hours: [hours(medianMinutes), hours(slowestMinutes)],
    })),
    [
      { language: "all", asked: 8, answered: 6, inDay: 5, late: 2, waiting: 1, hours: [4, 30] },
      { language: "en", asked: 4, answered: 2, inDay: 2, late: 1, waiting: 1, hours: [3.5, 5] },
      { language: "hi", asked: 4, answered: 4, inDay: 3, late: 1, waiting: 0, hours: [13.5, 30] },
    ],
  );
  const reviewer = await db.staff("reviewer");
  assert.equal((await call("GET /staff/tickets/times", null, reviewer)).status, 403);
  assert.equal((await call(`GET /staff/tickets/${randomUUID()}`, null, staff)).status, 404);
});
