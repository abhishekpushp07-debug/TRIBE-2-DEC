// VD-116, ruling 55 (plan 07) over the API: the first five come first and stay, and each refusal names what is in the way.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, key, openApi, prepared, released } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("five_api", startApi);
after(close);
const { account: as } = await creator(s, call);

/** @param {number} count */
const drama = (count) => prepared(s, call, [as, count]);
/** The answer to one move, as its status or its code with what it names. @param {string} id @param {string} route @param {object} [body] */
async function move(id, route, body) {
  const send = { as, key: key(), ...(body && { body }) };
  const answer = await call(`POST /api/v1/dramas/${id}/${route}`, send);
  if (answer.status === 200) return "200";
  return [answer.body.code, ...answer.body.issues.map((i) => `${i.path} ${i.code}`)].join(", ");
}
/** The numbers on the public page. @param {string} id */
const shown = async (id) =>
  (await call(`GET /api/v1/public/dramas/${id}`)).body.episodes.map((e) => e.number);
const FIVE = [1, 2, 3, 4, 5].map((n) => `episodes.${n} not_released`).join(", ");

test("VD-116.01 episodes released and hidden inside a draft do not count, for the episode and for the drama", async () => {
  const [early, late] = [await drama(8), await drama(6)];
  assert.equal(await move(early, "episodes/release", { from: 1, to: 5 }), "200");
  assert.equal(await move(early, "episodes/hide", { from: 1, to: 5 }), "200");
  const refused = `FREE_EPISODES_FIRST, ${FIVE}`;
  assert.equal(await move(early, "episodes/release", { from: 6, to: 8 }), refused);
  assert.equal(await move(late, "episodes/release", { from: 1, to: 6 }), "200");
  assert.equal(await move(late, "episodes/hide", { from: 1, to: 5 }), "200");
  assert.equal(await move(late, "release"), refused);
  const release_at = new Date(Date.now() + 3_600_000).toISOString();
  assert.equal(await move(late, "schedule", { release_at }), refused);
  assert.equal(await move(late, "episodes/show", { from: 1, to: 5 }), "200");
  assert.equal(await move(late, "release"), "200");
  assert.deepEqual(await shown(late), [1, 2, 3, 4, 5, 6]);
});

test("ruling 55: hiding one of the first five names the later ones that must go first; a whole range goes at once", async () => {
  const { id } = await released(s, call, [as, 8]);
  assert.equal(
    await move(id, "episodes/hide", { from: 3, to: 6 }),
    "FREE_EPISODES_FIRST, episodes.7 published, episodes.8 published",
  );
  assert.equal(await move(id, "episodes/hide", { from: 3, to: 8 }), "200");
  assert.equal(
    await move(id, "episodes/show", { from: 6 }),
    "FREE_EPISODES_FIRST, episodes.3 not_released, episodes.4 not_released, episodes.5 not_released",
  );
  const list = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes;
  assert.equal(list.length, 8);
  assert.equal(await move(id, "episodes/show", { from: 3, to: 8 }), "200");
  assert.equal(await move(id, "hide"), "200");
  assert.equal(await move(id, "episodes/hide", { from: 2 }), "200", "nothing of it is public now");
  assert.equal(await move(id, "show"), "FREE_EPISODES_FIRST, episodes.2 not_released");
  assert.equal(await move(id, "episodes/show", { from: 2 }), "200");
  assert.equal(await move(id, "show"), "200");
});

test("VD-116.01 a planned episode 6 waits while one of the first five is hidden", async () => {
  const id = await drama(6);
  assert.equal(await move(id, "episodes/release", { from: 1, to: 5 }), "200");
  assert.equal(await move(id, "release"), "200");
  const release_at = new Date(Date.now() + 3_600_000).toISOString();
  assert.equal(await move(id, "episodes/schedule", { from: 6, release_at }), "200");
  const waiting = async () =>
    (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes.at(-1)?.waiting;
  assert.equal(await waiting(), null);
  assert.equal(await move(id, "episodes/hide", { from: 4 }), "200");
  assert.equal(await waiting(), "FREE_EPISODES_FIRST");
});

test("a draft with something the platform removed stays, with the verdict on its file", async () => {
  const id = await drama(2);
  const file = only(
    await s.seed(
      `insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst)
       select id, sha256, 'block', 'test', 'p1', 1 from app.media_assets where drama_id = $1 limit 1 returning asset_id as id`,
      [id],
    ),
  ).id;
  const remove = "update app.episodes set state = 'removed', by_law = true where media_id = $1";
  await s.asWorker(remove, [file]);
  const { revision } = (await call(`GET /api/v1/dramas/${id}`, { as })).body;
  const refused = await call(`DELETE /api/v1/dramas/${id}`, { as, match: revision });
  assert.deepEqual([refused.status, refused.body.code], [403, "REMOVED_BY_PLATFORM"]);
  const left = await s.seed("select id from app.safety_verdicts where asset_id = $1", [file]);
  assert.equal(left.length, 1);
  const events = "select from app.outbox_events where topic = 'drama.deleted' and subject_id = $1";
  assert.equal((await s.seed(events, [id])).length, 0);
});

test("VD-110.05 a rating below an episode that is out is refused before the drama's release too", async () => {
  const id = await drama(1);
  const rate = "update app.episodes set rating = 'UA16', descriptors = '{sex}' where drama_id = $1";
  await s.as(as, rate, [id]);
  assert.equal(await move(id, "episodes/release", { from: 1 }), "200");
  const { revision, rating } = (await call(`GET /api/v1/dramas/${id}`, { as })).body;
  assert.equal(rating, "UA16");
  const body = { rating: "U", descriptors: [] };
  const lower = await call(`PATCH /api/v1/dramas/${id}`, { as, match: revision, body });
  assert.deepEqual([lower.status, lower.body.code], [403, "DECLARATION_FINAL"]);
  assert.equal(await move(id, "release"), "200");
  const page = (await call(`GET /api/v1/public/dramas/${id}`)).body;
  assert.deepEqual([page.rating, page.age_step], ["UA16", true]);
});
