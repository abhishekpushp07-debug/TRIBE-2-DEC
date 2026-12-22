// VD-706.03, VD-706.05: a notice waits for no sender and no hour; one act is one notice and one push, however many things it met.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { inIndia } from "../../../db/test/safety-clock.ts";
import { removal, rowsOf } from "../../../db/test/safety-kit.ts";
import { TestSender, pushes, reached } from "../../../db/test/safety-minutes.ts";
import { Phones } from "../../../db/test/safety-phones.ts";

const phones = new Phones();
const { served, clock } = await phones.open("told");
const { db, call, close } = served;
after(close);
/** @typedef {import("../../../db/test/safety-phones.ts").Rung} Rung */

/** @param {string} path @param {Rung} who */
const read = async (path, who) => (await call(`GET ${path}`, null, who.owner)).body;
/** The rows of a list, or of the lines of one notice. @param {string} path @param {Rung} who */
const list = async (path, who) => {
  const { items, lines } = await read(path, who);
  return rowsOf(items ?? lines);
};
/** Everything a person can say no to. @param {Rung} who */
async function noToAll({ owner }) {
  for (const purpose of ["messages", "suggestions", "research", "offers"])
    await db.as(owner.id, "select app.consent($1, false, 1, 'hi', now())", [purpose]);
}

test("all choices at no, no sender, 2 at night: the inbox has it at once, and the appeal works before any push", async () => {
  await clock.set(inIndia("2027-03-10 02:00"));
  const who = await phones.creator();
  await noToAll(who);
  await clock.stop(inIndia("2027-03-10 02:00"));
  await removal(db, { drama: who.d });
  const [entry, ...more] = await list("/me/inbox", who);
  assert.partialDeepStrictEqual(entry, { kind: "decision", note: "violence", new: true });
  assert.equal(more.length, 0);
  assert.equal(Date.parse(String(entry?.created_at)), inIndia("2027-03-10 02:00").getTime());
  const door = `/me/notices/${String(entry?.id)}`;
  assert.partialDeepStrictEqual(await read(door, who), { kind: "removed", appeal: "possible" });

  assert.deepEqual(
    await pushes(phones, { from: "2027-03-10 02:00", to: "2027-03-10 02:05", sender: null }),
    [],
  );
  const appeal = await call(`POST ${door}/appeal`, { text: "please look again" }, who.owner);
  assert.equal(appeal.status, 201);
  assert.equal((await read(door, who)).appeal, "open");
  assert.deepEqual(
    await pushes(phones, { from: "2027-03-10 02:05", to: "2027-03-10 07:00", sender: null }),
    [],
  );

  const sender = new TestSender();
  const rang = await pushes(phones, { from: "2027-03-10 07:00", to: "2027-03-10 12:00", sender });
  assert.equal(rang.length, 1, "one push");
  const [from, to] = [inIndia("2027-03-10 08:00"), inIndia("2027-03-10 08:31")];
  assert.ok(
    rang.every((at) => at >= from && at <= to),
    `at ${String(rang[0])}`,
  );
  const [push] = sender.sent;
  assert.equal(push?.device, who.phone);
  assert.deepEqual(push.data, { kind: "decision", notice_id: entry?.id }, "no rule and no title");
});

test("a sender that is still down at 8 loses nothing: one push when it returns", async () => {
  await clock.set(inIndia("2027-03-11 02:00"));
  const who = await phones.creator();
  await removal(db, { drama: who.d });
  assert.deepEqual(
    await pushes(phones, { from: "2027-03-11 02:00", to: "2027-03-11 09:30", sender: null }),
    [],
  );
  const sender = new TestSender();
  const rang = await pushes(phones, { from: "2027-03-11 09:30", to: "2027-03-11 12:00", sender });
  assert.equal(rang.length, 1);
  assert.deepEqual(reached(sender), [who.phone]);
});

/** A drama of so many episodes in the hands of a creator. @param {number} episodes @param {Rung} who */
async function give(episodes, { owner }) {
  const d = await db.drama(episodes, episodes);
  await db.admin("update app.dramas set owner_id = $2 where id = $1", [d.id, owner.id]);
  await db.admin("update app.episodes set owner_id = $2 where drama_id = $1", [d.id, owner.id]);
  return d.episodes;
}
/** One notice with this many lines, one entry in the inbox; its lines. @param {Rung} who @param {number} count */
async function oneNotice(who, count) {
  const [notice, ...others] = await list("/me/notices", who);
  assert.equal(others.length, 0, "one notice");
  assert.partialDeepStrictEqual(notice, { kind: "held", count });
  assert.match(JSON.stringify(notice?.en), new RegExp(`and ${String(count - 1)} more`));
  assert.equal((await list("/me/inbox", who)).length, 1, "one entry");
  const lines = await list(`/me/notices/${String(notice?.id)}`, who);
  for (const line of lines)
    assert.partialDeepStrictEqual(line, { targetKind: "episode", drama: "T" });
  assert.ok(lines.every((line) => Number(line.episode) > 0));
  return lines.map((line) => String(line.targetId));
}
test("40 episodes in 3 dramas of 2 creators held in one act: 2 notices with 40 lines in all, 2 pushes", async () => {
  await clock.set(inIndia("2027-03-12 12:00"));
  const [one, two] = [await phones.creator(), await phones.creator()];
  const first = [...(await give(13, one)), ...(await give(14, one))];
  const second = await give(13, two);
  const all = [...first, ...second];
  assert.equal(all.length, 40);
  const hold =
    "select app.restrict('episode', e, 'hold', 'match', 'copyright', null) from unnest($1::uuid[]) e";
  await db.worker(hold, [all]);
  assert.deepEqual((await oneNotice(one, 27)).sort(), first.sort());
  assert.deepEqual((await oneNotice(two, 13)).sort(), second.sort());
  const sender = new TestSender();
  await pushes(phones, { from: "2027-03-12 12:01", to: "2027-03-12 12:10", sender });
  assert.deepEqual(reached(sender), [one.phone, two.phone].sort());
});

/** Four episodes of a creator removed in one act; the door of the notice. @param {Rung} who */
async function fourRemoved(who) {
  const some = who.d.episodes.slice(0, 4);
  for (const id of some) await db.report(id, "violence", { kind: "episode" });
  const { id: staff } = await db.staff("senior");
  const claim = "select app.case_claim(id, version) from app.cases where target_id = any ($1)";
  await db.as(staff, claim, [some]);
  const remove = "select app.case_decide(id, version, 'remove', false) from app.cases";
  await db.as(staff, `${remove} where target_id = any ($1)`, [some]);
  const [n, ...more] = await list("/me/notices", who);
  assert.deepEqual([n?.count, more.length], [4, 0]);
  return `/me/notices/${String(n?.id)}`;
}
test("an appeal names one line or all that are left, and wins that line back alone", async () => {
  await clock.set(inIndia("2027-03-13 12:00"));
  const who = await phones.creator();
  const door = await fourRemoved(who);
  const text = "please look at this one again";
  /** @param {object} body @param {import("../../../db/test/safety-kit.ts").Person} [by] */
  const appeal = async (body, by = who.owner) => {
    const { status, body: said } = await call(`POST ${door}/appeal`, body, by);
    return status === 201 ? [status, said.lines] : [status];
  };
  const [, line] = await list(door, who);
  assert.deepEqual(await appeal({ text, line: randomUUID() }), [404], "a line of nobody");
  assert.deepEqual(await appeal({ text, line: line?.id }, await db.person()), [404]);
  assert.deepEqual(await appeal({ text, line: line?.id }), [201, 1]);
  assert.deepEqual(await appeal({ text, line: line?.id }), [409], "once");
  const states = (await list(door, who)).map((l) => String(l.appeal)).sort();
  assert.deepEqual(states, ["open", "possible", "possible", "possible"]);

  const { id: second } = await db.staff("senior");
  await db.as(second, "select app.appeal_decide(id, 'overturned') from app.appeal_list()");
  const held = "select id from app.episodes where drama_id = $1 and held";
  const still = (await db.admin(held, [who.d.id])).map((r) => String(r.id));
  const others = who.d.episodes.slice(0, 4).filter((id) => id !== line?.targetId);
  assert.deepEqual(still.sort(), others.sort());
  assert.deepEqual(await appeal({ text }), [201, 3], "all that are left");
  assert.deepEqual(await appeal({ text }), [409]);
});
