// VD-703.01 at the public addresses of one episode: every reason holds by itself, and the last lift opens it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { named, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("holdspublic", { RATE_LIMIT_PER_MIN: "100000" });
after(close);

test("copyright and rating holds on one episode: lift one, still away; lift both, public again; the same row twice is 409 with one lift time", async () => {
  const [d, senior] = [await db.drama(), await db.staff("senior")];
  await named(db, d);
  const episode = String(d.episodes[2]);
  const [s] = await db.admin("select code from app.share_codes where episode_id = $1", [episode]);
  /** What a stranger gets now: the link, the comments and the list. */
  const seen = async () => {
    await new Promise((done) => setTimeout(done, 5_200)); // ruling 36: a process drops a held page within 5 s
    const link = await call(`GET /public/s/${String(s?.code)}`);
    const list = await call(`GET /public/dramas/${d.id}/episodes`);
    const comments = await call(`GET /public/episodes/${episode}/comments`);
    const numbers = rowsOf(list.body.episodes).map((e) => e.number);
    return [link.status, link.body.reason ?? null, comments.status, numbers.includes(3)];
  };
  const hold = async (/** @type {string} */ rule) => {
    const sql = "select app.restrict('episode', $1, 'hold', 'match', $2, null) as id";
    return String((await db.worker(sql, [episode, rule]))[0]?.id);
  };
  const lift = (/** @type {string} */ id) =>
    call(`POST /staff/restrictions/${id}/lift`, { why: "CLEARED_BY_SENIOR" }, senior);
  assert.deepEqual(await seen(), [200, null, 200, true]);
  const [copyright, rating] = [await hold("copyright"), await hold("age_rating")];
  assert.notEqual(copyright, rating, "a row for each reason");
  const away = [410, "unavailable", 404, false]; // ruling 43: what was out is "gone", with no word about why
  assert.deepEqual(await seen(), away);
  assert.equal((await lift(copyright)).status, 200);
  assert.deepEqual(await seen(), away, "the rating still holds it");
  const both = await Promise.all([lift(rating), lift(rating)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], "two seniors at once");
  const time = "select created_at from app.restriction_lifts where restriction_id = $1";
  const [first] = await db.admin(time, [rating]);
  assert.equal((await lift(rating)).status, 409);
  assert.deepEqual(await db.admin(time, [rating]), [first], "one lift time");
  assert.deepEqual(await seen(), [200, null, 200, true]);
});
