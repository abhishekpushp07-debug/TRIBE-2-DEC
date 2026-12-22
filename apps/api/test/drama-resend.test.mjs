// VD-502.04 with VD-506: the answer to a phone is lost, the person signs in, and the phone sends the same records again.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beacon, call, creator, drama, list, send, ticket } from "../../../db/test/beacon-lab.ts";
import { counts, countNow, days } from "../../../db/test/roll-lab.ts";
import { indiaDay, makeDay, newAccount, read, uuid, wait } from "../../../db/test/drama-lab.ts";

// With its partition the day gets the salt for the codes of paused plays, as the worker makes it a week ahead.
await makeDay(await indiaDay(0));

/** One call with a record of every kind. */
function said() {
  const at = Date.now();
  const signals = [{ id: uuid(), kind: "card_tapped", drama: drama.id, at }];
  const cards = { id: uuid(), at, list: "v7", shown: [{ drama: drama.id, place: 0, cover: 2 }] };
  const one = beacon({ at });
  return (/** @type {string} */ text) => send(text, [one], { signals, cards });
}
const numbers = async () => ({
  plays: (await days()).map((/** @type {any} */ d) => [d.starts, d.views, d.watched_ms]),
  tapped: await counts("card_tapped"),
  shown: await counts("shown"),
});
const ONCE = { plays: [[1, 1, 5000]], tapped: [["", 1, 1]], shown: [["2", 1, 1]] };

/** @type {[when: string, counted: boolean, paused: boolean][]} */
const ways = [
  ["in the same minute", false, false],
  ["after it was counted", true, false],
  ["made in a pause", true, true],
];
for (const [when, counted, paused] of ways)
  test(`a record sent again after the sign-in counts once: ${when}`, async () => {
    const [who, text] = [await newAccount(), ticket()];
    if (paused) await call("PUT history/paused", { ticket: text, body: { paused } });
    await wait(5);
    const say = said();
    assert.equal((await say(text)).status, 200);
    if (counted) await countNow();
    const joined = await read(await call("POST merge", { who, ticket: text }));
    assert.equal(joined.state, "joined");
    assert.equal((await say(text)).status, 200);
    await countNow();
    assert.deepEqual(await numbers(), ONCE);
    assert.deepEqual(await list(text), [], "nothing is left under the guest");
    const mine = await read(await call("GET history", { who }));
    assert.equal(mine.items.length, paused ? 0 : 1, "the place is the account's");
  });

test("what a creator watched as a guest and sent only after signing in counts nowhere", async () => {
  const text = ticket();
  const say = said();
  await wait(5);
  assert.equal(
    (await read(await call("POST merge", { who: creator, ticket: text }))).state,
    "joined",
  );
  assert.equal((await say(text)).status, 200);
  await countNow();
  assert.deepEqual(await numbers(), { plays: [], tapped: [], shown: [] });
});
