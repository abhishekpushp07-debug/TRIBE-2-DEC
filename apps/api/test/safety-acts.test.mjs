// VD-706.01, VD-706.04: whatever is done to a creator's thing is told to them in the same step, or it does not happen.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";
import { ACTS, Desk, noticesOf, placeOf, SECOND } from "../../../db/test/safety-acts.ts";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";

const world = await served("acts");
const { db, call } = world;
after(world.close);
/** New people at the desk for each test: one person's 21st removal in an hour waits for a second yes. @type {Desk} */
let desk;
beforeEach(async () => {
  desk = await Desk.open(world);
});
const DAY = 86_400_000;
const STRIKE = { decision: "remove", strike: true };

/** @typedef {import("../../../db/test/safety-kit.ts").Drama} Drama */
/** What each kind is about, when it is not the episode. @type {Record<string, (d: Drama) => string[]>} */
const THING = {
  frozen: (d) => ["account", d.owner],
  channel_ended: (d) => ["channel", d.channel],
  labelled: (d) => ["drama", d.id],
  rated: (d) => ["drama", d.id],
};
/** A creator's things and everything ready for one act. @param {(desk: Desk, d: Drama) => Promise<() => Promise<{ status: number, body: Record<string, unknown> }>>} ready */
async function before(ready) {
  const { d, owner } = await desk.creator();
  const own = { ...d, owner: owner.id };
  return { d: own, owner, act: await ready(desk, own) };
}
/** The one notice of this kind. @param {import("../../../db/test/safety-kit.ts").Person} owner @param {string} kind */
async function only(owner, kind) {
  const [n, ...more] = await noticesOf(world, owner, kind);
  assert.ok(n, kind);
  assert.equal(more.length, 0, `${kind}: one notice`);
  return n;
}
/** From the act to the last moment of an appeal: to the end of that day in India, so up to one day more. @param {import("../../../db/test/safety-kit.ts").Row} n */
const daysOpen = (n) =>
  Math.floor((Date.parse(String(n.appealUntil)) - Date.parse(String(n.createdAt))) / DAY);
const YEAR = [365, 366];

test("eight kinds of decision and a claim: one notice each with the rule, the thing, the act and the last day to appeal", async () => {
  for (const [kind, { rule, ready }] of Object.entries(ACTS)) {
    const { d, owner, act } = await before(ready);
    assert.deepEqual(await noticesOf(world, owner, kind), [], `${kind}: nothing before the act`);
    assert.ok((await act()).status < 300, kind);
    const n = await only(owner, kind);
    const [targetKind, targetId] = (THING[kind] ?? (() => ["episode", placeOf(d)]))(d);
    assert.partialDeepStrictEqual(n, { rule, targetKind, targetId, episode: 3, second: SECOND });
    const open = daysOpen(n);
    const halfYear = kind === "warning" || kind === "strike";
    assert.ok(
      halfYear ? open >= 181 && open <= 184 : YEAR.includes(open),
      `${kind}: ${String(open)}`,
    );
  }
  const { d, owner, act } = await before((desk, d) => desk.claimed(placeOf(d)));
  assert.equal((await act()).status, 200);
  const n = await only(owner, "removed");
  assert.partialDeepStrictEqual(n, { rule: "copyright", targetId: placeOf(d), episode: 3 });
  assert.ok(YEAR.includes(daysOpen(n)));
});

/** Everything an act could have changed for one creator. @param {Drama} d @param {string} owner */
const marks = (d, owner) =>
  db.admin(
    `select (select count(*)::int from app.restrictions where owner_id = $1) as restrictions,
       (select count(*)::int from app.strikes where account_id = $1) as strikes,
       (select count(*)::int from app.notices where owner_id = $1) as notices,
       (select count(*)::int from app.inbox where account_id = $1) as entries,
       (select count(*)::int from app.reports where target_id = any ($2)) as reports,
       (select array_agg(state order by id) from app.cases where target_id = any ($2)) as cases,
       (select array_agg(held order by number) from app.episodes where drama_id = $3) as held,
       (select jsonb_agg(to_jsonb(x) - 'updated_at') from app.dramas x where id = $3) as drama,
       (select held from app.channels where id = $4) as channel`,
    [owner, [d.id, d.channel, owner, ...d.episodes], d.id, d.channel],
  );

test("a decision whose notice cannot be written answers 503 by name and changes nothing, all eight kinds and a claim", async () => {
  /** @param {Desk} at @param {Drama} d */
  const claim = (at, d) => at.claimed(placeOf(d));
  for (const [kind, { ready }] of Object.entries({ ...ACTS, claim: { ready: claim } })) {
    const { d, owner, act } = await before(ready);
    const was = await marks(d, owner.id);
    await db.admin("alter table app.notices add constraint planted check (false) not valid");
    const refused = await act();
    await db.admin("alter table app.notices drop constraint planted");
    assert.deepEqual([refused.status, refused.body.code], [503, "NOTICE_UNAVAILABLE"], kind);
    assert.deepEqual(await marks(d, owner.id), was, `${kind}: nothing changed`);
    assert.ok((await act()).status < 300, `${kind}: the same act goes through afterwards`);
  }
});

test("the place that staff name goes before a reporter's, and an episode of another creator is refused", async () => {
  const place = { second: 7 };
  const { d, owner, act } = await before((at, x) => {
    const seen = { ...place, episode: x.episodes[4] };
    return at.judged(placeOf(x), "violence", { decision: "remove", place: seen });
  });
  await act();
  assert.partialDeepStrictEqual(await only(owner, "removed"), {
    targetId: placeOf(d),
    episode: 5,
    second: 7,
  });
  const [other, senior] = [await desk.creator(), await db.staff("senior")];
  const was = await marks(other.d, other.owner.id);
  const label = { ai: true, reason: "own_look", place: { episode: d.episodes[0] } };
  const refused = await call(`POST /staff/dramas/${other.d.id}/label`, label, senior);
  assert.equal(refused.status, 404);
  assert.deepEqual(await marks(other.d, other.owner.id), was);
});

test("a case about a child tells its creator no accusation and no second", async () => {
  const { d, owner } = await desk.creator();
  assert.equal((await desk.report(placeOf(d), "child_safety")).status, 201);
  const n = await only(owner, "held");
  assert.partialDeepStrictEqual(n, { rule: "safety_review", episode: 3, second: null });
  assert.doesNotMatch(JSON.stringify(n), /child|1:05/);
});

test("a notice opens by its number to its owner alone: another creator 404, no session 401, an ended session 401", async () => {
  const { owner, act } = await before((at, d) =>
    at.judged(placeOf(d), "violence", { decision: "remove" }),
  );
  await act();
  const n = await only(owner, "removed");
  const door = `GET /me/notices/${String(n.id)}`;
  const mine = await call(door, null, owner);
  assert.deepEqual([mine.status, mine.cache], [200, "no-store"]);
  assert.partialDeepStrictEqual(mine.body, { id: n.id, rule: "violence", kind: "removed" });
  assert.equal(rowsOf(mine.body.lines).length, 1);

  const { owner: other } = await desk.creator();
  const answers = [door, `GET /me/notices/${randomUUID()}`].map((path) => call(path, null, other));
  const [stranger, unknown] = (await Promise.all(answers)).map(({ status, body }) => ({
    status,
    body: { ...body, correlationId: "" },
  }));
  assert.partialDeepStrictEqual(stranger, { status: 404, body: { code: "NOT_FOUND" } });
  assert.deepEqual(stranger, unknown, "a stranger cannot tell whether it exists");
  assert.equal((await call("GET /me/notices/1", null, owner)).status, 404);
  assert.equal((await call(door)).status, 401, "a guest");
  await db.admin("update app.sessions set revoked_at = now() where account_id = $1", [owner.id]);
  const ended = await call(door, null, owner);
  assert.deepEqual([ended.status, ended.body.code], [401, "SESSION_EXPIRED"]);
});

// VD-623 builds the team of a channel; here its function knows one editor and one viewer.
test("whoever has the right to a channel's notices opens them, without a number of the owner; a viewer role gets 404", async () => {
  const [editor, viewer] = [await db.person(), await db.person()];
  await db.admin(
    `create or replace function app.may_studio(p_channel uuid, p_wanted text) returns boolean language sql stable security definer set search_path = '' as
       $$ select p_wanted in ('read', 'notices') and app.me() = '${editor.id}' or p_wanted = 'read' and app.me() = '${viewer.id}' $$`,
  );
  const { owner, act } = await before((at, d) => at.judged(placeOf(d), "violence", STRIKE));
  assert.equal((await act()).status, 200);
  const n = await only(owner, "removed");
  const door = `GET /me/notices/${String(n.id)}`;
  const read = await call(door, null, editor);
  assert.partialDeepStrictEqual(read, { status: 200, body: { id: n.id, rule: "violence" } });
  assert.equal(rowsOf(read.body.lines).length, 1);
  assert.doesNotMatch(JSON.stringify(read.body), /phone|\+91|@/i);
  assert.equal((await call(door, null, viewer)).status, 404);
  assert.deepEqual((await call("GET /me/notices", null, editor)).body.items, [], "none is theirs");
  const appeal = await call(`POST ${door.slice(4)}/appeal`, { text: "for my friend" }, editor);
  assert.equal(appeal.status, 404, "the owner alone appeals");

  const { owner: frozen, act: freeze } = await before((at, d) =>
    Promise.resolve(() => at.report(placeOf(d), "underage")),
  );
  await freeze();
  const own = `GET /me/notices/${String((await only(frozen, "frozen")).id)}`;
  assert.equal(
    (await call(own, null, editor)).status,
    404,
    "a person's own matter is not the channel's",
  );
  assert.equal((await call(own, null, frozen)).status, 200);
});
