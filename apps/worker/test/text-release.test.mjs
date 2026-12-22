// VD-223.03: what a creator planned goes out at its time only with its pass, and what is held stops nobody else.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Stage, only } from "../../../db/test/drama.ts";
import { dueDrama, released } from "../../../db/test/drama-due.ts";
import { releaseDue } from "../dist/src/release.js";

/** @type {Stage} */
let s;
before(async () => {
  s = await Stage.open("textrelease");
});
after(() => s.close());
/** @param {string} id */
const state = async (id) =>
  only(await s.seed("select state from app.dramas where id = $1", [id])).state;

test("VD-223.03 a planned drama whose title or cover has not passed waits, alone, and goes out once it has", async () => {
  const [title, cover, free] = [await dueDrama(s, 1), await dueDrama(s, 1), await dueDrama(s, 1)];
  for (const id of [title, cover, free]) await s.ready(id);
  await s.seed(
    "update app.text_checks set verdict = 'review', reason = 'WORD', wanted = true, body = 'x' where target_id = $1 and field = 'title'",
    [title],
  );
  await s.seed(
    `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, reason)
     select owner_id, id, 'cover', 1, '{x}', 'm/' || id, 'review', 'SAFETY_REVIEW' from app.dramas where id = $1`,
    [cover],
  );
  while ((await releaseDue(s.worker, "test-worker")) > 0);
  assert.deepEqual(await Promise.all([title, cover, free].map(state)), [
    "scheduled",
    "scheduled",
    "published",
  ]);
  assert.deepEqual(await released(s, free), [1]);
  await s.seed(
    "update app.text_checks set verdict = 'pass', reason = null, wanted = false, body = null where target_id = $1",
    [title],
  );
  await s.seed("delete from app.media_assets where drama_id = $1 and kind = 'cover'", [cover]);
  while ((await releaseDue(s.worker, "test-worker")) > 0);
  assert.deepEqual(await Promise.all([title, cover].map(state)), ["published", "published"]);
});
