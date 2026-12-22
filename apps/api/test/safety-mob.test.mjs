// VD-705.03, VD-705.08: what an urgent report hides before anybody has looked, seen from the public address, and what a mob gets.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { inIndia } from "../../../db/test/safety-clock.ts";
import { TestSender, callsOf } from "../../../db/test/safety-minutes.ts";
import { Phones } from "../../../db/test/safety-phones.ts";
import { newEpisode, onShow, pageOf, report } from "../../../db/test/safety-public.ts";

const phones = new Phones();
const TICKETS = "synthetic-viewer-ticket-key-of-this-mob"; // used nowhere else
const env = { VIEWER_TICKET_KEYS: TICKETS, TRUST_PROXY_HOPS: "1" };
const { served, clock } = await phones.open("mob", env);
const { db, call, close } = served;
after(close);
const URGENT = ["intimate_image", "impersonation", "child_safety"];
let hosts = 0;
/** Another phone behind another address each time. */
const stranger = () => ({ address: `198.51.${String(hosts >> 8)}.${String(hosts++ & 255)}` });
/** The seconds that a phone and the edge together may go on showing an answer. @param {string | null} cache */
const kept = (cache) =>
  [...String(cache).matchAll(/(?:max-age|s-maxage|revalidate)=(\d+)/g)].reduce(
    (sum, [, s]) => sum + Number(s),
    0,
  );

/** One report by one stranger: what the page says before and after, and what the owner reads. @param {string} category */
async function hides(category) {
  const { d, owner } = await onShow(db);
  const before = await pageOf(served, d.id, 200);
  assert.equal(before.status, 200);
  assert.match(JSON.stringify(before.body), /Marker title.*marker-cover/);
  assert.equal((await report(served, d.id, { category, ...stranger() })).status, 201);
  const { status, body, ms } = await pageOf(served, d.id, 410);
  assert.deepEqual([status, body.code, body.reason], [410, "GONE", "unavailable"], category);
  assert.doesNotMatch(JSON.stringify(body), /marker|cover|review/i);
  assert.ok(ms / 1000 + kept(before.cache) < 60, `${String(ms)} ms, ${String(before.cache)}`);
  const { body: list } = await call("GET /me/notices", null, owner);
  const said = { kind: "held", en: { title: "Under review" }, hi: { title: "जाँच चल रही है" } };
  assert.partialDeepStrictEqual(list, { items: [said] });
}
test("ten reports of each urgent kind: the page is 410 within 60 seconds and says nothing of the drama, its owner reads that it is under review", async () => {
  for (const category of URGENT)
    await Promise.all(Array.from({ length: 10 }, () => hides(category)));
  assert.deepEqual(await db.admin("select from app.staff_members"), [], "nobody has looked");
});

/** Ten reports of one kind on one drama leave its page as it was. @param {string} category */
async function staysUp(category) {
  const { d } = await onShow(db);
  for (let i = 0; i < 10; i++)
    assert.equal((await report(served, d.id, { category, ...stranger() })).status, 201);
  assert.equal((await pageOf(served, d.id, 410)).status, 200, category);
}
test("ten reports of any other kind hide nothing", async () => {
  const others = await db.admin(
    "select category from app.clocks where open_to_all and category <> all ($1)",
    [URGENT],
  );
  assert.equal(others.length, 12);
  await Promise.all(others.map((c) => staysUp(String(c.category))));
});

/** A phone that takes a new guest id for every second item, always behind one address. @param {string[]} dramas */
async function mob(dramas) {
  const address = "203.0.113.7";
  const guests = new Set();
  let ticket = "";
  for (const [i, id] of dramas.entries()) {
    if (i % 2 === 0) {
      const made = await call("POST /viewer/ticket", {}, { address });
      assert.equal(made.status, 200);
      ticket = String(made.body.ticket);
      guests.add(ticket);
    }
    const sent = await report(served, id, { category: "intimate_image", ticket, address });
    assert.equal(sent.status, 201);
  }
  return guests.size;
}
/** @param {string[]} ids */
const hidden = async (ids) =>
  (await db.admin("select id from app.dramas where held and id = any ($1)", [ids])).map(
    (d) => d.id,
  );

test("one phone with 20 guest ids reports 40 dramas: 10 are hidden, for the other 30 a person is called within 2 minutes", async () => {
  const day = "2027-06-01";
  await clock.stop(inIndia(`${day} 22:00`));
  const staff = await phones.staff("reviewer");
  const made = [];
  for (let i = 0; i < 40; i++) made.push(await onShow(db));
  const ids = made.map((m) => m.d.id);
  assert.equal(await mob(ids), 20, "twenty guests");
  const down = await hidden(ids);
  assert.equal(down.length, 10);

  const calls = await callsOf(phones, {
    from: `${day} 22:00`,
    to: `${day} 22:03`,
    sender: new TestSender(),
  });
  const rows = await db.admin("select id, target_id from app.cases where target_id = any ($1)", [
    ids,
  ]);
  const target = new Map(rows.map((c) => [c.id, String(c.target_id)]));
  const called = calls.filter((c) => target.has(c.case)); // the rest is about the tests before
  const waiting = ids.filter((id) => !down.includes(id));
  assert.deepEqual(called.map((c) => target.get(c.case)).sort(), waiting.sort(), "each once");
  assert.ok(called.every((c) => c.who === staff.id && c.at <= "22:02"));
});

test("a drama that a person cleared stays up; when a new file of it comes out, the next report hides it again", async () => {
  await clock.stop(inIndia("2027-06-03 12:00"));
  const staff = await db.staff("reviewer");
  const made = await onShow(db);
  const { id } = made.d;
  const urgent = () => report(served, id, { category: "intimate_image", ...stranger() });
  await urgent();
  assert.deepEqual(await hidden([id]), [id]);
  const [c] = await db.admin("select id from app.cases where target_id = $1", [id]);
  const path = `POST /staff/cases/${String(c?.id)}`;
  await call(`${path}/claim`, { version: 1 }, staff);
  assert.equal(
    (await call(`${path}/decide`, { version: 2, decision: "no_breach" }, staff)).status,
    200,
  );
  assert.deepEqual(await hidden([id]), [], "cleared");
  await clock.stop(inIndia("2027-06-03 12:10"));
  await urgent();
  assert.deepEqual(await hidden([id]), [], "a cleared file stays up");
  await newEpisode(db, made);
  await clock.stop(inIndia("2027-06-03 12:20"));
  await urgent();
  assert.deepEqual(await hidden([id]), [id], "the new file has been seen by nobody");
});
