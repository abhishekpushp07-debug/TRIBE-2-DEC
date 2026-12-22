// VD-424.03, VD-424.09 (plan 07): with the database and then the whole API gone, the edges alone go on for a day; and new
// processes that find no database take nothing of that away.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Front } from "./feed-front.ts";
import { HOUR, MINUTE } from "./feed-world.ts";

const PHONES = 50;
/** What a phone reads when the app is opened. */
const OPENED = [
  "home?language=hi",
  ...[1, 2, 3].map((n) => `feed?language=hi&version=1&page=${n}`),
  "feed?language=hi&list=trending",
];
const front = await Front.open("feed_away");
after(() => front.close());
await front.plant(60);

/** Every phone opens the app: all it reads is there, with cards. Answers the cards of the feed. */
async function open() {
  for (let phone = 0; phone < PHONES; phone += 1)
    for (const path of OPENED) assert.match(await front.text(path), /"dramas":\[\{/u, path);
  const pages = OPENED.filter((path) => path.startsWith("feed?"));
  const cards = (await Promise.all(pages.map((path) => front.cards(path)))).flat();
  return [...new Map(cards.map((card) => [card.id, card])).values()];
}

test("VD-424.03 the database gone, then the API, and 23 hours later 50 phones open and 50 dramas play: 0 failures", async (t) => {
  const now = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now });
  await open();
  front.app.line.close();
  t.mock.timers.setTime(now + MINUTE);
  await open();
  await front.behind[0]?.stop();
  t.mock.timers.setTime(now + 23 * HOUR);
  const cards = await open();
  assert.equal(cards.length, 60);
  for (const card of cards.slice(0, PHONES)) assert.deepEqual(await front.plays(card), [200, 200]);
});

test("VD-424.09 two new processes without a database answer that they are busy, and the good copies at the edge stay", async (t) => {
  const now = Date.now() + HOUR;
  t.mock.timers.enable({ apis: ["Date"], now });
  front.behind.splice(0, 1, await front.more(), await front.more());
  for (const path of [OPENED[0] ?? "", OPENED[1] ?? ""]) {
    const { status, headers, body } = await front.origin(path);
    assert.deepEqual([status, headers.get("cache-control")], [503, "no-store"]);
    assert.ok(Number(headers.get("retry-after")) > 0);
    assert.match(body.toString(), /"code":"DB_UNAVAILABLE"/u);
  }
  const never = "feed?language=ta";
  for (let minute = 0; minute < 10; minute += 1) {
    t.mock.timers.setTime(now + minute * MINUTE);
    await open();
    assert.equal((await front.pages.get(never)).status, 503, "nobody has a copy of it");
  }
  const copies = [...front.pages.copies].map(([path, { answer }]) => [
    path,
    answer.body.toString(),
  ]);
  assert.deepEqual(copies.map(([path]) => path).toSorted(), OPENED.toSorted());
  for (const [path, text] of copies) assert.doesNotMatch(text ?? "", /"dramas":\[\]/u, path);
});
