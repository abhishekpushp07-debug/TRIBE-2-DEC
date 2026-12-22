// VD-624.06: a creator without an answer asks our staff. The ticket has a number, its drama and episode, a state and a due time.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf, shown } from "../../../db/test/safety-kit.ts";
import { answer, creator, HOUR, plan, time, WORDS } from "../../../db/test/ticket-kit.ts";

const world = await served("tickets");
const { db, call, close } = world;
after(close);
const count = async (table = "tickets") =>
  Number((await db.admin(`select count(*) as n from app.${table}`))[0]?.n);

test("from a held episode: a number after the save, drama and episode filled in, open, due in 24 hours; a second send makes no second ticket", async () => {
  const me = await creator(world);
  await db.admin("update app.episodes set held = true where id = $1", [me.episode(2)]);
  const key = randomUUID();
  const made = await me.ask({}, key);
  assert.equal(made.status, 201);
  const { id, number, openedAt, dueAt, lines, ...rest } = made.body;
  assert.deepEqual(rest, {
    reason: "SAFETY_REVIEW",
    language: "hi",
    state: "open",
    dramaId: me.d.id,
    drama: "T",
    episodeId: me.episode(2),
    episode: 2,
    files: [],
  });
  assert.equal(time(dueAt) - time(openedAt), 24 * HOUR);
  assert.deepEqual(lines, [{ from: "creator", language: "hi", text: WORDS, at: openedAt }]);
  const [row] = await db.admin(
    "select number::int as number, state from app.tickets where id = $1",
    [id],
  );
  assert.deepEqual(row, { number, state: "open" });
  assert.ok(Number(number) > 0);

  const again = await me.ask({}, key);
  assert.deepEqual([again.status, again.body], [201, made.body]);
  assert.equal((await me.ask({ text: "Another question" }, key)).status, 409);
  assert.equal(await count(), 1);
  const read = await call(`GET /me/studio/tickets/${String(id)}`, null, me);
  assert.deepEqual([read.status, read.cache, read.body], [200, "no-store", made.body]);
});

test("a ticket about today's release is due before it and stands first in both lists", async () => {
  const me = await creator(world);
  const [usual, soon, close20, far, drama] = [
    await me.ask(),
    await plan(world, me.episode(7), 5 * HOUR),
    0.3 * HOUR,
    72 * HOUR,
    { kind: "drama", id: me.d.id },
  ];
  const today = await me.ask({ id: me.episode(7), reason: "VIDEO_NOT_READY" });
  const inFour = time(today.body.dueAt) - time(today.body.openedAt);
  assert.ok(Math.abs(inFour - 4 * HOUR) < 5000, `due in ${inFour} ms`);
  assert.ok(time(today.body.dueAt) < soon);
  for (const list of [
    await call(`GET /me/studio/tickets?channel=${me.d.channel}`, null, me),
    await call("GET /staff/tickets", null, await db.staff("support")),
  ]) {
    const ids = rowsOf(list.body.items).map((t) => t.id);
    assert.deepEqual([ids[0], ids.includes(usual.body.id)], [today.body.id, true]);
  }
  // About the drama as a whole: its next planned release counts.
  const whole = await me.ask(drama);
  assert.deepEqual([whole.body.episodeId, whole.body.episode], [null, null]);
  assert.ok(time(whole.body.dueAt) < soon);
  const at = await plan(world, me.episode(8), close20);
  const last = await me.ask({ id: me.episode(8) });
  assert.ok(time(last.body.dueAt) < at && time(last.body.dueAt) > time(last.body.openedAt));
  await plan(world, me.episode(8), far);
  const late = await me.ask({ id: me.episode(8) });
  assert.equal(time(late.body.dueAt) - time(late.body.openedAt), 24 * HOUR);
});

test("a second account, whoever lost the channel, and nobody: no door opens and the answer never tells that the ticket exists", async () => {
  const [me, other] = [await creator(world), await creator(world)];
  const { id } = (await me.ask()).body;
  const line = { text: "Hello again", language: "en" };
  const about = { kind: "episode", reason: "OTHER", text: "Hello again", language: "en" };
  /** @param {string} ticket @param {string} channel @param {string} episode @returns {[string, object | null][]} */
  const doors = (ticket, channel, episode) => [
    [`GET /me/studio/tickets/${ticket}`, null],
    [`GET /me/studio/tickets?channel=${channel}`, null],
    [`POST /me/studio/tickets/${ticket}/lines`, line],
    ["POST /me/studio/tickets", { ...about, id: episode }],
    ["POST /me/studio/tickets", { ...about, kind: "drama", id: episode }],
    ["POST /me/studio/tickets", { ...about, kind: "channel", id: channel }],
  ];
  const before = [await count(), await count("ticket_lines")];
  const [mine, unknown] = [
    doors(String(id), me.d.channel, me.episode(2)),
    doors(randomUUID(), randomUUID(), randomUUID()),
  ];
  for (const [i, [route, body]] of mine.entries()) {
    assert.equal((await call(route, body)).status, 401, route);
    const [strange, nothing] = [
      await call(route, body, other),
      await call(unknown[i]?.[0] ?? "", unknown[i]?.[1] ?? null, other),
    ];
    assert.deepEqual([strange.status, shown(strange)], [404, shown(nothing)], route);
  }
  await db.admin("update app.channels set owner_id = $2 where id = $1", [
    other.d.channel,
    (await db.person()).id,
  ]);
  await db.admin("update app.channels set owner_id = $2 where id = $1", [me.d.channel, other.id]);
  for (const [route, body] of mine.filter(([, sent]) => sent === null || "text" in sent))
    assert.equal((await call(route, body, me)).status, 404, `${route} after the channel was lost`);
  await db.admin("update app.sessions set revoked_at = now() where account_id = $1", [other.id]);
  for (const [route, body] of mine) assert.equal((await call(route, body, other)).status, 401);
  assert.deepEqual([await count(), await count("ticket_lines")], before);
});

test("ten may be open: of five sent at once beside nine one is taken; an answer makes room, and a line opens a ticket again", async () => {
  const me = await creator(world);
  const open = [];
  for (let i = 0; i < 9; i++) open.push((await me.ask()).body);
  const five = await Promise.all([1, 2, 3, 4, 5].map(() => me.ask()));
  assert.deepEqual(five.map((r) => r.status).sort(), [201, 409, 409, 409, 409]);
  assert.ok(five.every((r) => r.status === 201 || r.body.code === "LIST_LIMIT"));
  const own = `GET /me/studio/tickets?channel=${me.d.channel}`;
  assert.equal(rowsOf((await call(own, null, me)).body.items).length, 10);

  const staff = await db.staff("support");
  assert.equal((await answer(world, staff, { id: open[0]?.id })).status, 200);
  const door = `/me/studio/tickets/${String(open[0]?.id)}`;
  const answered = (await call(`GET ${door}`, null, me)).body;
  assert.equal(answered.state, "answered");
  assert.deepEqual(
    rowsOf(answered.lines).map((l) => [l.from, l.text]),
    [
      ["creator", WORDS],
      ["staff", "हमने देख लिया।"],
    ],
  );
  /** @param {string} text */
  const say = (text) => call(`POST ${door}/lines`, { text, language: "hi" }, me);
  await db.admin("update app.tickets set due_at = now() - interval '2 days' where id = $1", [
    open[0]?.id,
  ]);
  const back = await say("अब भी नहीं चला");
  assert.deepEqual([back.status, back.body.state], [201, "open"]);
  assert.ok(Math.abs(time(back.body.dueAt) - Date.now() - 24 * HOUR) < 60_000, "a new due time");
  assert.equal((await me.ask()).status, 409, "ten are open again");
  // A line in an open ticket needs no room; it opens nothing.
  assert.equal((await say("और एक बात")).status, 201);
  assert.equal((await answer(world, staff, { id: open[1]?.id })).status, 200);
  assert.equal((await me.ask()).status, 201);
  const closed = `/me/studio/tickets/${String(open[1]?.id)}/lines`;
  const more = await call(`POST ${closed}`, { text: "फिर से", language: "hi" }, me);
  assert.deepEqual([more.status, more.body.code], [409, "LIST_LIMIT"]);
});

test("wrong input is refused by its name and nothing is saved; an unknown reason is kept as OTHER", async () => {
  const me = await creator(world);
  const before = await count();
  const wrong = {
    kind: "comment",
    id: "7",
    language: "ta",
    reason: "call 98765",
    text: "x".repeat(2001),
    to: me.id,
  };
  for (const [field, value] of [...Object.entries(wrong), ["text", "  "]]) {
    const r = await me.ask({ [field]: value });
    assert.equal(r.status, 400, field);
    // A field that no question has is an issue of the whole body.
    const path = field === "to" ? "(root)" : field;
    assert.deepEqual(
      rowsOf(r.body.issues).map((i) => i.path),
      [path],
    );
  }
  for (const query of ["", "?channel=7", `?channel=${me.d.channel}&channel=${me.d.channel}`])
    assert.equal((await call(`GET /me/studio/tickets${query}`, null, me)).status, 400, query);
  assert.equal((await me.ask({}, "short")).status, 400);
  assert.equal(await count(), before);
  assert.equal((await me.ask({ reason: "A_CODE_WE_DO_NOT_KNOW" })).body.reason, "OTHER");
  assert.equal((await me.ask({ reason: "NOT_VERTICAL" })).body.reason, "NOT_VERTICAL");
});
