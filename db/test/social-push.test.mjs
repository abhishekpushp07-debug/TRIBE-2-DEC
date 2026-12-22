// VD-520, VD-521: pushes in the phone's own hours, few, only to live phones, and by the choice that holds at that moment.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @typedef {import("../../apps/worker/dist/src/social/sender.js").PushMessage} PushMessage */
const KEYS = [randomBytes(32), randomBytes(32)].map((key) => key.toString("base64url")).join(",");
/** @type {World} */
let w;
/** @type {typeof import("../../apps/worker/dist/src/social/push.js")} */
let push;
/** @type {{ sent: PushMessage[], dead: Set<string>, send: import("../../apps/worker/dist/src/social/sender.js").PushSender }} */
let sender;
/** @type {Person} */
let creator;

before(async () => {
  w = await World.open("socpush", "app.devices", { PUSH_TOKEN_KEYS: KEYS });
  push = await import("../../apps/worker/dist/src/social/push.js");
  const { TestSender } = await import("../../apps/worker/dist/src/testing/push-sender.js");
  sender = new TestSender();
  creator = await w.person();
});
after(async () => {
  await w.close();
});

/** A moment of a day in India. @param {number} day @param {string} time */
const india = (day, time) => new Date(`2027-03-${String(day).padStart(2, "0")}T${time}:00+05:30`);
/** @param {Person} me @param {string} [zone] */
async function phone(me, zone = "Asia/Kolkata") {
  const token = `test-address-${randomUUID()}`;
  const made = await w.call("PUT /api/v1/me/devices", me, { token, zone });
  assert.equal(made.status, 200, made.text);
  return { id: word(made.body, "id"), token };
}
/** Someone who follows a drama, with a phone. @param {string} drama @param {string} [zone] */
async function fan(drama, zone) {
  const me = await w.person();
  await w.call(`PUT /api/v1/me/dramas/${drama}/follow`, me);
  return { me, ...(await phone(me, zone)) };
}
let number = 5;
/** Releases one more episode at a moment. @param {string} drama @param {Date} when */
async function release(drama, when) {
  number += 1;
  const id = randomUUID();
  await w.admin.query(
    `insert into app.episodes (id, drama_id, owner_id, number, state, published_at) values ($1, $2, $3, $4, 'published', $5)`,
    [id, drama, creator.id, number, when],
  );
  await w.admin.query("update app.releases set released_at = $2 where episode_id = $1", [id, when]);
  return id;
}
/** Only what a test releases is news. */
async function story() {
  const made = await w.drama(creator, 5);
  await w.admin.query("update app.releases set push = 'skipped' where push <> 'skipped'");
  await w.admin.query("update app.devices set owed_at = null, owed_episode = null");
  await w.admin.query("delete from app.marks");
  sender.sent.length = 0;
  return made;
}
/** Everything that may go out from one moment on, for up to an hour. @param {Date} from */
async function run(from) {
  let now = from.getTime();
  for (;;) {
    const wait = await push.pushPage(
      { work: w.work, send: sender.send, keys: KEYS },
      new Date(now),
    );
    if (wait === null || now > from.getTime() + 3_600_000) return;
    now += wait;
  }
}
const sentTo = () => sender.sent.map((message) => message.device);

test("no push from 23:00 to 08:00 in the phone's own zone; the night's news comes after 08:00", async () => {
  const { id } = await story();
  const [home, dubai, london] = [
    await fan(id),
    await fan(id, "Asia/Dubai"),
    await fan(id, "Europe/London"),
  ];
  const episode = await release(id, india(1, "23:30"));
  await run(india(1, "23:30"));
  const awake = new Set([dubai.id, london.id]); // 22:00 and 18:00 there
  assert.deepEqual(new Set(sentTo()), awake);
  assert.partialDeepStrictEqual(sender.sent[0], {
    tag: `release:${episode}`,
    data: { episode_id: episode, drama_id: id },
  });
  await run(india(2, "07:00"));
  assert.equal(sender.sent.length, 2);
  await run(india(2, "08:31"));
  assert.deepEqual(sentTo().slice(2), [home.id]);
  await run(india(2, "12:00"));
  assert.equal(sender.sent.length, 3);
});

test("one push a day for a drama and three in all for a person", async () => {
  const dramas = [await story(), await story(), await story(), await story()];
  const me = await w.person();
  const mine = await phone(me);
  for (const { id } of dramas) await w.call(`PUT /api/v1/me/dramas/${id}/follow`, me);
  for (const hour of ["10:00", "12:00", "14:00"]) {
    for (const { id } of dramas) await release(id, india(3, hour));
    await run(india(3, hour));
  }
  assert.deepEqual(sentTo(), [mine.id, mine.id, mine.id]);
  assert.equal(new Set(sender.sent.map((x) => x.data.drama_id)).size, 3);
  await release(dramas[0]?.id ?? "", india(4, "10:00"));
  await run(india(4, "10:00"));
  assert.equal(sender.sent.length, 4, "the next day starts anew");
});

test("follow, bell, block, session and drama are read again just before the send", async () => {
  const { id, channel } = await story();
  const [kept, unfollowed, quiet, blocker, ended, everywhere] = [
    await fan(id),
    await fan(id),
    await fan(id),
    await fan(id),
    await fan(id),
    await fan(id),
  ];
  const both = await fan(id);
  await w.call(`PUT /api/v1/me/channels/${channel}/follow`, both.me);
  await release(id, india(5, "23:10"));
  await run(india(5, "23:10"));
  assert.deepEqual(sentTo(), [], "all wait for the morning");
  await w.call(`DELETE /api/v1/me/dramas/${id}/follow`, unfollowed.me);
  await w.call(`PUT /api/v1/me/dramas/${id}/follow`, quiet.me, { alerts: "none" });
  await w.admin.query("insert into app.blocks (owner_id, account_id) values ($1, $2)", [
    blocker.me.id,
    creator.id,
  ]);
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [
    ended.me.session,
  ]);
  await w.as(everywhere.me, "select app.logout_everywhere($1)", [everywhere.me.id]);
  await run(india(6, "08:31"));
  assert.deepEqual(new Set(sentTo()), new Set([kept.id, both.id]));
  assert.equal(sender.sent.length, 2, "who follows drama and channel is told once");

  await release(id, india(6, "23:10"));
  await run(india(6, "23:10"));
  await w.admin.query("update app.dramas set held = true where id = $1", [id]);
  await run(india(7, "08:31"));
  assert.equal(sender.sent.length, 2, "a held drama is no news");
});

test("a phone belongs to who is signed in on it, and its address is unreadable in the table", async () => {
  const { id } = await story();
  const [first, second] = [await fan(id), await w.person()];
  const moved = await w.call("PUT /api/v1/me/devices", second, {
    token: first.token,
    zone: "Asia/Kolkata",
  });
  assert.equal(moved.status, 200);
  await release(id, india(8, "12:00"));
  await run(india(8, "12:00"));
  assert.deepEqual(sentTo(), [], "the phone is the second person's now, who follows nothing");
  /** @type {import("pg").QueryResult<{ row: string }>} */
  const table = await w.admin.query("select to_jsonb(d)::text as row from app.devices d");
  for (const { row } of table.rows) {
    assert.ok(!row.includes("test-address"), "sealed");
    assert.match(row, /"key_id": "[0-9a-f]{8}"/u);
  }
  await assert.rejects(w.as(second, "select token_sealed from app.devices"), { code: "42501" });
  const theirs = word(moved.body, "id");
  assert.equal((await w.call(`DELETE /api/v1/me/devices/${theirs}`, first.me)).status, 200);
  const left = "select count(*) n from app.devices where id = $1";
  assert.equal(await w.count(left, [theirs]), 1, "another person's phone stays");
  await w.call(`DELETE /api/v1/me/devices/${theirs}`, second);
  assert.equal(await w.count(left, [theirs]), 0);
  const token = "x".repeat(40);
  assert.equal(
    (await w.call("PUT /api/v1/me/devices", null, { token, zone: "Asia/Kolkata" })).status,
    401,
  );
  assert.equal(
    (await w.call("PUT /api/v1/me/devices", second, { token, zone: "Mars/Olympus" })).status,
    400,
  );
});

test("a dead address goes at the first refusal; a new address of the same phone is another one", async () => {
  const { id } = await story();
  const [gone, renewed] = [await fan(id), await fan(id)];
  sender.dead.add(gone.token);
  sender.dead.add(renewed.token);
  const fresh = await phone(renewed.me);
  await release(id, india(9, "12:00"));
  await run(india(9, "12:00"));
  const devices = "select count(*) n from app.devices where id = $1";
  assert.equal(await w.count(devices, [gone.id]), 0);
  assert.equal(await w.count(devices, [renewed.id]), 0, "a renewed address replaces the old one");
  assert.equal(await w.count(devices, [fresh.id]), 1);
  assert.ok(sentTo().includes(fresh.id));
});

test("without a key no address is taken", async () => {
  const api = await w.twin({ PUSH_TOKEN_KEYS: "" });
  const sent = await w.call(`PUT ${api.url}/api/v1/me/devices`, creator, {
    token: "x".repeat(40),
    zone: "Asia/Kolkata",
  });
  await api.stop();
  assert.deepEqual([sent.status, at(sent.body, "code")], [503, "PUSH_UNAVAILABLE"]);
});

/** What the platform tells a creator about a planned episode. @param {string} episode @param {[Date, Date]} times now and the release */
async function notice(episode, [when, due], kind = "held") {
  const id = randomUUID();
  const values = [id, creator.id, kind, `${kind}:${episode}`, episode, when, due];
  await w.work((c) =>
    c.query(
      `insert into app.inbox (id, account_id, kind, event_key, episode_id, note, created_at, ring_at, due_at)
       values ($1, $2, $3, $4, $5, 'music', $6, $6, $7)`,
      values,
    ),
  );
  return `notice:${id}`;
}
const tags = () => sender.sent.map((message) => message.tag);

test("a held or failed release reaches its creator outside the three a day, and by night only when it is close", async () => {
  const drama = await story();
  const [first = "", second = "", third = ""] = drama.episodes;
  const mine = await phone(creator);
  const full = "update app.devices set pushed_on = $2, pushed = $3 where id = $1";
  await w.admin.query(full, [mine.id, "2027-03-20", [randomUUID(), randomUUID(), randomUUID()]]);

  const noon = india(20, "12:00");
  const held = await notice(first, [noon, india(21, "20:00")]);
  await run(noon);
  assert.partialDeepStrictEqual(sender.sent[0], {
    device: mine.id,
    tag: held,
    data: { kind: "held", episode_id: first, title: "Secret title", note: "music" },
  });
  const night = india(20, "23:30");
  const far = await notice(second, [night, india(21, "12:00")]);
  const near = await notice(third, [night, india(21, "01:00")], "failed");
  await run(night);
  assert.deepEqual(tags(), [held, near]);
  await run(india(21, "08:31"));
  assert.deepEqual(tags(), [held, near, far]);
  await run(india(21, "09:30"));
  assert.equal(sender.sent.length, 3, "each once");
  const used = await w.count("select max(cardinality(pushed)) n from app.devices");
  assert.equal(used, 3, "none of them took a place");
  const inbox = (await w.call("GET /api/v1/me/inbox", creator)).body;
  const about = [0, 1, 2].map((n) => at(inbox, "items", n, "episode_id"));
  assert.deepEqual(new Set(about), new Set([first, second, third]));
  assert.equal(at(inbox, "items", 0, "drama_id"), drama.id);
});

test("a notice nobody confirmed rings again under the same tag, and never on a phone that was signed out", async () => {
  const drama = await story();
  const [episode = "", other = ""] = drama.episodes;
  await phone(creator);
  const noon = india(22, "12:00");
  const tag = await notice(episode, [noon, india(22, "20:00")]);
  const send = () => Promise.reject(new Error("killed"));
  await assert.rejects(push.pushPage({ work: w.work, send, keys: KEYS }, noon), /killed/u);
  await run(india(22, "12:03"));
  assert.deepEqual(tags(), [tag]);
  await notice(other, [noon, india(22, "20:00")]);
  await w.admin.query("update app.sessions set revoked_at = now() where account_id = $1", [
    creator.id,
  ]);
  await run(india(22, "12:10"));
  assert.equal(sender.sent.length, 1);
  assert.equal(await w.count("select count(*) n from app.inbox where ring_at is not null"), 0);
});
