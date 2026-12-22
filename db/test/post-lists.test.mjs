// VD-523: where a post reaches its followers, and how fast: Following, the line for the bell All, and the edge's copy of a
// channel's page when posts come at their time and when they are deleted.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { TestSender } from "../../apps/worker/dist/src/testing/push-sender.js";
import { edgeCopy } from "./edge-copy.ts";
import { pause } from "./outbox-kit.ts";
import { Phones } from "./social-phones.ts";
import { at, items, word } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @type {Phones} */
let p;
/** @type {import("./social-world.ts").World} */
let w;
before(async () => {
  p = await Phones.open("postlist");
  ({ w } = p);
});
after(async () => {
  await w.close();
});

/** @typedef {import("./social-world.ts").Person} Person */
/** @param {Named} who @param {Record<string, unknown>} body */
async function post(who, body) {
  const id = randomUUID();
  const made = await w.call(`PUT /api/v1/creator/posts/${id}`, who, body);
  assert.equal(made.status, 200, made.text);
  return id;
}
/** @param {Person} me @param {string} channel @param {"all" | "some" | "none"} [alerts] */
const follow = (me, channel, alerts = "all") =>
  w.call(`PUT /api/v1/me/channels/${channel}/follow`, me, { alerts });
/** @param {Person} me */
const following = async (me, after = "") =>
  (await w.call(`GET /api/v1/me/following/posts${after}`, me)).body;
/** The lines of posts in the inbox. @param {Person} me */
const lines = async (me) => {
  const list = at((await w.call("GET /api/v1/me/alerts", me)).body, "posts");
  return Array.isArray(list) ? list : [];
};
/** @param {import("./social-world.ts").Json} body */
const texts = (body) => items(body).map((entry) => word(entry, "text"));

test("Following holds the posts of every channel I follow, newest first and page by page; no plan, no block, no stranger", async () => {
  const me = await w.person();
  const [one, two, asked] = [await w.named(), await w.named(), await w.named()];
  for (const { channel } of [one, asked]) await follow(me, channel);
  await follow(me, two.channel, "none");
  const drama = { id: (await w.drama(one, 1)).id, title: "Secret title" };
  await post(one, { text: "A trailer is out", drama_id: drama.id });
  for (let n = 1; n <= 9; n += 1) await post(one, { text: `One ${n}` });
  for (let n = 1; n <= 9; n += 1) await post(two, { text: `Two ${n}` });
  await post(await w.named(), { text: "Of a channel I do not follow" });
  const closes_at = new Date(Date.now() + 3_600_000).toISOString();
  await post(two, { text: "Two tomorrow", publish_at: closes_at });
  const choices = ["Yes", "No"];
  await post(asked, { text: "Which end?", choices, closes_at });
  await post(asked, { text: "Tu k a m i n a" });

  const newest = await following(me);
  assert.deepEqual(texts(newest).slice(0, 2), ["Which end?", "Two 9"]);
  const channel = { id: asked.channel, name: `Viewer ${asked.handle}` };
  assert.partialDeepStrictEqual(items(newest)[0], { channel, votes: null, choices, new: true });
  assert.deepEqual([texts(newest).length, texts(newest).at(-1)], [20, "A trailer is out"]);
  await post(asked, { text: "One more" });
  const first = await following(me);
  const rest = await following(me, `?after=${word(first, "next")}`);
  assert.deepEqual([texts(first).length, texts(rest)], [20, ["A trailer is out"]]);
  assert.partialDeepStrictEqual(rest, { items: [{ drama }], next: null });
  for (const list of ["me/following", "creator", `public/channels/${one.channel}`])
    assert.equal((await w.call(`GET /api/v1/${list}/posts?after=1_2`, me)).status, 400, list);
  assert.equal((await w.call("GET /api/v1/me/following/posts")).status, 401);
  await w.as(me, "insert into app.blocks (owner_id, account_id) values ($1, $2)", [me.id, two.id]);
  const left = texts(await following(me));
  assert.ok(left.length === 12 && !left.some((text) => text.startsWith("Two")));
  await w.call(`DELETE /api/v1/me/channels/${one.channel}/follow`, me);
  assert.deepEqual(texts(await following(me)), ["One more", "Which end?"]);
});

/** @param {Named} creator */
async function crowd(creator) {
  /** @type {Person[]} */
  const fans = [];
  const fan = async () => {
    const me = await w.person();
    await follow(me, creator.channel);
    await p.phone(me);
    return me;
  };
  while (fans.length < 1000) fans.push(...(await Promise.all(Array.from({ length: 20 }, fan))));
  return fans;
}
test("1,000 followers with the bell on All find one line for a post, and 0 pushes go out", async () => {
  const creator = await w.named();
  const { id: drama } = await w.drama(creator, 5);
  const fans = await crowd(creator);
  const [some, none] = [await w.person(), await w.person()];
  await follow(some, creator.channel, "some");
  await follow(none, creator.channel, "none");
  await w.admin.query("update app.releases set push = 'skipped' where push <> 'skipped'");
  const text = "Season two starts on Friday";
  const id = await post(creator, { text });
  const channel = { id: creator.channel, name: "Test channel" };
  let found = 0;
  for (let n = 0; n < fans.length; n += 50)
    for (const list of await Promise.all(fans.slice(n, n + 50).map(lines))) {
      assert.equal(list.length, 1);
      assert.partialDeepStrictEqual(list[0], { id, channel, text, new: true });
      found += 1;
    }
  assert.equal(found, 1000);
  assert.deepEqual([await lines(some), await lines(none)], [[], []], "the bell on All alone");
  const sender = new TestSender();
  const noon = new Date(`${new Date().toISOString().slice(0, 10)}T06:30:00Z`).getTime();
  const [tomorrow, after] = [new Date(noon + 86_400_000), new Date(noon + 2 * 86_400_000)];
  await p.run(sender.send, tomorrow);
  assert.equal(sender.sent.length, 0, "a post never sends a push");
  await p.release(drama, after);
  await p.run(sender.send, after);
  assert.equal(sender.sent.length, 1000, "the same phones do hear of an episode");
  const [me = some] = fans;
  await w.call("PUT /api/v1/me/inbox/seen", me);
  assert.partialDeepStrictEqual(await lines(me), [{ id, new: false }]);
});

/** @typedef {{ who: Named, id: string, at: number }} Plan */
/** Ten posts for each channel, a second apart. @param {Named[]} channels @param {number} start */
async function planned(channels, start) {
  /** @type {Plan[]} */
  const plans = [];
  for (const [k, who] of channels.entries())
    for (let n = 0; n < 10; n += 1) {
      const when = start + 1000 * n + 200 * k;
      const body = { text: `Planned ${k} ${n}`, publish_at: new Date(when).toISOString() };
      plans.push({ who, id: await post(who, body), at: when });
    }
  assert.ok(Date.now() < start, "all are planned before the first is due");
  return plans;
}
test("50 planned posts are out at the edge within 30 s of their time, and 50 deleted ones gone within 60 s", async () => {
  const edge = edgeCopy(w.api.url);
  const channels = await Promise.all(Array.from({ length: 5 }, () => w.named()));
  const plans = await planned(channels, Date.now() + 6000);
  /** How many milliseconds after `since` each is there, or gone, at the edge. @param {boolean} there @param {(plan: Plan) => number} since */
  async function waits(there, since) {
    const [open, end] = [new Set(plans), Date.now() + 100_000];
    /** @type {number[]} */
    const took = [];
    while (open.size > 0) {
      assert.ok(Date.now() < end, `${open.size} are still open`);
      const pages = await Promise.all(
        channels.map(({ channel }) => edge.read(`/api/v1/public/channels/${channel}/posts`)),
      );
      const [all, now] = [pages.join(""), Date.now()];
      for (const plan of [...open].filter(({ id }) => all.includes(id) === there)) {
        took.push(now - since(plan));
        open.delete(plan);
      }
      await pause(100);
    }
    return took;
  }
  const out = await waits(true, (plan) => plan.at);
  assert.ok(Math.min(...out) >= 0, "none before its time");
  assert.ok(Math.max(...out) <= 30_000, `the slowest took ${Math.max(...out)} ms`);
  const deleted = Date.now();
  for (const { who, id } of plans)
    assert.equal((await w.call(`DELETE /api/v1/creator/posts/${id}`, who)).status, 200);
  const gone = await waits(false, () => deleted);
  assert.deepEqual([out.length, gone.length], [50, 50]);
  assert.ok(Math.max(...gone) <= 60_000, `the slowest took ${Math.max(...gone)} ms`);
});
