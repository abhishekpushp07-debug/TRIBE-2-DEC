// VD-110.05, ruling 3 (plan 07): when a UA16 episode lifts a drama, no shared answer holds an address of its episodes any more.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { creator, openApi, released, slots } from "./drama-api.ts";
import { edgeEnv } from "./edge-lab.ts";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { startApi } from "../../apps/api/dist/test/harness.js";

const edge = await edgeEnv("bunny");
const { s, call, close } = await openApi("lifted", (env) => startApi({ ...env, ...edge }));
after(close);
const COVER = `with m as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
    select owner_id, id, 'cover', 1, '{x}', gen_random_uuid()::text, 'ready', repeat('a', 64), replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{}'
    from app.dramas where id = $1 returning id)
  update app.dramas set cover_id = (select id from m) where id = $1`;

/** A released drama with a sixth episode that waits, in the feed. @type {Awaited<ReturnType<typeof released>>} */
let drama;
/** @type {Awaited<ReturnType<typeof creator>>["account"]} */
let as;
before(async () => {
  ({ account: as } = await creator(s, call));
  drama = await released(s, call, [as, 5]);
  await slots(call, as, [drama.id, 1]);
  await s.ready(drama.id);
  await s.seed(COVER, [drama.id]);
  await buildFeed({ pool: s.worker, worker: "w-1" }, new Date());
});
/** The four kinds of public answer that carry addresses. */
async function answers() {
  const page = `/api/v1/public/dramas/${drama.id}`;
  /** @param {string} path */
  const read = async (path) => {
    const { status, text } = await call(`GET ${path}`);
    assert.equal(status, 200, text);
    return text;
  };
  return {
    page: await read(page),
    episodes: await read(`${page}/episodes`),
    next: await read(`${page}/next?after=1`),
    feed: await read("/api/v1/public/feed?language=hi"),
  };
}
/** The folder of its episodes. The cover on its own page stays: that folder is open to everybody. */
const open = (/** @type {string} */ text) => text.includes(`/p/${drama.id}/`);

test("VD-110.05 after the lift no answer has a free address of the drama, and the old ones are on their way to the block list", async () => {
  for (const [kind, text] of Object.entries(await answers())) assert.equal(open(text), true, kind);
  await s.as(
    as,
    "update app.episodes set rating = 'UA16', descriptors = '{violence}' where drama_id = $1 and number = 6",
    [drama.id],
  );
  await drama.move("episodes/release", { from: 6 });
  const start = performance.now();
  let now = await answers();
  while (Object.values(now).some(open)) {
    assert.ok(performance.now() - start < 10_000, "still an address after 10 s");
    await new Promise((done) => setTimeout(done, 100));
    now = await answers();
  }
  assert.match(now.page, /"rating":"UA16".*"age_step":true/u);
  assert.match(now.next, /"age_step":true/u);
  assert.equal(now.feed.includes(drama.id), false, "a default list does not name it");
  const blocked = await s.seed(
    `select b.kind as word from app.edge_blocks b join app.media_assets m on m.package = b.name
     join app.episodes e on e.media_id = m.id where e.drama_id = $1 and e.number <= 5`,
    [drama.id],
  );
  assert.deepEqual(
    blocked.map((row) => row.word),
    ["free", "free", "free", "free", "free"],
  );
});
