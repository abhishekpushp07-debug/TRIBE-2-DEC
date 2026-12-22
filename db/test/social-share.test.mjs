// VD-522: a share counts once per viewer, target and day, says nothing about the sharer, and a flood does not lift it.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, items, World } from "./social-world.ts";

/** @type {World} */
let w;
/** @type {typeof import("../../apps/worker/dist/src/social/counts.js")} */
let counts;
/** @type {typeof import("../../apps/worker/dist/src/social/sweep.js")} */
let sweep;
/** @type {import("./social-world.ts").Person} */
let creator;

before(async () => {
  w = await World.open("socshare", "app.shares");
  counts = await import("../../apps/worker/dist/src/social/counts.js");
  sweep = await import("../../apps/worker/dist/src/social/sweep.js");
  creator = await w.person();
});
after(async () => {
  await w.close();
});

const SIGNS = "0123456789abcdefghjkmnpqrstvwxyz";
/** A link id as a phone makes it. */
const link = () => Array.from(randomBytes(10), (byte) => SIGNS[byte % 32]).join("");
/** @param {string} target @param {import("./social-world.ts").Person | null} [who] */
const share = (target, who, id = link()) =>
  w.call("POST /api/v1/viewer/share", who, { target, link: id });
/** As a guest, whose ticket the play lane will read. @param {string[]} viewers @param {string} target @param {string} from */
const guestShare = (viewers, target, from) =>
  w.as(creator, "select app.share($1, $2, $3, $4)", [viewers, target, link(), from]);
/** @param {string} id */
async function shown(id) {
  await counts.foldCounts(w.work);
  const read = await w.call(`GET /api/v1/public/counts?ids=${id}`);
  return Number(at(items(read.body)[0] ?? null, "shares"));
}

test("one viewer, one target, one day is one share, and the next day is another", async () => {
  const [me, other, drama] = [await w.person(), await w.person(), await w.drama(creator)];
  const [episode = ""] = drama.episodes;
  const taps = await Promise.all(Array.from({ length: 5 }, () => share(drama.id, me)));
  assert.deepEqual(new Set(taps.map((r) => r.status)), new Set([200]));
  const again = link();
  await share(episode, me, again);
  await share(episode, me, again);
  assert.equal(await w.count("select count(*) n from app.shares where link = $1", [again]), 1);
  assert.deepEqual([await shown(drama.id), await shown(episode)], [1, 1]);
  await share(drama.id, other);
  assert.equal(await shown(drama.id), 2);
  await w.admin.query("update app.shares set day = day - 1 where viewer_id = $1", [me.id]);
  await share(drama.id, me);
  assert.equal(await shown(drama.id), 3);
  await w.admin.query("update app.target_counts set n = 9 where target_id = $1", [drama.id]);
  assert.equal(await counts.recount(w.work), 1);
  assert.equal(await shown(drama.id), 3);
});

test("a guest's share counts once, also when he signs in and shares again the same day", async () => {
  const [guest, me, drama] = [randomUUID(), await w.person(), await w.drama(creator)];
  await Promise.all(Array.from({ length: 4 }, () => guestShare([guest], drama.id, "192.0.2.1")));
  assert.equal(await shown(drama.id), 1);
  await guestShare([me.id, guest], drama.id, "192.0.2.1");
  assert.equal(await shown(drama.id), 1);
});

test("one person who shares a drama twenty times does not use up the places of his network", async () => {
  const drama = await w.drama(creator);
  const [eager, other] = [randomUUID(), randomUUID()];
  for (let n = 0; n < 25; n += 1) await guestShare([eager], drama.id, "192.0.2.7");
  await guestShare([other], drama.id, "192.0.2.7");
  assert.equal(await shown(drama.id), 2);
});

test("a link leads to its drama and never says who shared it, and after three days we do not know either", async () => {
  const [me, drama] = [await w.person(), await w.drama(creator)];
  const [episode = ""] = drama.episodes;
  const [one, two] = [link(), link()];
  assert.deepEqual((await share(drama.id, me, one)).body, { link: one });
  await share(episode, me, two);
  const led = await w.call(`GET /api/v1/public/links/${one}`);
  assert.deepEqual(led.body, { drama_id: drama.id, episode_id: null });
  const deep = await w.call(`GET /api/v1/public/links/${two}`);
  assert.deepEqual(deep.body, { drama_id: drama.id, episode_id: episode });
  assert.equal((await w.call(`GET /api/v1/public/links/${link()}`)).status, 404);
  await assert.rejects(w.as(me, "select 1 from app.shares"), { code: "42501" });
  const known = "select count(viewer_id) n from app.shares where link in ($1, $2)";
  await w.admin.query("update app.shares set day = day - 2");
  await sweep.sweepSocial(w.work);
  assert.equal(
    await w.count(known, [one, two]),
    2,
    "the ranking still counts that day anew (feed/inputs.ts)",
  );
  await w.admin.query("update app.shares set day = day - 1");
  await sweep.sweepSocial(w.work);
  assert.equal(await w.count(known, [one, two]), 0);
  assert.equal((await w.call(`GET /api/v1/public/links/${one}`)).status, 200, "the link lives on");
  await w.admin.query("update app.dramas set held = true where id = $1", [drama.id]);
  assert.equal((await w.call(`GET /api/v1/public/links/${one}`)).status, 404);
});

test("only public things are shared, by someone known, under a well-formed link", async () => {
  const [me, drama] = [await w.person(), await w.drama(creator)];
  assert.equal((await share(randomUUID(), me)).status, 404);
  assert.equal((await share("x", me)).status, 400);
  assert.equal((await share(drama.id, me, "short")).status, 400);
  assert.equal((await share(drama.id)).status, 401);
  await w.admin.query("update app.dramas set held = true where id = $1", [drama.id]);
  assert.equal((await share(drama.id, me)).status, 404);
});

test("a flood stops at a limit and moves no count by one percent", async () => {
  const [pest, many, star] = [
    await w.person(),
    await w.drama(creator, 60),
    await w.drama(creator, 0),
  ];
  const statuses = [];
  for (const id of many.episodes) statuses.push((await share(id, pest)).status);
  assert.deepEqual([statuses.filter((s) => s === 200).length, statuses.at(-1)], [50, 429]);
  await w.admin.query(
    "insert into app.target_counts (target_id, metric, n) values ($1, 'shares', 10000)",
    [star.id],
  );
  const from = (/** @type {number} */ n) => `2001:db8:0:1::${n.toString(16)}`;
  for (let n = 0; n < 1100; n += 1) await guestShare([randomUUID()], star.id, from(n));
  assert.equal(await shown(star.id), 10_020, "20 a target and day from one network count");
  const late = await w.drama(creator);
  await guestShare([randomUUID()], late.id, from(1101));
  assert.equal(await shown(late.id), 0, "after 1,000 no share of this network counts");
  const kept = "select count(*) n from app.shares where target_id = any ($1)";
  assert.equal(await w.count(kept, [[star.id, late.id]]), 1101, "but every link works");
  await w.admin.query("update app.share_sources set n = 19999 where target_id = $1", [star.id]);
  await assert.rejects(guestShare([randomUUID()], late.id, from(1102)), /too many shares/u);
});
