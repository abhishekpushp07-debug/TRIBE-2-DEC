// VD-312.04: the next cards after a creator hides one episode and releases another by the routes of the Studio.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { nextEpisode } from "../../../packages/policy/dist/next.js";
import { creator, key, mover, openApi, prepared } from "../../../db/test/drama-api.ts";
import { wait } from "../../../db/test/drama-lab.ts";
import { startApi } from "../dist/test/harness.js";

const EDGE = {
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "https://edge.example",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};
const { s, call, close } = await openApi("next", (env) => startApi({ ...env, ...EDGE }));
after(close);
const { account: as } = await creator(s, call);

/** What a phone reads after an episode. @param {string} id @param {number} number */
async function read(id, number) {
  const { status, text, headers } = await call(
    `GET /api/v1/public/dramas/${id}/next?after=${number}`,
  );
  assert.equal(status, 200, text);
  return { ...JSON.parse(text), lives: String(headers.get("cache-control")) };
}
/** The most seconds between a change and its sight on a phone, beside those in this process: the phone keeps an answer, the edge keeps it and serves it while it asks again. @param {string} rule */
function livesOf(rule) {
  const [phone = 0, edge = 0, refill = 0] = [
    ...rule.matchAll(/(?:max-age|s-maxage|stale-while-revalidate)=(\d+)/gu),
  ].map(([, seconds]) => Number(seconds));
  assert.ok(phone > 0 && edge > 0 && refill > 0, rule);
  return phone + edge + refill;
}
/** Somebody who may see the whole drama, and the episodes that the pass opens. @param {string} id */
async function holder(id) {
  const viewer = await s.account();
  await s.seed(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', $3)",
    [viewer.id, id, key()],
  );
  return async () => {
    const { status, text } = await call(`POST /api/v1/dramas/${id}/pass`, { as: viewer });
    assert.equal(status, 200, text);
    return JSON.parse(text).episodes.map((/** @type {any} */ one) => one.number);
  };
}

test("VD-312.04 7 is hidden and 9 released while phones play 5: the next read within 60 s shows 6, 8 and 9, and who taps the old card of 7 goes on to 8", async () => {
  const id = await prepared(s, call, [as, 9]);
  const move = mover(call, as, id);
  await move("episodes/release", { from: 1, to: 8 });
  await move("release");
  const opened = await holder(id);
  const cards = async (/** @type {number} */ number) =>
    (await read(id, number)).episodes.map((/** @type {any} */ card) => card.number);
  assert.deepEqual(await cards(5), [6, 7, 8]);
  assert.deepEqual(await opened(), [1, 2, 3, 4, 5, 6, 7, 8]);

  await move("episodes/hide", { from: 7 });
  await move("episodes/release", { from: 9 });
  const moved = Date.now();
  while (String(await cards(5)) !== "6,8,9") {
    assert.ok(Date.now() - moved < 15_000);
    await wait(50);
  }
  const here = (Date.now() - moved) / 1_000;
  assert.ok(livesOf((await read(id, 5)).lives) + here < 60);

  // The old card: its pass does not open 7, the page names it as away, and what follows it is 8.
  assert.deepEqual(await opened(), [1, 2, 3, 4, 5, 6, 8, 9]);
  const page = await call(`GET /api/v1/public/dramas/${id}`);
  const { order } = JSON.parse(page.text);
  assert.deepEqual(nextEpisode(order, 6, "all"), { kind: "play", number: 8, away: [7] });
  assert.deepEqual(await cards(7), [8, 9]);
});
