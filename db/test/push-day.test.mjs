// VD-520.04, VD-520.15: one person's day. Three pushes at most, the dramas he watches most first, and one line for the rest.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { sweepSocial } from "../../apps/worker/dist/src/social/sweep.js";
import { again, Clock, enter, later, premiere, wall } from "./push-lab.ts";
import { india, Phones } from "./social-phones.ts";
import { at, items } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {Phones} */
let p;
before(async () => {
  p = await Phones.open("pushday", "app.push_people");
});
after(async () => {
  await p.w.close();
});
const ZONE = "Asia/Kolkata";

/** A person who follows so many dramas, in their order, with a phone. @param {number} count */
async function follower(count) {
  await p.clear();
  const dramas = [];
  for (let n = 0; n < count; n += 1) dramas.push((await p.story()).id);
  const { me, id } = await p.fan(dramas);
  return { me, phone: id, dramas };
}
/** So many episodes of a drama that a person watched a day ago. @param {Person} me @param {string} drama @param {[number, Date]} many */
async function watched(me, drama, [count, now]) {
  await p.w.admin.query(
    `insert into app.watch_state (viewer_id, episode_id, position_ms, finished, seq)
     select $1, e.id, 1000, true, $4 from app.episodes e where e.drama_id = $2 order by e.number limit $3`,
    [me.id, drama, count, later(now, -1440).getTime()],
  );
}
/** The time on the wall, and the drama or how many a line counts. @param {Clock} clock */
const heard = (clock) =>
  clock.sent.map(({ at: when, data }) => {
    const { time } = wall(when, ZONE);
    if (data.kind === "digest") return { time, counts: data.counts };
    return { time, drama: "drama_id" in data ? data.drama_id : null };
  });
/** Two alerts that came at one time, in any order. @param {string} time @param {string[]} dramas */
const both = (time, dramas) => new Set(dramas.map((drama) => ({ time, drama })));

test("eight dramas in one day: the two he watches most ring at once and one line at 20:30 names the other six", async () => {
  const { me, dramas } = await follower(8);
  const [, third = "", , , second = "", , first = ""] = dramas;
  await p.says(me, "suggestions", true);
  const [noon, clock] = [india(1, "12:00"), new Clock(p, india(1, "12:00"))];
  await watched(me, first, [5, noon]);
  await watched(me, second, [3, noon]);
  await watched(me, third, [1, noon]);
  await p.releases(dramas, noon);
  await clock.to(india(2, "12:00"));
  assert.deepEqual(new Set(heard(clock).slice(0, 2)), both("12:00", [first, second]));
  assert.deepEqual(heard(clock).slice(2), [{ time: "20:30", counts: { episode: 6 } }]);
  const named = clock.sent.flatMap(({ data }) => (data.kind === "digest" ? data.dramas : []));
  assert.equal(named.length, 3, "the line names three and counts all");
  assert.partialDeepStrictEqual(named, [{ drama_id: third }], "the one he watched comes first");
  assert.equal(items((await p.w.call("GET /api/v1/me/alerts", me)).body).length, 8);
});

test("without his yes to suggestions the order in which he followed decides", async () => {
  const { me, dramas } = await follower(8);
  const [noon, clock] = [india(3, "12:00"), new Clock(p, india(3, "12:00"))];
  await watched(me, dramas[6] ?? "", [5, noon]);
  await p.releases(dramas.toReversed(), noon);
  await clock.to(india(4, "12:00"));
  assert.deepEqual(new Set(heard(clock).slice(0, 2)), both("12:00", dramas.slice(0, 2)));
  assert.deepEqual(heard(clock).slice(2), [{ time: "20:30", counts: { episode: 6 } }]);
});

test("a drama planned for later the same day keeps its place before one he watches less", async () => {
  const { me, dramas } = await follower(3);
  await p.says(me, "suggestions", true);
  const [less = "", most = "", second = ""] = dramas;
  await watched(me, most, [4, india(5, "10:00")]);
  await watched(me, second, [2, india(5, "10:00")]);
  for (const drama of [most, second])
    await p.w.admin.query(
      "insert into app.episodes (id, drama_id, owner_id, number, state, release_at) values ($1, $2, $3, 90, 'scheduled', $4)",
      [randomUUID(), drama, p.creator.id, india(5, "18:00")],
    );
  const clock = new Clock(p, india(5, "10:00"));
  await p.release(less, clock.now);
  await clock.to(india(5, "18:00"));
  assert.deepEqual(clock.sent, [], "it waits for the line");
  await p.w.admin.query("delete from app.episodes where state = 'scheduled'");
  await p.releases([most, second], clock.now);
  await clock.to(india(6, "12:00"));
  assert.deepEqual(new Set(heard(clock).slice(0, 2)), both("18:00", [most, second]));
  const alone = [{ time: "20:30", drama: less }];
  assert.deepEqual(heard(clock).slice(2), alone, "one that waits alone is told by its name");
});

test("200 events in one day are three pushes and 200 inbox entries", async () => {
  const { me, dramas } = await follower(2);
  const clock = new Clock(p, india(7, "09:00"));
  const kinds = /** @type {const} */ (["reply", "mention", "heart"]);
  const events = Array.from({ length: 200 }, (_, n) => ({
    kind: kinds[n % 3] ?? "reply",
    at: later(clock.now, 1 + n * 3),
  }));
  await enter(p, me.id, events);
  await p.releases(dramas, later(clock.now, 30));
  await clock.to(india(7, "09:30"));
  await clock.to(india(8, "07:59"));
  assert.equal(clock.sent.length, 3);
  let entries = 0;
  /** @type {import("./social-world.ts").Json} */
  let next = "";
  while (typeof next === "string") {
    const page = await p.w.call(`GET /api/v1/me/inbox?after=${next}`, me);
    entries += items(page.body).length;
    next = at(page.body, "next");
  }
  assert.equal(entries, 200);
});

test("who also asked for two premieres gets three pushes, and none twice for one start", async () => {
  const { me, dramas } = await follower(3);
  const [plain = "", ...shows] = dramas;
  const clock = new Clock(p, india(9, "12:00"));
  const reply = /** @type {const} */ ("reply");
  const minutes = Array.from({ length: 150 }, (_, n) => n * 4);
  const replies = minutes.map((minute) => ({ kind: reply, at: later(clock.now, minute) }));
  await enter(p, me.id, replies);
  await p.release(plain, clock.now);
  for (const drama of shows) {
    const start = later(clock.now, 60);
    const { id, live } = await premiere(p, drama, start);
    await enter(p, me.id, [
      { kind: "premiere", episode: id, at: later(start, -30), due: start },
      { kind: "premiere", episode: id, at: later(start, -2), due: start },
    ]);
    await clock.to(start);
    await live();
  }
  await clock.to(india(9, "22:59"));
  assert.equal(clock.sent.length, 3);
  const about = (/** @type {string} */ drama) =>
    clock.sent.flatMap(({ data }) =>
      "drama_id" in data && data.drama_id === drama ? [data.kind] : [],
    );
  const [first = "", second = ""] = shows;
  const twice = ["premiere", "premiere"];
  assert.deepEqual(about(first), twice, "before the start and at it, not for the release");
  assert.ok(about(second).length <= 1);
});

test("a new sign-in at 02:00 is told at once on the other phones, also after three pushes, and takes no place", async () => {
  const { me, phone, dramas } = await follower(4);
  const clock = new Clock(p, india(10, "12:00"));
  await p.releases(dramas, clock.now);
  await clock.to(india(11, "02:00"));
  assert.equal(clock.sent.length, 3);
  const other = await again(p, me);
  await p.phone(other);
  await enter(p, me.id, [{ kind: "sign_in", at: clock.now, key: `sign_in:${other.session}` }]);
  await clock.to(india(11, "02:01"));
  assert.deepEqual(
    clock.sent.slice(3).map(({ device, data }) => [device, data.kind]),
    [[phone, "sign_in"]],
  );
});

test("what rang on a day that is over is forgotten in the night, and what waits stays", async () => {
  await p.clear();
  const [done, waits] = [(await p.fan([])).me.id, (await p.fan([])).me.id];
  await p.w.admin.query(
    `insert into app.push_people (account_id, day, used, waiting, since, line_at) values
       ($1, current_date - 5, 3, '{}', null, null), ($2, current_date - 5, 3, array[$2::uuid], now(), now())`,
    [done, waits],
  );
  await sweepSocial(p.w.work);
  const left = await p.w.admin.query("select account_id from app.push_people");
  assert.deepEqual(left.rows, [{ account_id: waits }]);
});
