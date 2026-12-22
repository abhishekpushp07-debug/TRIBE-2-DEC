// VD-519, VD-520: what a phone keeps when its address is renewed, a supplier that never answers, and a worker without the key.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { india, KEYS, Phones, supplier } from "./social-phones.ts";

/** @type {typeof import("../../apps/worker/dist/src/social/push.js")} */
let push;
/** @type {Phones} */
let p;
/** @type {import("./social-world.ts").World} */
let w;
before(async () => {
  p = await Phones.open("socrenewed");
  ({ w } = p);
  push = await import("../../apps/worker/dist/src/social/push.js");
});
after(async () => {
  await w.close();
});
const phones = () => w.count("select count(*) n from app.devices");

test("a renewed address keeps the day's count and what the morning owes", async () => {
  await p.clear();
  const dramas = [];
  for (let n = 0; n < 5; n += 1) dramas.push((await p.story()).id);
  const { me } = await p.fan(dramas);
  const { sent, send } = supplier();
  await p.releases(dramas.slice(0, 4), india(8, "12:00"));
  await p.run(send, india(8, "12:00"));
  await p.phone(me);
  await p.releases(dramas.slice(4), india(8, "15:00"));
  for (const time of ["15:00", "20:30", "21:30"]) await p.run(send, india(8, time));
  assert.equal(sent.length, 3, "three a day, also with a new address");
  const [night = ""] = await p.releases(dramas.slice(0, 1), india(9, "23:30"));
  await p.run(send, india(9, "23:30"));
  const { id } = await p.phone(me);
  await p.run(send, india(10, "08:31"));
  assert.equal(await phones(), 1);
  assert.deepEqual([sent.length, sent[3]?.device, sent[3]?.tag], [4, id, `release:${night}`]);
});

test("nobody takes another person's phone away by naming its session", async () => {
  await p.clear();
  const [victim, stranger] = [await w.person(), await w.person()];
  await p.phone(victim);
  const values = [stranger.id, victim.session, randomBytes(32), "sealed", "00000000", "UTC"];
  await w.as(stranger, "select app.keep_device($1, $2, $3, $4, $5, $6)", values);
  const theirs = "select count(*) n from app.devices where account_id = $1";
  assert.equal(await w.count(theirs, [victim.id]), 1);
});

test("when the day's first episode is taken back, the second one is told", async () => {
  const [drama = ""] = await p.follower(1);
  const { sent, send } = supplier();
  const first = await p.release(drama, india(11, "23:10"));
  await p.run(send, india(11, "23:10"));
  await w.admin.query("update app.episodes set held = true where id = $1", [first]);
  const second = await p.release(drama, india(11, "23:20"));
  await p.run(send, india(11, "23:20"));
  for (const time of ["08:31", "12:00"]) await p.run(send, india(12, time));
  assert.deepEqual(
    sent.map((message) => message.tag),
    [`release:${second}`],
  );
});

test("a supplier that never answers ends its page at the limit, and the page goes out later", async () => {
  await p.releases(await p.follower(1), india(13, "12:00"));
  /** @type {AbortSignal[]} */
  const signals = [];
  /** @type {import("../../apps/worker/dist/src/social/sender.js").PushSender} */
  const silent = (_messages, signal) => {
    signals.push(signal);
    return new Promise((_, refuse) => {
      signal.addEventListener("abort", () => {
        refuse(new Error("aborted"));
      });
    });
  };
  const worker = { work: w.work, send: silent, keys: KEYS, limit_ms: 200 };
  const page = push.pushPage(worker, india(13, "12:00")).catch(String);
  assert.match(String(await Promise.race([page, sleep(3000, "still waiting")])), /no answer/u);
  assert.equal(signals[0]?.aborted, true);
  const { sent, send } = supplier();
  await p.run(send, india(13, "12:03"));
  assert.equal(sent.length, 1);
});

test("a worker without the key of a phone deletes nothing, says so, and leaves the push to others", async () => {
  await p.clear();
  const { id } = await p.story();
  for (let n = 0; n < 3; n += 1) await p.fan([id]);
  await w.admin.query(
    "update app.devices set key_id = '00000000' where id = (select min(id::text)::uuid from app.devices)",
  );
  await p.release(id, india(14, "12:00"));
  const { sent, send } = supplier();
  const wrong = { work: w.work, send, keys: randomBytes(32).toString("base64url") };
  await assert.rejects(push.pushPage(wrong, india(14, "12:00")), /no key/u);
  assert.deepEqual([await phones(), sent.length], [3, 0]);
  /** @type {number[]} */
  const unread = [];
  const right = {
    work: w.work,
    send,
    keys: KEYS,
    unread: (/** @type {number} */ n) => unread.push(n),
  };
  await push.pushPage(right, india(14, "12:03"));
  assert.deepEqual([await phones(), sent.length, unread], [3, 2, [1]]);
  const owed =
    "select count(*) n from app.push_sends s join app.devices d using (account_id) where d.key_id = '00000000'";
  assert.equal(await w.count(owed), 1, "it still waits for a worker with its key");
});
