// VD-521.01, VD-521.02, VD-521.04: the bell of a drama and the switches of the kinds hold on the next send, on every phone.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { again, Clock, enter, later, premiere } from "./push-lab.ts";
import { india, Phones } from "./social-phones.ts";
import { at, items } from "./social-world.ts";

/** @type {Phones} */
let p;
/** @type {import("./social-world.ts").World} */
let w;
before(async () => {
  p = await Phones.open("pushbell", "app.alert_settings");
  ({ w } = p);
});
after(async () => {
  await w.close();
});
const second = (/** @type {Date} */ from, n = 1) => new Date(from.getTime() + n * 1000);

test("the bell changed on phone A one second before the release decides, and phone B shows it at once", async () => {
  await p.clear();
  const { id } = await p.story();
  const { me: a, id: one } = await p.fan([id]);
  const b = await again(p, a);
  const { id: two } = await p.phone(b);
  const twin = await w.twin();
  const clock = new Clock(p, india(1, "12:00"));
  const bell = async () => {
    const mine = await w.call(`GET ${twin.url}/api/v1/me/reactions?ids=${id}`, b);
    return at(items(mine.body)[0] ?? null, "alerts");
  };
  /** @type {[string, number][]} */
  const steps = [
    ["none", 0],
    ["all", 2],
    ["none", 0],
    ["some", 2],
  ];
  for (const [day, [alerts, phones]] of steps.entries()) {
    await clock.to(india(1 + day, "12:00"));
    const set = await w.call(`PUT /api/v1/me/dramas/${id}/follow`, a, { alerts });
    assert.equal(set.status, 200);
    assert.equal(await bell(), alerts, "phone B, from another process");
    const before = clock.sent.length;
    await clock.to(second(clock.now));
    await p.release(id, clock.now);
    await clock.to(india(1 + day, "22:00"));
    const heard = clock.sent.slice(before).map(({ device }) => device);
    assert.deepEqual(new Set(heard), new Set(phones === 0 ? [] : [one, two]), alerts);
    assert.equal(heard.length, phones);
  }
  await twin.stop();
});

test("Chosen for me: six releases on one day and one on the next are two alerts", async () => {
  await p.clear();
  const { id } = await p.story();
  const { me } = await p.fan([id]);
  await w.call(`PUT /api/v1/me/dramas/${id}/follow`, me, { alerts: "some" });
  const clock = new Clock(p, india(10, "10:00"));
  const made = [];
  for (let n = 0; n < 6; n += 1) {
    made.push(await p.release(id, clock.now));
    await clock.to(later(clock.now, 60));
  }
  await clock.to(india(11, "10:00"));
  made.push(await p.release(id, clock.now));
  await clock.to(india(12, "10:00"));
  assert.deepEqual(
    clock.sent.map(({ data }) => (data.kind === "digest" ? null : data.episode_id)),
    [made[0], made[6]],
  );
});

/** @type {[string, string][]} */
const SWITCHES = [
  ["episodes", "episode"],
  ["premieres", "premiere"],
  ["replies", "reply"],
  ["mentions", "mention"],
  ["hearts", "heart"],
];
test("32 mixes of the five switches with one event of each kind: 0 wrong pushes, and safety notices always", async () => {
  await p.clear();
  const news = await p.story();
  const clock = new Clock(p, india(20, "10:00"));
  const start = later(clock.now, 30);
  const { id: episode } = await premiere(p, (await p.story()).id, start);
  /** @type {Map<string, string[]>} */
  const wanted = new Map();
  for (let mix = 0; mix < 32; mix += 1) {
    const { me, id } = await p.fan([news.id]);
    const on = SWITCHES.filter((_, bit) => (mix & (1 << bit)) !== 0);
    const choice = Object.fromEntries(SWITCHES.map((one) => [one[0], on.includes(one)]));
    const set = await w.call("PATCH /api/v1/me/alert-settings", me, choice);
    assert.equal(set.status, 200, set.text);
    assert.partialDeepStrictEqual(set.body, choice);
    wanted.set(id, [...on.map(([, kind]) => kind), "sign_in"].toSorted());
    await enter(p, me.id, [
      { kind: "premiere", episode, at: clock.now, due: start },
      { kind: "sign_in", at: clock.now, key: `sign_in:${randomUUID()}` },
      { kind: "reply", at: later(clock.now, 60) },
      { kind: "mention", at: later(clock.now, 120) },
      { kind: "heart", at: later(clock.now, 180) },
    ]);
  }
  await p.release(news.id, clock.now);
  await clock.to(india(21, "07:00"));
  /** @type {Map<string, string[]>} */
  const heard = new Map([...wanted.keys()].map((device) => [device, []]));
  for (const { device, data } of clock.sent)
    heard.get(device)?.push(...(data.kind === "digest" ? Object.keys(data.counts) : [data.kind]));
  for (const [device, kinds] of wanted) assert.deepEqual(heard.get(device)?.toSorted(), kinds);
});

test("a safety notice has no switch, and the answer says why", async () => {
  const me = await w.person();
  const mine = await w.call("GET /api/v1/me/alert-settings", me);
  assert.partialDeepStrictEqual(mine.body, {
    hours: "quiet",
    quiet_from: "23:00",
    quiet_until: "08:00",
    episodes: true,
    premieres: true,
    replies: true,
    mentions: true,
    hearts: true,
    safety: { on: true, why: "ACCOUNT_SAFETY" },
  });
  const off = await w.call("PATCH /api/v1/me/alert-settings", me, { safety: false });
  assert.equal(off.status, 400);
  assert.match(off.text, /safety/u, "the refusal names the field");
  assert.equal(at((await w.call("GET /api/v1/me/alert-settings", me)).body, "safety", "on"), true);
});
