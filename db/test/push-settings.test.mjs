// VD-520.03, VD-520.10: the hours a person chose, on all his phones from the next message on, and what a message may say.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { again, Clock, EDGE, enter, past, wall } from "./push-lab.ts";
import { india, Phones } from "./social-phones.ts";

/** @type {Phones} */
let p;
/** @type {import("./social-world.ts").World} */
let w;
before(async () => {
  p = await Phones.open("pushhours", "app.alert_settings");
  ({ w } = p);
});
after(async () => {
  await w.close();
});
const SETTINGS = "/api/v1/me/alert-settings";

/**
 * A row of the table: the choice, when the events happen, and the wall time at which each message must ring. A pair of times
 * is a span: a quiet night ends over half an hour. "+1" is the next day.
 * @typedef {{ choice: Record<string, string>, events: string[], rings: (string | [string, string])[] }} Row
 */
/** @type {Record<string, Row>} */
const TABLE = {
  "nothing chosen, by day": { choice: {}, events: ["12:00"], rings: ["12:00"] },
  "nothing chosen, at night": { choice: {}, events: ["23:30"], rings: [["+1 08:00", "+1 08:30"]] },
  "hours across midnight": {
    choice: { quiet_from: "22:00", quiet_until: "06:00" },
    events: ["21:50", "22:10", "+1 06:45"],
    rings: ["21:50", ["+1 06:00", "+1 06:30"], "+1 06:45"],
  },
  "hours inside one day": {
    choice: { quiet_from: "13:00", quiet_until: "15:00" },
    events: ["02:00", "13:30"],
    rings: ["02:00", ["15:00", "15:30"]],
  },
  "no quiet hours": {
    choice: { hours: "always" },
    events: ["03:00", "23:45"],
    rings: ["03:00", "23:45"],
  },
  "one digest a day": {
    choice: { hours: "digest", digest_time: "19:15" },
    events: ["09:00", "12:00", "19:30"],
    rings: ["19:15", "+1 19:15"],
  },
};
/** "+1 08:00" as the first or second day of one row. @param {string} when @param {number} day */
const moment = (when, day) =>
  when.startsWith("+1 ") ? india(day + 1, when.slice(3)) : india(day, when);

test("three settings on two clients: every message rings at the time of the table, on both phones", async () => {
  let day = 1;
  for (const [name, { choice, events, rings }] of Object.entries(TABLE)) {
    await p.clear();
    const a = await w.person();
    const [first, b] = [await p.phone(a), await again(p, a)];
    const other = await p.phone(b);
    const set = await w.call(`PATCH ${SETTINGS}`, a, choice);
    assert.equal(set.status, 200, set.text);
    const read = await w.call(`GET ${SETTINGS}`, b);
    assert.deepEqual(read.body, set.body, `${name}: the other phone reads the same`);
    const clock = new Clock(p, india(day, "00:01"));
    await enter(
      p,
      a.id,
      events.map((when) => ({ kind: "reply", at: moment(when, day) })),
    );
    await clock.to(india(day + 2, "00:00"));
    const heard = clock.sent.filter(({ device }) => device === first.id).map((sent) => sent.at);
    assert.equal(
      heard.length,
      rings.length,
      `${name}: ${heard.map((at) => at.toISOString()).join()}`,
    );
    assert.equal(clock.sent.filter(({ device }) => device === other.id).length, rings.length, name);
    for (const [n, when] of rings.entries()) {
      const [from, until] = typeof when === "string" ? [when, when] : when;
      const at = heard[n]?.getTime() ?? 0;
      assert.ok(at >= moment(from, day).getTime(), `${name}: ${n} not before ${from}`);
      assert.ok(at <= moment(until, day).getTime() + 1000, `${name}: ${n} by ${until}`);
    }
    day += 3;
  }
});

test("a message that waits follows the phone into another time zone and to other hours", async () => {
  await p.clear();
  const me = await w.person();
  await p.phone(me);
  const clock = new Clock(p, india(22, "23:30"));
  await enter(p, me.id, [{ kind: "reply", at: clock.now }]);
  await clock.to(india(22, "23:45"));
  await p.phone(me, "Asia/Tokyo"); // 03:15 there
  await clock.to(india(23, "12:00"));
  const [tokyo] = clock.sent;
  assert.equal(clock.sent.length, 1);
  assert.match(wall(tokyo?.at ?? clock.now, "Asia/Tokyo").time, /^08:[0-2]\d$/u);

  await enter(p, me.id, [{ kind: "heart", at: india(23, "22:00") }]); // 01:30 there
  await clock.to(india(23, "22:30"));
  await w.call(`PATCH ${SETTINGS}`, me, { quiet_until: "05:00" });
  await clock.to(india(24, "12:00"));
  assert.equal(clock.sent.length, 2);
  assert.match(wall(clock.sent[1]?.at ?? clock.now, "Asia/Tokyo").time, /^05:[0-2]\d$/u);
});

test("a setting changed while the morning's lines go out puts nobody's line off", async () => {
  await p.clear();
  const clock = new Clock(p, india(25, "02:00"));
  const people = [];
  for (let n = 0; n < 8; n += 1) {
    const me = await w.person();
    await p.phone(me);
    await enter(p, me.id, [{ kind: "reply", at: clock.now }]);
    people.push(me);
  }
  await clock.to(india(25, "08:08"));
  for (const me of people) await w.call(`PATCH ${SETTINGS}`, me, { hearts: false });
  await clock.to(india(25, "08:31"));
  assert.equal(clock.sent.length, people.length);
});

test("hours are times of the clock, only the person himself reads and changes them, and no session is refused", async () => {
  const [me, other] = [await w.person(), await w.person()];
  for (const wrong of [
    { quiet_from: "24:00" },
    { quiet_until: "8:00" },
    { digest_time: "noon" },
    { hours: "never" },
    { hearts: "no" },
    { safety: false },
  ]) {
    const sent = await w.call(`PATCH ${SETTINGS}`, me, wrong);
    assert.equal(sent.status, 400);
    assert.match(sent.text, new RegExp(Object.keys(wrong)[0] ?? "", "u"), "it names the field");
  }
  assert.equal((await w.call(`PATCH ${SETTINGS}`, me, { color: "red" })).status, 400);
  await w.call(`PATCH ${SETTINGS}`, me, { hours: "always" });
  const theirs = await w.call(`GET ${SETTINGS}`, other);
  assert.partialDeepStrictEqual(theirs.body, { hours: "quiet" });
  assert.deepEqual(
    await w.as(other, "select 1 from app.alert_settings where account_id = $1", [me.id]),
    [],
  );
  for (const verb of ["GET", "PATCH"])
    assert.equal((await w.call(`${verb} ${SETTINGS}`)).status, 401);
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [me.session]);
  for (const verb of ["GET", "PATCH"])
    assert.match((await w.call(`${verb} ${SETTINGS}`, me)).text, /SESSION_EXPIRED/u);
});

const COVER = "a".repeat(32);
const FILE = `with file as (insert into app.media_assets (owner_id, drama_id, kind, state, bytes, checksums, object_key, package, digest, manifest, sha256)
    values ($2, $1, 'cover', 'ready', 1, '{}', 'cover/' || $3::text, $3::text, repeat('0', 64), '{}', repeat('0', 64)) returning id)
  update app.dramas set cover_id = (select id from file) where id = $1`;
/** What the last message of a kind says, without what the phone checks first. @param {Clock} clock @param {string} kind */
function one(clock, kind) {
  const message = clock.sent.findLast(({ data }) => data.kind === kind);
  assert.ok(message);
  const envelope = ["to", "tag", "until"];
  return Object.fromEntries(
    Object.entries(message.data).filter(([name]) => !envelope.includes(name)),
  );
}

test("a message names drama, number and cover, and holds no person, no text and no address", async () => {
  await p.clear();
  const { id } = await p.story();
  const { me, token } = await p.fan([id]);
  await past(p, [FILE, [id, p.creator.id, COVER]]);
  const clock = new Clock(p, india(26, "12:00"));
  const episode = await p.release(id, clock.now);
  await enter(p, me.id, [
    { kind: "reply", at: clock.now },
    { kind: "mention", at: india(26, "13:00") },
    { kind: "heart", at: india(26, "14:00") },
  ]);
  await clock.to(india(26, "22:00"));
  const number = await w.count("select number n from app.episodes where id = $1", [episode]);
  const cover = `${EDGE}/c/${id}/${COVER}/720.jpg`;
  const named = { drama_id: id, episode_id: episode, title: "Secret title", number, cover };
  assert.deepEqual(one(clock, "episode"), { kind: "episode", ...named });
  const fields = ["comment_id", "drama_id", "episode_id", "kind"];
  assert.deepEqual(Object.keys(one(clock, "reply")).toSorted(), fields);
  const all = JSON.stringify(clock.sent);
  for (const secret of [me.id, token, "What a scene", "Viewer", p.creator.id, "@"])
    assert.ok(!all.includes(secret), secret);
});

test("the picture of a UA16 drama is not for a lock screen", async () => {
  await p.clear();
  const { id } = await p.story();
  await p.fan([id]);
  const grown = "update app.dramas set rating = 'UA16', descriptors = '{violence}' where id = $1";
  await past(p, [FILE, [id, p.creator.id, "b".repeat(32)]], [grown, [id]]);
  const clock = new Clock(p, india(27, "12:00"));
  await p.release(id, clock.now);
  await clock.to(india(27, "13:00"));
  assert.partialDeepStrictEqual(one(clock, "episode"), { drama_id: id, cover: null });
});
