// VD-607.07 (plan 07): what a drama page opens with: its trailer, else its first episode, else its cover. The phone chooses with
// what this answer says, so the answer has to say it in all four cases.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { creator, openApi, released } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const EDGE = {
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "https://edge.example",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};
const { s, call, close } = await openApi("opening", (env) => startApi({ ...env, ...EDGE }));
after(close);
const { account: as } = await creator(s, call);

const CAN_START = /"base":"https:[^"]+".*"file":"[^"]+\.m3u8"/u;

/** @param {string} id */
async function opening(id) {
  const { status, body, text } = await call(`GET /api/v1/public/dramas/${id}`);
  assert.equal(status, 200, text);
  const [first] = body.episodes;
  return {
    trailer: JSON.stringify(body.trailer?.play ?? null),
    first: first?.number === 1 ? JSON.stringify(first.play ?? null) : null,
    cover: JSON.stringify(body.cover?.play ?? null),
  };
}
/** Gives a drama a finished cover and trailer, as the converter leaves them. @param {string} id */
async function dressed(id) {
  await s.seed(
    `with m as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, duration_ms, package, digest, manifest)
       select $1, $2, kind, 1, '{x}', 'k/' || gen_random_uuid(), 'ready', repeat('a', 64), 30000,
         replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v":1}'
       from unnest(array['cover', 'trailer']) kind returning id, kind)
     select id, kind from m`,
    [as.id, id],
  );
  await s.seed(
    `update app.dramas d set cover_id = (select id from app.media_assets where drama_id = d.id and kind = 'cover'),
       trailer_id = (select id from app.media_assets where drama_id = d.id and kind = 'trailer') where id = $1`,
    [id],
  );
}
/** The edge copy of a page lives ten seconds inside the process, so each case has a drama of its own. */
const drama = async () => (await released(s, call, [as, 2])).id;

test("VD-607.07 a page with a trailer names it, one without or after its removal names episode 1, a held episode 1 leaves the cover", async () => {
  const [plain, whole, removed, held] = [
    await drama(),
    await drama(),
    await drama(),
    await drama(),
  ];
  await Promise.all([dressed(whole), dressed(removed), dressed(held)]);
  await s.as(as, "update app.dramas set trailer_id = null where id = $1", [removed]);
  await s.as(as, "update app.dramas set trailer_id = null where id = $1", [held]);
  await s.asWorker("update app.episodes set held = true where drama_id = $1 and number = 1", [
    held,
  ]);

  const withTrailer = await opening(whole);
  assert.match(withTrailer.trailer, CAN_START);
  for (const id of [plain, removed]) {
    const { trailer, first } = await opening(id);
    assert.equal(trailer, "null");
    assert.match(first ?? "", CAN_START, "the first episode can start");
  }
  const { trailer, first, cover } = await opening(held);
  assert.deepEqual(
    [trailer, first],
    ["null", null],
    "the held episode is not in the answer at all",
  );
  assert.match(cover, /"base":"[^"]+"/u);
});
