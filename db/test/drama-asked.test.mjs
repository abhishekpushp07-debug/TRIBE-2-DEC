// VD-110.11 (plan 07): a new video asks again whether AI made it: over the API, by SQL as its login, and in the release round.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { releaseDue } from "../../apps/worker/dist/src/release.js";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { creator, draft, key, mover, openApi, released, slots } from "./drama-api.ts";
import { only, outcome } from "./drama.ts";

const { s, call, close } = await openApi("asked", startApi);
after(close);
const { account: as } = await creator(s, call);

/** The creator sends a video for an episode. @param {string} drama @param {number} number */
async function send(drama, number) {
  const add = `insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key)
    select owner_id, drama_id, id, 'episode', 1, '{x}', gen_random_uuid()::text from app.episodes
    where drama_id = $1 and number = $2 returning id`;
  return only(await s.as(as, add, [drama, number])).id;
}
/** The worker has converted it, the check has passed it, and it takes its place. @param {string} file */
async function arrive(file) {
  await s.asWorker(
    `update app.media_assets set state = 'processing', sha256 = repeat('c', 64), duration_ms = 90000,
       package = replace(gen_random_uuid()::text, '-', ''), digest = repeat('d', 64), manifest = '{"v":1}' where id = $1`,
    [file],
  );
  await s.asWorker(
    `insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst)
     values ($1, repeat('c', 64), 'pass', 'test', 'test', 0)`,
    [file],
  );
  assert.equal(only(await s.asWorker("select app.settle_media($1) as word", [file])).word, "ready");
}
/** @param {string} id */
const read = async (id) => (await call(`GET /api/v1/dramas/${id}`, { as })).body;
/** @param {string} id @param {object} body */
const edit = async (id, body) =>
  call(`PATCH /api/v1/dramas/${id}`, { as, match: (await read(id)).revision, body });
/** A move that waits for the answer. @param {string} id @param {string} route @param {object} [body] */
async function waits(id, route, body) {
  const refused = await call(`POST /api/v1/dramas/${id}/${route}`, {
    as,
    key: key(),
    ...(body && { body }),
  });
  assert.deepEqual([refused.status, refused.body.code], [409, "DETAILS_MISSING"], route);
  assert.deepEqual(refused.body.issues, [{ path: "ai_made", code: "missing" }], route);
}
/** @param {string} table @param {string} where */
const out = (table, where) =>
  outcome(s.as(as, `update app.${table} set state = 'published' where ${where} returning id`));

test("VD-110.11 another video in place of the first asks the question again, and nothing goes out before the answer", async () => {
  const { id } = await draft(call, as, 2);
  await s.ready(id);
  assert.equal((await read(id)).ai_made, false);
  const file = await send(id, 1);
  assert.equal((await read(id)).ai_made, false, "the old video is still in its place");
  await arrive(file);
  assert.equal((await read(id)).ai_made, null);
  await waits(id, "release");
  await waits(id, "schedule", { release_at: new Date(Date.now() + 3_600_000).toISOString() });
  await waits(id, "episodes/release", { from: 1, to: 2 });
  assert.equal(await out("dramas", `id = '${id}'`), "TS007");
  assert.equal(await out("episodes", `drama_id = '${id}' and number = 1`), "TS007");
  assert.equal((await edit(id, { title: "Another title" })).body.ai_made, null, "no answer yet");
  await waits(id, "release");

  const said = await edit(id, { ai_made: false });
  assert.deepEqual([said.status, said.body.ai_made], [200, false]);
  const move = mover(call, as, id);
  await move("episodes/release", { from: 1, to: 2 });
  assert.equal((await move("release")).state, "published");
});

test("VD-110.11 a drama that is out asks for each later video too; its page keeps its word meanwhile", async () => {
  const { id, move } = await released(s, call, [as, 5]);
  await slots(call, as, [id, 1]);
  await arrive(await send(id, 6));
  assert.equal((await read(id)).ai_made, null);
  const page = await call(`GET /api/v1/public/dramas/${id}`);
  assert.match(page.text, /"ai_made":false/u);
  await waits(id, "episodes/release", { from: 6 });
  assert.equal(await out("episodes", `drama_id = '${id}' and number = 6`), "TS007");
  assert.equal((await edit(id, { ai_made: false })).body.ai_made, false, "said once more");
  await move("episodes/release", { from: 6 });

  await slots(call, as, [id, 1]);
  await arrive(await send(id, 7));
  assert.equal((await edit(id, { ai_made: true })).body.ai_made, true);
  await move("episodes/release", { from: 7 });
  // A yes covers what comes later, and stays.
  await slots(call, as, [id, 1]);
  await arrive(await send(id, 8));
  assert.equal((await read(id)).ai_made, true);
  await move("episodes/release", { from: 8 });
  const no = await edit(id, { ai_made: false });
  assert.deepEqual([no.status, no.body.code], [403, "DECLARATION_FINAL"]);
});

test("VD-110.11 an answer given while the new video is still converted counts for it", async () => {
  const { id } = await draft(call, as, 1);
  await s.ready(id);
  const file = await send(id, 1);
  assert.equal((await edit(id, { ai_made: false })).status, 200);
  await arrive(file);
  assert.equal((await read(id)).ai_made, false);
  await mover(call, as, id)("release");
});

test("VD-110.11 a planned release waits for the answer, says so and stops nobody else's", async () => {
  const soon = { release_at: new Date(Date.now() + 1500).toISOString() };
  const [asked, other] = [await released(s, call, [as, 5]), await draft(call, as, 1)];
  await slots(call, as, [asked.id, 1]);
  for (const id of [asked.id, other.id]) await s.ready(id);
  await asked.move("episodes/schedule", { from: 6, ...soon });
  await mover(call, as, other.id)("schedule", soon);
  await arrive(await send(asked.id, 6));
  await new Promise((done) => setTimeout(done, 1600));
  assert.ok((await releaseDue(s.worker, "w-1")) >= 1);
  assert.equal(await releaseDue(s.worker, "w-1"), 0, "nothing is due any more");
  assert.equal((await read(other.id)).state, "published");
  const six = async () =>
    (await call(`GET /api/v1/dramas/${asked.id}/episodes`, { as })).body.episodes[5];
  assert.deepEqual(
    [(await six())?.state, (await six())?.waiting],
    ["scheduled", "DETAILS_MISSING"],
  );
  assert.equal((await edit(asked.id, { ai_made: false })).status, 200);
  assert.equal(await releaseDue(s.worker, "w-1"), 1);
  assert.equal((await six())?.state, "published");
});
