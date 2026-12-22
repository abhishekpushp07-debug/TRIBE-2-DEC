// VD-713.05: every answer that shows a drama says whether AI made it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "./drama.ts";
import { FeedApp } from "./feed-app.ts";
import { plant } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const edge = {
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "http://127.0.0.1:9",
  EDGE_KEY_ID: "K2TESTKEY",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};
/** @param {Record<string, string>} env */
const start = (env) => startApi({ ...env, ...edge });
const app = await FeedApp.open("ai_answers", start, buildFeed);
after(() => app.close());
const viewer = await app.s.account();

const CHANGE = "update app.dramas set title = 'Chandni Raat', ai_made = $2 where id = $1";
const GRANT = `insert into app.grants (account_id, drama_id, source, source_key)
  values ($1, $2, 'promo', gen_random_uuid()::text)`;
const CODE =
  "insert into app.share_codes (code, drama_id) values (app.share_code(), $1) returning code";

/** @param {string} route @param {typeof viewer} [as] */
async function body(route, as) {
  const answer = await app.call(route, { as });
  assert.equal(answer.status, 200, `${route} ${answer.text}`);
  return JSON.parse(answer.text);
}
/** What each of the six answers says about one drama. @param {string} id @param {string} code */
async function told(id, code) {
  /** @param {{ dramas: { id: string, ai_made: boolean }[] }} list */
  const card = (list) => list.dramas.find((drama) => drama.id === id);
  const answers = {
    "feed card": card(await body("GET /api/v1/public/feed?language=hi")),
    "drama page": await body(`GET /api/v1/public/dramas/${id}`),
    "episode list": await body(`GET /api/v1/public/dramas/${id}/episodes`),
    search: card(await body("GET /api/v1/public/search?q=chandni%20raat")),
    "share page": await body(`GET /api/v1/public/s/${code}`),
    "offline list": await body(`POST /api/v1/dramas/${id}/pass?download=1`, viewer),
  };
  return Object.fromEntries(Object.entries(answers).map(([name, a]) => [name, a?.ai_made]));
}

test("VD-713.05 card, page, episode list, search, share page and offline list say it of an AI drama, and the opposite of another", async () => {
  const where = [{ channel: app.channel(0) }, { channel: app.channel(1) }];
  const [ai = "", other = ""] = await plant(app.s, where);
  const codes = [];
  for (const id of [ai, other]) {
    await app.s.seed(CHANGE, [id, id === ai]);
    await app.s.seed(GRANT, [viewer.id, id]);
    codes.push(only(await app.s.seed(CODE, [id])).code);
  }
  await app.build(0);
  const [first = "", second = ""] = codes;
  const names = ["feed card", "drama page", "episode list", "search", "share page", "offline list"];
  /** @param {boolean} made */
  const all = (made) => Object.fromEntries(names.map((name) => [name, made]));
  assert.deepEqual(await told(ai, first), all(true));
  assert.deepEqual(await told(other, second), all(false));
});
