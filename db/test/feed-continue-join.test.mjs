// VD-408.08, VD-810.13 (plan 07): the row of a guest and the row of his account become one at sign-in, and a card that was taken
// off stays off on every phone.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { GuestPhone, TICKETS } from "./feed-guest.ts";
import { Member } from "./feed-member.ts";
import { plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

let api = "";
const app = await FeedApp.open(
  "feed_continue_join",
  async (env) => {
    const started = await startApi({ ...env, ...TICKETS });
    api = started.url;
    return started;
  },
  buildFeed,
);
after(() => app.close());
const dramas = await plant(
  app.s,
  times(52, (i) => ({ channel: app.channel(i), minutes: 3000 + i })),
);
const drama = (/** @type {number} */ i) => dramas[i] ?? "";
/** Every card of the row, over all its pages: drama and second. @param {Member} who */
async function row(who) {
  /** @type {[string, number][]} */
  const cards = [];
  for (let next = ""; ;) {
    const { status, body, text } = await who.ask(`GET /api/v1/me/continue${next}`);
    assert.equal(status, 200, text);
    for (const {
      drama: { id },
      episode,
    } of body.items)
      cards.push([id, episode.position_ms / 1000]);
    if (body.next === null) return cards;
    next = `?before=${body.next}`;
  }
}
test("VD-408.08 50 dramas on both sides: one card each with the later place, and joining again changes nothing", async () => {
  const me = await Member.join(app);
  const guest = await GuestPhone.open(app, api);
  /** @type {Map<string, number>} */
  const later = new Map();
  for (const [i, id] of dramas.slice(0, 50).entries()) {
    const [here, there] = i % 2 === 0 ? [i + 1, i + 2] : [i + 2, i + 1];
    // The later place is the lower one in a third of them: a jump back counts as much as going on.
    const seconds = i % 3 === 0 ? [31, 62] : [62, 31];
    await guest.places.watch([id], { seconds: seconds[0] ?? 0, minutes: here });
    await me.watch([id], { seconds: seconds[1] ?? 0, minutes: there });
    later.set(id, (here < there ? seconds[0] : seconds[1]) ?? 0);
  }
  await guest.places.watch([drama(50)], { seconds: 45, minutes: 1 });
  await me.watch([drama(51)], { seconds: 46, minutes: 70 });
  later.set(drama(50), 45).set(drama(51), 46);
  await guest.join(me);
  const joined = await row(me);
  assert.equal(joined.length, 52, "one card for each drama");
  assert.deepEqual(new Map(joined), later);
  await guest.join(me);
  assert.deepEqual(await row(me), joined, "the same cards in the same order");
});

test("VD-810.13 a card taken off on one phone is off on the other, an old record of that one does not bring it back, a new one does", async () => {
  const a = await Member.join(app);
  const b = await a.again();
  await a.watch([drama(0), drama(1)], { seconds: 60, minutes: 30 });
  const ids = async (/** @type {Member} */ who) => (await row(who)).map(([one]) => one).sort();
  assert.deepEqual(await ids(b), [drama(0), drama(1)].sort());
  const start = performance.now();
  assert.equal((await a.ask(`DELETE /api/v1/me/continue/${drama(0)}`)).status, 200);
  assert.deepEqual(await ids(b), [drama(1)]);
  assert.ok(performance.now() - start < 60_000);
  await b.watch([drama(0)], { seconds: 80, minutes: 45 });
  assert.deepEqual(await ids(a), [drama(1)], "it was watched before the card was taken off");
  await b.watch([drama(0)], { seconds: 85, minutes: 0 });
  assert.deepEqual(await ids(a), [drama(0), drama(1)].sort());
});
