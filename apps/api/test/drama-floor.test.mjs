// VD-110.06, VD-110.02 (plan 07): staff raise a rating for good, in all seven reasons, and its creator cannot take it back.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { DESCRIPTORS } from "@tribe/validators";
import { served } from "../../../db/test/safety-api.ts";

const { db, call, api, close } = await served("floor");
after(close);
const staff = await db.staff("reviewer");
/** @param {string} id @param {object} body */
const rate = (id, body) => call(`POST /staff/dramas/${id}/rating`, body, staff);
/** @param {string} id */
async function ratingOf(id) {
  const [row] = await db.admin("select rating, descriptors from app.dramas where id = $1", [id]);
  return [row?.rating, row?.descriptors];
}

test("VD-110.06 staff set UA13, and the creator's U is refused by the API and by SQL", async () => {
  const drama = await db.drama();
  const done = await rate(drama.id, { rating: "UA13", descriptors: ["violence"] });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.deepEqual(await ratingOf(drama.id), ["UA13", ["violence"]]);
  const token = "f".repeat(43);
  await db.admin(
    `insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
     values ($1, 1, sha256($2::bytea), sha256($2::bytea), now() + interval '1 hour')`,
    [drama.owner, token],
  );
  const [row] = await db.admin("select revision from app.dramas where id = $1", [drama.id]);
  const lower = await fetch(`${api.url}/api/v1/dramas/${drama.id}`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "if-match": `"${String(row?.revision)}"`,
    },
    body: JSON.stringify({ rating: "U", descriptors: [] }),
  });
  /** @type {{ code: string, issues: object[] }} */
  const refused = JSON.parse(await lower.text());
  assert.deepEqual([lower.status, refused.code], [403, "DECLARATION_FINAL"]);
  assert.deepEqual(refused.issues, [{ path: "rating", code: "final" }]);
  const sql = "update app.dramas set rating = 'U', descriptors = '{}' where id = $1";
  await assert.rejects(db.as(drama.owner, sql, [drama.id]), { code: "TR006" });
  assert.deepEqual(await ratingOf(drama.id), ["UA13", ["violence"]]);
});

test("VD-110.02 staff rate with each of the seven reasons, with no eighth, and never above U without one", async () => {
  assert.equal(DESCRIPTORS.length, 7);
  const drama = await db.drama();
  for (const reason of DESCRIPTORS) {
    const done = await rate(drama.id, { rating: "UA16", descriptors: [reason] });
    assert.equal(done.status, 200, `${reason} ${JSON.stringify(done.body)}`);
    assert.deepEqual(await ratingOf(drama.id), ["UA16", [reason]]);
  }
  for (const descriptors of [["fear"], []]) {
    const refused = await rate(drama.id, { rating: "UA16", descriptors });
    assert.deepEqual([refused.status, refused.body.code], [400, "VALIDATION_FAILED"]);
  }
  assert.deepEqual(await ratingOf(drama.id), ["UA16", [DESCRIPTORS.at(-1)]]);
});
