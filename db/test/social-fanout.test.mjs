// VD-519: one release and a million followers. One row, a held pace, nobody missed after a kill, nobody sent to twice.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { World } from "./social-world.ts";

/** @typedef {import("../../apps/worker/dist/src/social/sender.js").PushSender} PushSender */
const KEYS = randomBytes(32).toString("base64url");
const NOON = new Date("2027-03-01T12:00:00+05:30");
/** @type {World} */
let w;
/** @type {typeof import("../../apps/worker/dist/src/social/push.js")} */
let push;
/** @type {typeof import("../../packages/policy/dist/address.js")} */
let policy;
/** @type {typeof import("../../apps/worker/dist/src/testing/push-sender.js")} */
let testing;
/** @type {import("./social-world.ts").Person} */
let creator;

before(async () => {
  w = await World.open("socfan", "app.releases");
  push = await import("../../apps/worker/dist/src/social/push.js");
  policy = await import("../../packages/policy/dist/address.js");
  testing = await import("../../apps/worker/dist/src/testing/push-sender.js");
  creator = await w.person();
});
after(async () => {
  await w.close();
});

/** A drama with followers who all have a phone; its next episode is released at noon. @param {number} followers */
async function crowd(followers) {
  const { id } = await w.drama(creator, 5);
  await w.admin.query("update app.releases set push = 'skipped' where drama_id = $1", [id]);
  const kept = policy.sealAddress(KEYS, "test-address");
  assert.ok(kept);
  await w.admin.query("set session_replication_role = replica");
  await w.admin.query(
    `with people as (insert into app.accounts (id) select gen_random_uuid() from generate_series(1, $2::int) returning id),
       epochs as (insert into app.session_epochs (actor_id, epoch) select id, 1 from people),
       said as (insert into app.consents (account_id, purpose, given, edition, locale, said_at) select id, 'messages', true, 1, 'en', now() from people),
       live as (insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
         select id, 1, sha256(uuid_send(id)), sha256(uuid_send(id)), now() + interval '10 years' from people returning id, account_id),
       phones as (insert into app.devices (account_id, session_id, token_hash, token_sealed, key_id, zone)
         select account_id, id, sha256(uuid_send(account_id)), $3, $4, 'Asia/Kolkata' from live)
     insert into app.marks (account_id, target_id, kind, alerts) select id, $1::uuid, 'follow', 'all' from people`,
    [id, followers, kept.sealed, kept.key_id],
  );
  await w.admin.query("set session_replication_role = origin");
  await w.admin.query("analyze app.marks, app.devices, app.sessions");
  await w.admin.query(
    `insert into app.episodes (drama_id, owner_id, number, state, published_at) values ($1, $2, 6, 'published', $3)`,
    [id, creator.id, NOON],
  );
  await w.admin.query(
    "update app.releases set released_at = $2 where drama_id = $1 and push = 'waiting'",
    [id, NOON],
  );
  return id;
}
/** Runs the clock forward from a moment until nothing waits; returns when each page went out. @param {PushSender} send @param {Date} [from] */
async function run(send, from = NOON) {
  let now = from.getTime();
  /** @type {{ at: number, n: number }[]} */
  const pages = [];
  /** @type {PushSender} */
  const timed = (messages, signal) => {
    pages.push({ at: now, n: messages.length });
    return send(messages, signal);
  };
  for (;;) {
    const wait = await push.pushPage({ work: w.work, send: timed, keys: KEYS }, new Date(now));
    if (wait === null) return pages;
    now += wait;
  }
}

const rows = async () => ({
  releases: await w.count("select count(*) n from app.releases"),
  inbox: await w.count("select count(*) n from app.inbox"),
  events: await w.count("select count(*) n from app.outbox_events"),
});
/** One statement's time in ms. @param {string} sql @param {unknown[]} values */
async function time(sql, values) {
  const start = performance.now();
  await w.admin.query(sql, values);
  return Math.round(performance.now() - start);
}

// One million takes a minute to set up on a busy machine: SOCIAL_FOLLOWERS=1000000 measures it.
const FOLLOWERS = Number(process.env.SOCIAL_FOLLOWERS ?? "100000");
test("any number of followers costs one row, and a page of them is read in order from the index", async () => {
  const { id } = await w.drama(creator, 5);
  await w.admin.query("set session_replication_role = replica");
  await w.admin.query(
    "insert into app.marks (account_id, target_id, kind, alerts) select gen_random_uuid(), $1, 'follow', 'all' from generate_series(1, $2::int)",
    [id, FOLLOWERS],
  );
  await w.admin.query("set session_replication_role = origin");
  await w.admin.query("analyze app.marks");
  const old = await rows();
  const out =
    "insert into app.episodes (drama_id, owner_id, number, state, published_at) values ($1, $2, 6, 'published', now())";
  const release_ms = await time(out, [id, creator.id]);
  assert.deepEqual(await rows(), { ...old, releases: old.releases + 1 });
  const page_ms = await time(push.FOLLOWERS, [id, "fe000000-0000-4000-8000-000000000000", 190]);
  const load = loadavg()[0];
  console.log(
    JSON.stringify({ evidence: "VD-519.01", followers: FOLLOWERS, release_ms, page_ms, load }),
  );
  assert.ok(page_ms < 100);
  await w.admin.query("update app.releases set push = 'skipped'");
});

test("a hard stop before and after a send loses nobody, and a page sent again carries the same tag", async () => {
  await crowd(6000);
  const sender = new testing.TestSender();
  let [sends, works] = [0, 0];
  /** @type {PushSender} */
  const dying = (messages) => {
    sends += 1;
    if (sends === 8) throw new Error("killed before the send");
    return sender.send(messages);
  };
  /** The worker's transactions; one after a send never happens. @type {typeof w.work} */
  const cut = (fn) => {
    works += 1;
    if (works === 30) throw new Error("killed after the send");
    return w.work(fn);
  };
  let now = NOON.getTime();
  let deaths = 0;
  for (;;) {
    const worker = { work: deaths < 2 ? cut : w.work, send: dying, keys: KEYS };
    try {
      const wait = await push.pushPage(worker, new Date(now));
      if (wait === null) break;
      now += wait;
    } catch (error) {
      assert.match(String(error), /killed/u);
      deaths += 1;
      now += 1000;
    }
  }
  await run(sender.send, new Date(now + 180_000));
  assert.equal(deaths, 2);
  assert.equal(new Set(sender.sent.map((m) => m.device)).size, 6000, "nobody missed");
  assert.equal(new Set(sender.sent.map((m) => m.tag)).size, 1, "a repeat shows once");
  assert.ok(sender.sent.length <= 6190, "one page at most went twice");
});

test("two workers and a planned stop: everyone once", async () => {
  await crowd(4000);
  const sender = new testing.TestSender();
  let now = NOON.getTime();
  for (let page = 0; page < 5; page += 1)
    now +=
      (await push.pushPage({ work: w.work, send: sender.send, keys: KEYS }, new Date(now))) ?? 0;
  await Promise.all([run(sender.send, new Date(now)), run(sender.send, new Date(now))]);
  await run(sender.send, new Date(now + 60_000));
  assert.equal(sender.sent.length, 4000);
  assert.equal(new Set(sender.sent.map((m) => m.device)).size, 4000);
});

test("the pace holds in every second, changes while it runs, and a small creator does not wait for a star", async () => {
  await crowd(12000);
  const small = await crowd(400);
  const sender = new testing.TestSender();
  /** @type {number[]} */
  const reached = [];
  let changed = false;
  const pages = await run(async (messages) => {
    const answer = await sender.send(messages);
    if (messages.some((m) => m.data.kind === "episode" && m.data.drama_id === small))
      reached.push(sender.sent.length);
    if (sender.sent.length > 8000 && !changed) {
      changed = true;
      await w.admin.query("update app.push_control set pace = 500");
    }
    return answer;
  });
  await w.admin.query("update app.push_control set pace = default");
  assert.equal(sender.sent.length, 12400);
  assert.ok((reached.at(-1) ?? Infinity) < 2500, "the small one was done early");
  const most = (/** @type {typeof pages} */ some) =>
    Math.max(
      ...some.map(({ at }) =>
        some.filter((p) => p.at >= at && p.at < at + 1000).reduce((sum, p) => sum + p.n, 0),
      ),
    );
  const slow = pages.slice(
    pages.findIndex((_, n) => pages.slice(0, n + 1).reduce((sum, p) => sum + p.n, 0) > 8000) + 2,
  );
  assert.ok(most(pages) <= 1900, `${most(pages)} in one second`);
  assert.ok(most(slow) <= 500, `${most(slow)} in one second after the change`);
  const seconds = ((pages.at(-1)?.at ?? 0) - (pages[0]?.at ?? 0)) / 1000;
  console.log(
    JSON.stringify({
      evidence: "VD-519.08",
      messages: 12400,
      virtual_seconds: seconds,
      most_in_a_second: most(pages),
    }),
  );
});

test("a drama removed during the send, or all pushes stopped, ends it with the next page", async () => {
  const id = await crowd(3000);
  const sender = new testing.TestSender();
  /** Sends as usual, and runs one statement once so many are out. @param {number} n @param {string} sql @returns {PushSender} */
  const stopAt = (n, sql) => async (messages) => {
    const answer = await sender.send(messages);
    if (sender.sent.length >= n) await w.admin.query(sql);
    return answer;
  };
  await run(stopAt(500, "update app.push_control set stopped = true"));
  const stopped = sender.sent.length;
  assert.ok(stopped < 800);
  await w.admin.query("update app.push_control set stopped = false");
  await run(
    stopAt(900, `update app.dramas set state = 'removed' where id = '${id}'`),
    new Date(NOON.getTime() + 60_000),
  );
  assert.ok(
    sender.sent.length > stopped && sender.sent.length < 1200,
    `${sender.sent.length} sent`,
  );
});
