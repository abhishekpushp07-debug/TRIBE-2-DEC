// VD-520.02: nothing rings from 23:00 to 08:00 in the phone's own zone, and nothing that happens then is lost.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Clock, crowd, enter, later, told, wall } from "./push-lab.ts";
import { india, Phones } from "./social-phones.ts";
import { at, items } from "./social-world.ts";

/** @type {Phones} */
let p;
before(async () => {
  p = await Phones.open("pushnights", "app.push_people");
});
after(async () => {
  await p.w.close();
});

test("the night's events stand in the inbox at once and come as one message after 08:00", async () => {
  await p.clear();
  const { id } = await p.story();
  const { me, id: phone } = await p.fan([id]);
  const clock = new Clock(p, india(1, "23:05"));
  const night = later(clock.now, 180);
  await enter(p, me.id, [
    { kind: "reply", at: clock.now },
    { kind: "heart", at: night },
    { kind: "heart", at: later(night, 1) },
  ]);
  const episode = await p.release(id, clock.now);
  await clock.to(india(2, "07:59"));
  assert.deepEqual(clock.sent, []);
  const box = await p.w.call("GET /api/v1/me/inbox", me);
  assert.deepEqual(
    items(box.body).map((x) => at(x, "kind")),
    ["heart", "heart", "reply"],
  );
  await clock.to(india(2, "08:30"));
  assert.deepEqual(
    clock.sent.map(({ device, data }) => [device, data.kind]),
    [[phone, "digest"]],
  );
  const line = clock.sent[0]?.data;
  assert.ok(line?.kind === "digest");
  assert.deepEqual(line.counts, { episode: 1, reply: 1, heart: 2 });
  assert.deepEqual(
    line.dramas.map((x) => [x.drama_id, x.episode_id]),
    [[id, episode]],
  );
  await clock.to(india(2, "22:59"));
  assert.equal(clock.sent.length, 1);
});

const ZONES = ["Asia/Kolkata", "Europe/London", "America/New_York"];
const DAYS = 3;
const kinds = /** @type {const} */ (["reply", "mention", "heart"]);
/** A chance that is the same in every run. */
let seed = 7;
const chance = (/** @type {number} */ below) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return Math.floor((seed / 2147483648) * below);
};
/**
 * 30 people in each zone who follow four dramas of their own; each drama releases once a day at its own hour.
 * @param {Date} start @typedef {{ zone: string, events: number }} Fan
 */
async function plan(start) {
  /** @type {Map<string, Fan>} */
  const people = new Map();
  const releases = [];
  for (const zone of ZONES) {
    const dramas = [];
    for (let n = 0; n < 4; n += 1) dramas.push((await p.story()).id);
    for (const who of await crowd(p, 30, [zone, dramas]))
      people.set(who, { zone, events: 4 * DAYS });
    for (const id of dramas) {
      const first = later(start, 10 * chance(144));
      for (let day = 0; day < DAYS; day += 1) releases.push({ id, at: later(first, day * 1440) });
    }
  }
  return { people, releases: releases.toSorted((a, b) => a.at.getTime() - b.at.getTime()) };
}
/** Entries for all of these people, in turn, at any minute of the three days. @param {Map<string, Fan>} people @param {[number, Date]} many */
async function happen(people, [count, start]) {
  const size = Math.floor(count / people.size);
  let rest = count % people.size;
  for (const [who, fan] of people) {
    const events = Array.from({ length: size + (rest > 0 ? 1 : 0) }, (_, n) => ({
      kind: kinds[n % 3] ?? "reply",
      at: later(start, 10 * chance(144 * DAYS)),
    }));
    rest -= 1;
    fan.events += events.length;
    await enter(p, who, events);
  }
}
/** What rang, by person: the hours, how many events he was told of, and the alerts of each of his days. @param {Clock} clock @param {Map<string, Fan>} people */
async function rang(clock, people) {
  /** @type {import("pg").QueryResult<{ id: string, account_id: string }>} */
  const owners = await p.w.admin.query("select id, account_id from app.devices");
  const owner = new Map(owners.rows.map((row) => [row.id, row.account_id]));
  return clock.sent.map(({ at: when, device, data }) => {
    const who = owner.get(device) ?? "";
    return { who, events: told(data), ...wall(when, people.get(who)?.zone ?? "UTC") };
  });
}
/** @param {{ key: string, n: number }[]} rows */
function sums(rows) {
  /** @type {Map<string, number>} */
  const all = new Map();
  for (const { key, n } of rows) all.set(key, (all.get(key) ?? 0) + n);
  return all;
}

test("10,000 events over 3 days on phones in 3 time zones: none rings at night, none is lost, three a day at most", async () => {
  await p.clear();
  const start = india(10, "00:00");
  const { people, releases } = await plan(start);
  const entries = 10_000 - people.size * 4 * DAYS;
  await happen(people, [entries, start]);
  const inbox = "select count(*) n from app.inbox where account_id = any ($1)";
  assert.equal(await p.w.count(inbox, [[...people.keys()]]), entries, "each stands there at once");
  const clock = new Clock(p, start);
  for (const { id, at: when } of releases) {
    await clock.to(when);
    await p.release(id, when);
  }
  await clock.to(india(15, "00:00"));
  const all = await rang(clock, people);
  assert.deepEqual(
    all.filter(({ hour }) => hour < 8 || hour >= 23),
    [],
  );
  const heard = sums(all.map(({ who, events }) => ({ key: who, n: events })));
  const events = new Map([...people].map(([who, fan]) => [who, fan.events]));
  assert.deepEqual(heard, events, "every event is told once");
  assert.equal(
    [...heard.values()].reduce((sum, n) => sum + n, 0),
    10_000,
  );
  const days = sums(all.map(({ who, day }) => ({ key: `${who} ${day}`, n: 1 })));
  assert.ok(Math.max(...days.values()) <= 3);
});
