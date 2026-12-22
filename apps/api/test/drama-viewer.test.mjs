// VD-311 and VD-119: who gets which viewer ticket, what it says, and the age step of a device.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { test } from "node:test";
import { ticketDesk } from "../dist/src/drama/watch/ticket.js";
import { api, member, creator, post, ticketFor, open } from "../../../db/test/viewer-lab.ts";
import {
  KEY,
  admin,
  newAccount,
  newDrama,
  boot,
  ms,
  uuid,
  read,
  refusal,
  built,
  FOREVER,
  span,
} from "../../../db/test/drama-lab.ts";

const NEXT = randomBytes(32).toString("hex");

test("a guest gets a new id, keeps it on renewal, and a member's ticket names the account", async () => {
  const [a, b] = [await ticketFor(), await ticketFor()];
  assert.deepEqual([a.kind, a.paused, a.age_confirmed], ["guest", false, false]);
  assert.notEqual(open(a.ticket).viewer, open(b.ticket).viewer);
  const again = await ticketFor({ ticket: a.ticket });
  assert.equal(open(again.ticket).viewer, open(a.ticket).viewer);
  const hours = (ms(a.expires_at) - ms(a.now)) / 3_600_000;
  assert.ok(hours > 18.99 && hours <= 24, `${hours} hours`); // drawn: VD-310.07
  const mine = await ticketFor({ who: member, ticket: a.ticket });
  assert.equal(mine.kind, "member");
  assert.equal(open(mine.ticket).viewer, member.id);
  const out = await ticketFor({ ticket: mine.ticket });
  assert.equal(out.kind, "guest", "a member's ticket without the session makes a new guest");
  assert.notEqual(open(out.ticket).viewer, member.id);
});

test("an ended session gets no ticket, a changed ticket is nobody, and both keys work during a rotation", async () => {
  const gone = await newAccount();
  await admin.query("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [
    gone.id,
  ]);
  const ended = await post("/api/v1/viewer/ticket", { who: gone });
  assert.deepEqual(await refusal(ended), [401, "SESSION_EXPIRED"]);
  const { ticket } = await ticketFor();
  for (let i = 0; i < ticket.length; i++) {
    const other = ticket[i] === "A" ? "B" : "A";
    assert.equal(
      open([ticket.slice(0, i), other, ticket.slice(i + 1)].join("")),
      null,
      `character ${i}`,
    );
  }
  for (const text of [
    "",
    "x",
    ticket.slice(1),
    `${String(ticket)}A`,
    "é".repeat(56),
    "A".repeat(56),
  ])
    assert.equal(open(text), null);
  assert.equal(open(ticket, NEXT), null, "another key");
  assert.equal(
    open(ticket, `${NEXT},${KEY}`).viewer,
    open(ticket).viewer,
    "the old key still opens it",
  );
  const rotated = await boot({ VIEWER_TICKET_KEYS: `${NEXT},${KEY}` });
  const renewed = await ticketFor({ ticket }, rotated);
  await rotated.stop();
  assert.equal(
    open(renewed.ticket, NEXT).viewer,
    open(ticket).viewer,
    "the renewed one is made with the new key",
  );
});

test("two keys whose names begin with the same byte: the old tickets hold during the change", () => {
  const first = (/** @type {string} */ key) => createHash("sha256").update(key).digest()[0];
  let twin = "";
  for (let i = 0; twin === "" || first(twin) !== first(KEY); i++) twin = `${NEXT}${i}`;
  const [old, both] = [ticketDesk(KEY), ticketDesk(`${twin},${KEY}`)];
  const expires = Math.floor(Date.now() / 1000) + 60;
  const claims = { viewer: uuid(), member: false, grown: false, beacons: 1, expires };
  assert.deepEqual(both.live(old.make(claims)), claims);
  assert.deepEqual(both.live(ticketDesk(twin).make(claims)), claims);
  assert.equal(both.live(ticketDesk(NEXT).make(claims)), null);
});

test("an old guest ticket opens nothing but still brings the guest back for 90 days", () => {
  const desk = ticketDesk(KEY);
  const viewer = uuid();
  const now = Math.floor(Date.now() / 1000);
  const make = (/** @type {number} */ expires) =>
    desk.make({ viewer, member: false, grown: true, beacons: 5000, expires });
  assert.deepEqual(desk.read(make(now + 60)), {
    viewer,
    member: false,
    grown: true,
    beacons: 5000,
    expires: now + 60,
  });
  assert.equal(desk.live(make(now - 1)), null);
  assert.equal(desk.live(make(now + 60))?.viewer, viewer);
  assert.equal(desk.guest(make(now - 89 * 86_400))?.viewer, viewer);
  assert.equal(desk.guest(make(now - 91 * 86_400)), null);
  assert.equal(
    desk.guest(desk.make({ viewer, member: true, grown: false, beacons: 1, expires: now + 60 })),
    null,
  );
});

test("the ticket's answer says whether history is paused, and the ticket holds no place and no address", async () => {
  await span(member.id, "pause", [0, FOREVER]);
  const paused = await ticketFor({
    who: member,
    headers: { "cloudfront-viewer-country": "IN", "cloudfront-viewer-country-region": "MH" },
  });
  assert.equal(paused.paused, true);
  assert.deepEqual(Object.keys(open(paused.ticket)).sort(), [
    "beacons",
    "expires",
    "grown",
    "member",
    "viewer",
  ]);
});

test("one person cannot use up an address for everybody behind it: after 3,000 new guests in an hour the next ones get a small budget, not a refusal", async () => {
  const { Mint } = await built("apps/api/dist/src/drama/watch/viewer.js");
  const mint = new Mint();
  for (let i = 0; i < 3000; i++) assert.equal(mint.records("one address"), 8000);
  assert.equal(mint.records("one address"), 500, "four hours of watching a day");
  assert.equal(mint.records("another"), 8000);
  // A home or a phone owns a whole /64, however its address is written.
  for (let i = 0; i < 3000; i++) mint.records(`2001:db8::${i.toString(16)}`);
  assert.equal(mint.records("2001:0db8:0:0:5::9"), 500);
  assert.equal(mint.records("2001:db8:0:1::9"), 8000);
  assert.equal(open((await ticketFor()).ticket).beacons, 8000);
});

const adult = await newDrama(creator.id, { released: 7, rating: "UA16" });
const ADULT = `/api/v1/dramas/${String(adult.id)}/pass`;
/** The episodes a pass opens. @param {any} more */
const opened = async (more) =>
  (await read(await post(ADULT, more))).episodes.map((/** @type {any} */ e) => e.number);
/** A ticket whose device did the age step. */
const grown = (more = {}) => ticketFor({ ...more, body: { age_confirmed: true } });

test("UA16: one age step per device opens the free episodes for a guest, and only then", async () => {
  const plain = await newDrama(creator.id, { released: 6 });
  const before = await ticketFor();
  assert.deepEqual(await refusal(await post(ADULT)), [401, "NOT_AUTHENTICATED"]);
  const early = await post(ADULT, { ticket: before.ticket });
  assert.deepEqual(await refusal(early), [403, "AGE_CHECK_REQUIRED"]);
  const { ticket, age_confirmed } = await grown({ ticket: before.ticket });
  assert.equal(age_confirmed, true);
  assert.equal(open(ticket).viewer, open(before.ticket).viewer);
  const guest = await read(await post(ADULT, { ticket }));
  assert.equal(guest.passes.length, 5, "one pass per free episode, none for the drama");
  assert.ok(!JSON.stringify(guest).includes(adult.episodes[5].package));
  assert.deepEqual(await opened({ ticket }), [1, 2, 3, 4, 5]);
  assert.deepEqual(
    await refusal(await post(`/api/v1/dramas/${String(plain.id)}/pass`, { ticket })),
    [401, "NOT_AUTHENTICATED"],
    "other dramas have public addresses",
  );
  const wrong = await post("/api/v1/viewer/ticket", { body: { age_confirmed: "yes" } });
  assert.deepEqual(await refusal(wrong), [400, "VALIDATION_FAILED"]);
});

test("UA16 for a member: the step holds across a sign-in, a grant does not skip it, the owner needs none", async () => {
  const none = await post(ADULT, { who: member });
  assert.deepEqual(await refusal(none), [403, "AGE_CHECK_REQUIRED"]);
  const { ticket } = await grown();
  const mine = await ticketFor({ who: member, ticket });
  assert.equal(mine.age_confirmed, true);
  const both = { who: member, ticket: mine.ticket };
  assert.deepEqual(await opened(both), [1, 2, 3, 4, 5]);
  await admin.query(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', $3)",
    [member.id, adult.id, uuid()],
  );
  assert.equal((await opened(both)).length, 7);
  const still = await post(ADULT, { who: member });
  assert.deepEqual(await refusal(still), [403, "AGE_CHECK_REQUIRED"]);
  assert.equal((await opened({ who: creator })).length, 7);
});

test("UA16: a guest who was cut off keeps the five free episodes and gets nothing else", async () => {
  const { ticket } = await grown();
  await admin.query(
    "insert into app.pass_blocks (viewer_id, case_ref, reason) values ($1, 'CASE-3', 'SHARED_PASS')",
    [open(ticket).viewer],
  );
  assert.deepEqual(await opened({ ticket }), [1, 2, 3, 4, 5]);
  const locked = await newDrama(creator.id, { released: 6 });
  const other = `/api/v1/dramas/${String(locked.id)}/pass`;
  assert.deepEqual(await refusal(await post(other, { ticket })), [403, "FORBIDDEN"]);
});

test("without keys there are no tickets; a short key stops the boot by name; no ticket reaches the log", async () => {
  const off = await boot({ VIEWER_TICKET_KEYS: "" });
  assert.deepEqual(await refusal(await post("/api/v1/viewer/ticket", {}, off)), [
    503,
    "PLAYBACK_UNAVAILABLE",
  ]);
  await off.stop();
  for (const keys of ["short", `${KEY},`, `${KEY},${NEXT},${KEY}`]) {
    const bad = await boot({ VIEWER_TICKET_KEYS: keys });
    assert.equal(await bad.exited, 1);
    assert.match(bad.logs.join("\n"), /Invalid VIEWER_TICKET_KEYS/u);
  }
  const { ticket } = await ticketFor();
  const out = api.logs.join("\n");
  assert.ok(!out.includes(ticket) && !out.includes(KEY) && !out.includes(open(ticket).viewer));
});
