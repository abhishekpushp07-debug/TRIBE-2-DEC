// VD-718.03: whoever takes the yes to messages back hears nothing more, also not what already waited for the morning.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { KEYS, Phones, followers, india, supplier } from "./social-phones.ts";

/** @type {Phones} */
let p;
before(async () => {
  p = await Phones.open("socconsent");
});
after(async () => {
  await p.w.close();
});
const waiting = () => p.w.count("select count(*) n from app.devices where owed_at is not null");
/** Everybody's phones, in one fixed order. */
const phones = async () => {
  const sql = "select id, account_id as account from app.devices order by account_id";
  /** @type {import("pg").QueryResult<{ id: string, account: string }>} */
  const { rows } = await p.w.admin.query(sql);
  return rows;
};
/** The choice of one person, as the API writes it. @param {string} id @param {boolean} given */
const say = async (id, given) => {
  const who = { id, session: "", token: "" };
  await p.w.as(who, "select app.consent('messages', $1, 1, 'hi', now())", [given]);
};

test("1,000 pushes wait for the morning, 100 people say no at 07:58: at 08:00 none of theirs leaves, the other 900 leave once", async () => {
  await p.w.admin.query(
    "insert into app.rule_editions (scope, edition, locale, body) values ('privacy', 1, 'en', 'x'), ('privacy', 1, 'hi', 'x')",
  );
  const { id } = await p.story();
  await followers(p.w, KEYS, [id, 1000]);
  const { sent, send } = supplier();
  await p.release(id, india(1, "23:30"));
  await p.run(send, india(1, "23:31"));
  assert.deepEqual([sent.length, await waiting()], [0, 1000]);

  const all = await phones();
  const [gone, back, stay] = [all.slice(0, 100), all.slice(100, 105), all.slice(100)];
  for (const { account } of gone) await say(account, false);
  // Five more change their mind twice before the morning: the last word counts.
  for (const { account } of back) for (const given of [false, true]) await say(account, given);
  await p.run(send, india(2, "07:59"));
  assert.equal(sent.length, 0);
  // The morning's messages spread over the half hour after 08:00.
  for (const time of ["08:00", "08:10", "08:20", "08:31", "08:45"])
    await p.run(send, india(2, time));
  const got = new Set(sent.map((m) => m.device));
  const wrong = gone.filter((phone) => got.has(phone.id));
  const missed = stay.filter((phone) => !got.has(phone.id));
  assert.deepEqual([sent.length, got.size, wrong.length, missed.length], [900, 900, 0, 0]);
  assert.equal(await waiting(), 0, "what was not sent is forgotten, not kept for later");
});

test("a page that is already on its way asks once more: a no between the choice of the page and the send counts", async () => {
  await p.clear();
  const { id } = await p.story();
  await followers(p.w, KEYS, [id, 10]);
  await p.release(id, india(5, "12:00"));
  const [first] = await phones();
  assert.ok(first);
  const { sent, send } = supplier();
  const { pushPage } = await import("../../apps/worker/dist/src/social/push.js");
  let turns = 0;
  /** The second transaction of a page begins after its first person said no. @type {typeof p.w.work} */
  const work = async (fn) => {
    turns += 1;
    if (turns === 2) await say(first.account, false);
    return p.w.work(fn);
  };
  await pushPage({ work, send, keys: KEYS }, india(5, "12:01"));
  assert.equal(sent.length, 9);
  assert.ok(sent.every((m) => m.device !== first.id));
});

test("without a yes no place of the day is taken, so whoever says yes in the evening hears of the evening", async () => {
  const dramas = await p.follower(4);
  const [one] = await phones();
  assert.ok(one);
  const { sent, send } = supplier();
  await say(one.account, false);
  await p.releases(dramas.slice(0, 3), india(6, "10:00"));
  await p.run(send, india(6, "10:01"));
  assert.equal(sent.length, 0);
  await say(one.account, true);
  await p.releases(dramas.slice(3), india(6, "18:00"));
  await p.run(send, india(6, "18:01"));
  assert.equal(sent.length, 1);
});

test("what a creator must know of their own drama does not ask: a held release rings without any yes", async () => {
  await p.clear();
  const drama = await p.story();
  await p.phone(p.creator);
  await say(p.creator.id, false);
  const noon = india(7, "12:00");
  await p.w.admin.query(
    "insert into app.inbox (id, account_id, kind, event_key, episode_id, note, ring_at, due_at) values ($1, $2, 'held', 'held', $3, 'music', $4, $5)",
    [randomUUID(), p.creator.id, drama.episodes[0], noon, india(8, "20:00")],
  );
  const { sent, send } = supplier();
  await p.run(send, noon);
  assert.deepEqual(
    sent.map((m) => m.data.kind),
    ["held"],
  );
});
