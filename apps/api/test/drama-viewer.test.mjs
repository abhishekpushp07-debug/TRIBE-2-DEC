// VD-311 and VD-506: the viewer ticket, checked without the database, the age step for UA16, and guest history at sign-in.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { after, before, test } from "node:test";
import pg from "pg";
import * as fixtures from "@tribe/fixtures";
import { adminClient, cloneDb, urls } from "../../../db/testdb.mjs";
import { startApi } from "../dist/test/harness.js";

const TICKET = new URL("../dist/src/drama/watch/ticket.js", import.meta.url);
const KEYS = [randomBytes(32).toString("hex"), randomBytes(32).toString("hex")];
const EDGE = { EDGE_SUPPLIER: "bunny", EDGE_BASE_URL: "https://edge.example", EDGE_SIGNING_KEY: "a-zone-key-for-tests" };
let d, admin, user, api, codec, member, creator;

before(async () => {
  d = await cloneDb("viewer");
  admin = await adminClient(d.name);
  user = new pg.Pool({ connectionString: urls(d.name).app_user, max: 2 });
  api = await startApi({ DATABASE_URL: d.urls.app_user, API_ENABLE_TEST_PROBE: "0", VIEWER_TICKET_KEYS: KEYS[0], ...EDGE });
  assert.equal((await fetch(`${api.url}/api/v1/viewer/ticket`, { method: "POST" })).status, 200, "a guest gets a ticket");
  assert.ok(existsSync(TICKET), "the ticket codec exists");
  codec = await import(TICKET);
  [member, creator] = [await fixtures.seedAccount(user), await fixtures.seedAccount(user)];
});
after(async () => {
  await api?.stop();
  await Promise.all([user?.end(), admin?.end()]);
  await d?.drop();
});

const post = (path, { who, ticket, body, headers = {}, at = api } = {}) =>
  fetch(`${at.url}${path}`, { method: "POST", ...(body && { body: JSON.stringify(body) }),
    headers: { ...(who && { authorization: `Bearer ${who.token}` }), ...(ticket && { "x-viewer-ticket": ticket }), ...(body && { "content-type": "application/json" }), ...headers } });
const ticketFor = async (more) => (await post("/api/v1/viewer/ticket", more)).json();
const open = (text, keys = KEYS[0]) => codec.ticketDesk(keys).read(text);
const refusal = async (r) => [r.status, (await r.json()).code];

test("a guest gets a new id, keeps it on renewal, and a member's ticket names the account", async () => {
  const [a, b] = [await ticketFor(), await ticketFor()];
  assert.deepEqual([a.kind, a.paused, a.age_confirmed], ["guest", false, false]);
  assert.notEqual(open(a.ticket).viewer, open(b.ticket).viewer);
  const again = await ticketFor({ ticket: a.ticket });
  assert.equal(open(again.ticket).viewer, open(a.ticket).viewer);
  const hours = (new Date(a.expires_at) - new Date(a.now)) / 3_600_000;
  assert.equal(hours, 24);
  const mine = await ticketFor({ who: member, ticket: a.ticket });
  assert.equal(mine.kind, "member");
  assert.equal(open(mine.ticket).viewer, member.id);
  const out = await ticketFor({ ticket: mine.ticket });
  assert.equal(out.kind, "guest", "a member's ticket without the session makes a new guest");
  assert.notEqual(open(out.ticket).viewer, member.id);
});

test("an ended session gets no ticket, a changed ticket is nobody, and both keys work during a rotation", async () => {
  const gone = await fixtures.seedAccount(user);
  await admin.query("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [gone.id]);
  assert.deepEqual(await refusal(await post("/api/v1/viewer/ticket", { who: gone })), [401, "SESSION_EXPIRED"]);
  const { ticket } = await ticketFor();
  for (let i = 0; i < ticket.length - 1; i += 5) {
    const other = ticket[i] === "A" ? "B" : "A";
    assert.equal(open(ticket.slice(0, i) + other + ticket.slice(i + 1)), null, `character ${i}`);
  }
  for (const text of ["", "x", ticket.slice(1), `${ticket}A`, "é".repeat(58), "A".repeat(58)]) assert.equal(open(text), null);
  assert.equal(open(ticket, KEYS[1]), null, "another key");
  assert.equal(open(ticket, `${KEYS[1]},${KEYS[0]}`).viewer, open(ticket).viewer, "the old key still opens it");
  const rotated = await startApi({ DATABASE_URL: d.urls.app_user, API_ENABLE_TEST_PROBE: "0", VIEWER_TICKET_KEYS: `${KEYS[1]},${KEYS[0]}` });
  const renewed = await ticketFor({ ticket, at: rotated });
  await rotated.stop();
  assert.equal(open(renewed.ticket, KEYS[1]).viewer, open(ticket).viewer, "the renewed one is made with the new key");
});

test("an old guest ticket opens nothing but still brings the guest back for 90 days", () => {
  const desk = codec.ticketDesk(KEYS[0]);
  const viewer = randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const make = (expires) => desk.make({ viewer, member: false, paused: true, grown: true, beacons: 5000, region: "MH", expires });
  assert.deepEqual(desk.read(make(now + 60)), { viewer, member: false, paused: true, grown: true, beacons: 5000, region: "MH", expires: now + 60 });
  assert.equal(desk.live(make(now - 1)), null);
  assert.equal(desk.live(make(now + 60)).viewer, viewer);
  assert.equal(desk.guest(make(now - 89 * 86_400)).viewer, viewer);
  assert.equal(desk.guest(make(now - 91 * 86_400)), null);
  assert.equal(desk.guest(desk.make({ viewer, member: true, paused: false, grown: false, beacons: 1, region: "", expires: now + 60 })), null);
});

test("the ticket carries a pause and the Indian state from the edge, and never an address", async () => {
  await admin.query("insert into app.watch_settings (viewer_id, paused) values ($1, true)", [member.id]);
  const paused = await ticketFor({ who: member });
  assert.equal(paused.paused, true);
  assert.equal(open(paused.ticket).paused, true);
  const at = (country, region) => ticketFor({ headers: { "cloudfront-viewer-country": country, "cloudfront-viewer-country-region": region } });
  assert.equal(open((await at("IN", "MH")).ticket).region, "MH");
  assert.equal(open((await at("US", "CA")).ticket).region, "");
  assert.equal(open((await at("IN", "a@b.example")).ticket).region, "");
});

test("UA16: one age step per device opens the free episodes for a guest, and only then", async () => {
  const drama = await fixtures.seedDrama(admin, creator.id, { released: 7, rating: "UA16" });
  const plain = await fixtures.seedDrama(admin, creator.id, { released: 6 });
  const path = `/api/v1/dramas/${drama.id}/pass`;
  const before = await ticketFor();
  assert.deepEqual(await refusal(await post(path)), [401, "NOT_AUTHENTICATED"]);
  assert.deepEqual(await refusal(await post(path, { ticket: before.ticket })), [403, "AGE_CHECK_REQUIRED"]);
  assert.deepEqual(await refusal(await post(path, { who: member })), [403, "AGE_CHECK_REQUIRED"]);
  const { ticket, age_confirmed } = await ticketFor({ ticket: before.ticket, body: { age_confirmed: true } });
  assert.equal(age_confirmed, true);
  assert.equal(open(ticket).viewer, open(before.ticket).viewer);
  const guest = await (await post(path, { ticket })).json();
  assert.deepEqual(guest.episodes.map((e) => e.number), [1, 2, 3, 4, 5]);
  assert.equal(guest.passes.length, 5, "one pass per free episode, none for the drama");
  assert.ok(!JSON.stringify(guest).includes(drama.episodes[5].package));
  assert.deepEqual(await refusal(await post(`/api/v1/dramas/${plain.id}/pass`, { ticket })), [401, "NOT_AUTHENTICATED"], "other dramas have public addresses");
  const mine = await ticketFor({ who: member, ticket });
  assert.equal(mine.age_confirmed, true, "the step holds for the device, across a sign-in");
  assert.deepEqual((await (await post(path, { who: member, ticket: mine.ticket })).json()).episodes.map((e) => e.number), [1, 2, 3, 4, 5]);
  await admin.query("insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', $3)", [member.id, drama.id, randomUUID()]);
  assert.equal((await (await post(path, { who: member, ticket: mine.ticket })).json()).episodes.length, 7);
  assert.deepEqual(await refusal(await post(path, { who: member })), [403, "AGE_CHECK_REQUIRED"], "a grant does not skip the step");
  assert.equal((await (await post(path, { who: creator })).json()).episodes.length, 7, "the owner needs no step");
  await admin.query("insert into app.pass_blocks (viewer_id, case_ref, reason) values ($1, 'CASE-3', 'SHARED_PASS')", [open(ticket).viewer]);
  assert.deepEqual(await refusal(await post(path, { ticket })), [403, "FORBIDDEN"], "a guest can be cut off too");
  assert.deepEqual(await refusal(await post("/api/v1/viewer/ticket", { body: { age_confirmed: "yes" } })), [400, "VALIDATION_FAILED"]);
});

const row = (viewer, episode, position, seq, more = {}) =>
  admin.query("insert into app.watch_state (viewer_id, episode_id, position_ms, seq, finished) values ($1, $2, $3, $4, $5)", [viewer, episode, position, seq, more.finished ?? false]);
const rows = async (viewer) => Object.fromEntries((await admin.query("select episode_id, position_ms, finished from app.watch_state where viewer_id = $1", [viewer])).rows.map((r) => [r.episode_id, [r.position_ms, r.finished]]));

test("guest history joins the account once: the newest position wins, nothing is lost or doubled", async () => {
  const who = await fixtures.seedAccount(user);
  const { ticket } = await ticketFor();
  const guest = open(ticket).viewer;
  const [onlyGuest, newer, older, onlyAccount, cleared] = Array.from({ length: 5 }, () => randomUUID());
  const now = Date.now();
  await row(guest, onlyGuest, 100, now);
  await row(guest, newer, 200, now);
  await row(who.id, newer, 999, now - 5000, { finished: true });
  await row(guest, older, 300, now - 9000, { finished: true });
  await row(who.id, older, 400, now);
  await row(who.id, onlyAccount, 500, now);
  await row(guest, cleared, 600, now - 60_000);
  await admin.query("insert into app.watch_settings (viewer_id, cleared_at) values ($1, now() - interval '30 seconds')", [guest]);
  const answers = await Promise.all([1, 2, 3].map(async () => (await post("/api/v1/viewer/merge", { who, ticket })).json()));
  assert.equal(answers.reduce((n, x) => n + x.moved, 0), 3, "three at once move each row once");
  assert.deepEqual(await rows(who.id), { [onlyGuest]: [100, false], [newer]: [200, true], [older]: [400, true], [onlyAccount]: [500, false] });
  assert.deepEqual(await rows(guest), {});
  // A beacon that was still on its way to the guest: the phone may merge again.
  await row(guest, onlyGuest, 150, now + 1000);
  assert.deepEqual(await (await post("/api/v1/viewer/merge", { who, ticket })).json(), { moved: 1 });
  assert.deepEqual((await rows(who.id))[onlyGuest], [150, false]);
});

test("a merge needs a live session and a real guest ticket, and takes nobody else's history", async () => {
  const [a, b] = [await fixtures.seedAccount(user), await fixtures.seedAccount(user)];
  const { ticket } = await ticketFor();
  await row(open(ticket).viewer, randomUUID(), 1, Date.now());
  assert.deepEqual(await refusal(await post("/api/v1/viewer/merge", { ticket })), [401, "NOT_AUTHENTICATED"]);
  assert.deepEqual(await refusal(await post("/api/v1/viewer/merge", { who: a })), [401, "TICKET_INVALID"]);
  await row(b.id, randomUUID(), 1, Date.now());
  const theirs = await ticketFor({ who: b });
  assert.deepEqual(await refusal(await post("/api/v1/viewer/merge", { who: a, ticket: theirs.ticket })), [401, "TICKET_INVALID"], "a member's ticket cannot be merged");
  assert.equal(Object.keys(await rows(b.id)).length, 1);
  await admin.query("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [a.id]);
  assert.deepEqual(await refusal(await post("/api/v1/viewer/merge", { who: a, ticket })), [401, "SESSION_EXPIRED"]);
  assert.equal(Object.keys(await rows(open(ticket).viewer)).length, 1);
});

test("without keys there are no tickets; a short key stops the boot by name; no ticket reaches the log", async () => {
  const off = await startApi({ DATABASE_URL: d.urls.app_user, API_ENABLE_TEST_PROBE: "0", VIEWER_TICKET_KEYS: "" });
  assert.deepEqual(await refusal(await post("/api/v1/viewer/ticket", { at: off })), [503, "PLAYBACK_UNAVAILABLE"]);
  await off.stop();
  for (const keys of ["short", `${KEYS[0]},`, `${KEYS[0]},${KEYS[1]},${KEYS[0]}`]) {
    const bad = await startApi({ DATABASE_URL: d.urls.app_user, API_ENABLE_TEST_PROBE: "0", VIEWER_TICKET_KEYS: keys });
    assert.equal(await bad.exited, 1);
    assert.match(bad.logs.join("\n"), /Invalid VIEWER_TICKET_KEYS/u);
  }
  const { ticket } = await ticketFor();
  const out = api.logs.join("\n");
  assert.ok(!out.includes(ticket) && !out.includes(KEYS[0]) && !out.includes(open(ticket).viewer));
});
