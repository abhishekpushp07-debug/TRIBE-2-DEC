// VD-705.06: three hours from the arrival of an order to the proof, and what happens to an order that lacks a part.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { inIndia } from "../../../db/test/safety-clock.ts";
import { TestSender, callsOf } from "../../../db/test/safety-minutes.ts";
import { Registry } from "../../../db/test/safety-orders.ts";

const desk = await Registry.open("orders");
after(() => desk.close());
const { served, clock } = desk.phones.world;
const { db, call } = served;
/** @param {string} day @param {number} minute */
const at = (day, minute) => new Date(inIndia(`${day} 10:00`).getTime() + minute * 60_000);
const HOURS_3 = 3 * 3_600_000;

test("ten full orders of one moment, worked off one after the other: all removed and proved within 3 hours", async () => {
  const day = "2027-05-03";
  await clock.stop(at(day, 0));
  const staff = await db.staff("senior");
  const orders = [];
  for (let i = 0; i < 10; i++) {
    await clock.stop(at(day, i * 15));
    const order = await desk.enter(staff, at(day, 0));
    assert.deepEqual([order.first.body.missing, order.missing], [["papers"], []]);
    await desk.remove(staff, order);
    await desk.edge(at(day, i * 15), false);
    await desk.edge(at(day, i * 15 + 1), false); // the supplier still works on it
    const [open] = await desk.times([order]);
    assert.equal(open?.proved_at, null, "not proved before the supplier says so");
    await desk.edge(at(day, i * 15 + 2), true);
    orders.push(order);
  }
  const times = await desk.times(orders);
  assert.equal(times.length, 10);
  for (const t of times) {
    assert.equal(Number(t.decide_by), Number(at(day, 0)) + HOURS_3);
    assert.equal(t.in_time, true);
    assert.ok(Number(t.proved_at) > Number(t.decided_at));
    assert.ok(Number(t.proved_at) <= Number(t.decide_by), "proved within the 3 hours");
  }
  for (const { drama } of orders) {
    const page = await call(`GET /public/dramas/${drama}`);
    assert.deepEqual([page.status, page.body.reason], [410, "legal"]);
  }
});

test("five orders that lack one part each: the part is named, a person is called after 5 minutes, and the 3 hours run on", async () => {
  const day = "2027-05-04";
  await clock.stop(at(day, 0));
  const staff = await desk.phones.staff("senior");
  /** @type {import("../../../db/test/safety-orders.ts").Part[]} */
  const parts = ["number", "officer", "law", "links", "papers"];
  const orders = [];
  for (const part of parts) {
    const order = await desk.enter(staff, at(day, 0), part);
    assert.deepEqual(order.missing, [part]);
    orders.push(order);
  }
  const due = async () => (await desk.times(orders)).map((t) => Number(t.due_at));
  const three = parts.map(() => Number(at(day, 0)) + HOURS_3);
  assert.deepEqual(await due(), three);

  const sender = new TestSender();
  const early = await callsOf(desk.phones, { from: `${day} 10:00`, to: `${day} 10:05`, sender });
  assert.deepEqual(early, []);
  const all = await callsOf(desk.phones, { from: `${day} 10:05`, to: `${day} 10:20`, sender });
  const calls = all.filter((c) => c.alert === "order");
  assert.deepEqual(calls.map((c) => c.case).sort(), orders.map((o) => o.id).sort());
  assert.ok(calls.every((c) => c.at === "10:05" && c.who === staff.id));
  assert.deepEqual(await due(), three, "nobody gets more time");

  const [first, , , , last] = orders;
  assert.ok(first !== undefined && last !== undefined);
  const about = { kind: "drama", id: first.drama, receivedAt: at(day, 60).toISOString() };
  const rest = await call("POST /staff/orders", { ...about, number: "W.P. 45/2027" }, staff);
  assert.deepEqual([rest.status, rest.body], [201, { caseId: first.id, missing: [] }]);
  assert.deepEqual(await desk.paper(staff, last.id), []);
  const { body } = await call(`GET /staff/cases/${last.id}`, null, staff);
  assert.partialDeepStrictEqual(body, { order: { papers: [{ type: "application/pdf" }] } });
  assert.deepEqual(await due(), three, "and a later date of arrival gives none either");
});

test("a paper of no order, of a stranger, of a member, and one that is too large get no address", async () => {
  const staff = await db.staff("reviewer");
  const order = await desk.enter(staff, at("2027-05-04", 0), "papers");
  const paper = { sha256: "a".repeat(64), bytes: 9, type: "application/pdf" };
  const path = `POST /staff/orders/${order.id}/papers`;
  const nowhere = `POST /staff/orders/${order.drama}/papers`;
  const member = await db.person();
  const answers = [
    await call(nowhere, paper, staff),
    await call(path, paper),
    await call(path, paper, member),
    await call(path, paper, await db.staff("admin")),
    await call(path, { ...paper, bytes: 20 * 1024 ** 2 + 1 }, staff),
    await call(path, { ...paper, type: "text/html" }, staff),
  ];
  assert.deepEqual(
    answers.map((a) => a.status),
    [404, 401, 404, 403, 400, 400],
  );
  assert.ok(answers.every((a) => a.body.upload === undefined));
});
