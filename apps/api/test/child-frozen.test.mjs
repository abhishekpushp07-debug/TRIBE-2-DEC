// VD-715.05: a confirmed case about a child freezes the whole account. Nothing that is proof leaves, and all is back if it is cleared.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { cleared, confirmed, shift, TEST_KEY } from "../../../db/test/child-kit.ts";
import { caller, lab, owned } from "../../../db/test/safety-kit.ts";
import { stage } from "../dist/test/harness.js";

await ensureTemplate();
const clone = await cloneDb("childfrozen");
const db = await lab("childfrozen", clone);
const { phone, urls, close } = await stage(clone, 1, { SAFETY_KEY: TEST_KEY });
after(async () => {
  await db.close();
  await close();
});
const call = caller(String(urls[0]));
const PIN = "480913";
/** Somebody who signed up with a number, with two dramas in public. */
async function creator() {
  const mine = phone();
  const { accountId: id, sessionToken: token } = (await mine.join(PIN)).body;
  const { d } = await owned(db, 6, { id, token });
  await db.admin("insert into app.handles (handle, channel_id) values ($1, $2)", [
    `h${randomUUID().slice(0, 8)}`,
    d.channel,
  ]);
  const other = await db.admin(
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
     values ($1, $2, 'Second', 'hi', '{family}', 'U', false, 'published', now()) returning id`,
    [d.channel, id],
  );
  return { mine, id, token, d, other: String(other[0]?.id) };
}
/** @typedef {Awaited<ReturnType<typeof creator>>} Creator */
/** The answer of every act that could add to the harm or take proof away. @param {Creator} who @param {string} episode */
async function acts({ mine, id, token, d }, episode) {
  // A number gets one code a minute.
  await db.admin("update app.otp_challenges set created_at = created_at - interval '61 seconds'");
  const file = `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key)
    values ($1, $2, 'cover', 1, '{x}', $3)`;
  const upload = await db.as(id, file, [id, d.id, `m/${randomUUID()}`]).then(
    () => "taken",
    (/** @type {unknown} */ e) => (String(e).includes("paused") ? "paused" : String(e)),
  );
  const comment = { id: randomUUID(), text: "a comment" };
  const { revision } = (await call("GET /me/channel", null, { token })).body;
  const rename = await fetch(`${String(urls[0])}/api/v1/me/channel`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "if-match": `"${String(revision)}"`,
    },
    body: JSON.stringify({ name: "Another name", handle: `h${randomUUID().slice(0, 8)}` }),
  });
  const next = phone();
  const { challengeId } = await mine.prove("new_number", next.phone);
  const change = await mine.post("/api/v1/me/number", { currentPin: PIN, challengeId }, token);
  const twin = await phone(mine.phone).join(PIN);
  return {
    upload,
    comment: (await call(`POST /episodes/${episode}/comments`, comment, { token })).status,
    rename: rename.status,
    number: change.status,
    "sign-up with the number": [twin.status, twin.body.code],
  };
}
const seen = async (/** @type {string[]} */ ids) =>
  (await db.as(null, "select id from app.dramas where id = any($1)", [ids])).length;

test("the five acts are refused, the other uploads wait for a person, and all of it is back when a second person clears him", async () => {
  const [who, watched] = [await creator(), await db.drama()];
  const episode = String(watched.episodes[0]);
  assert.equal(await seen([who.d.id, who.other]), 2);
  await confirmed(db, who.d);
  const twin = [409, "ACCOUNT_EXISTS"];
  assert.deepEqual(await acts(who, episode), {
    upload: "paused",
    comment: 403,
    rename: 403,
    number: 409,
    "sign-up with the number": twin,
  });
  const leave = await call("POST /me/deletion", { confirm: true }, who);
  assert.deepEqual([leave.status, leave.body.code], [409, "MOVE_REFUSED"]);
  assert.equal(await seen([who.d.id, who.other]), 0, "his other drama is held too");

  await cleared(db, who.id);
  assert.equal(await seen([who.d.id, who.other]), 2);
  assert.deepEqual(await acts(who, episode), {
    upload: "taken",
    comment: 200,
    rename: 200,
    number: 204,
    "sign-up with the number": [201, undefined],
  });
  assert.equal((await call("POST /me/deletion", { confirm: true }, who)).status, 201);
});

test("a deletion he asked for before the decision waits as long as the case stands: no file, no word of it goes", async () => {
  const who = await creator();
  assert.equal((await call("POST /me/deletion", { confirm: true }, who)).status, 201);
  const { found } = await confirmed(db, who.d);
  const { round } = shift(db, 31);
  await round({ remove: () => Promise.reject(new Error("nothing may be removed")) });
  const left = async () => ({
    files: (await db.admin("select 1 from app.media_assets where owner_id = $1", [who.id])).length,
    asked: (await db.admin("select state from app.deletions where account_id = $1", [who.id]))[0],
    name: (await db.admin("select name from app.channels where owner_id = $1", [who.id]))[0],
    seen: (await db.admin("select seen from app.cases where id = $1", [found.id]))[0],
  });
  const kept = {
    files: 6,
    asked: { state: "waiting" },
    name: { name: "Test" },
    seen: { seen: "T\n" },
  };
  assert.deepEqual(await left(), kept);
  await db.admin("update app.session_epochs set epoch = 1 where actor_id = $1", [who.id]);
  await cleared(db, who.id);
  await round();
  assert.deepEqual((await left()).name, { name: "Deleted" }, "cleared, he leaves as he asked");
});

test("two confirmed cases: clearing one frees nothing; nobody outside the lane lifts any part of it", async () => {
  const who = await creator();
  await confirmed(db, who.d);
  await confirmed(db, { ...who.d, id: who.other });
  const frozen = async () =>
    (await db.worker("select app.proof_kept($1) as yes", [who.id]))[0]?.yes;
  await cleared(db, who.id);
  assert.equal(await frozen(), true);
  assert.equal(await seen([who.d.id, who.other]), 0, "the account is held by the other case");

  const stands = await db.admin(
    `select r.id, r.effect from app.restrictions r where r.owner_id = $1
       and not exists (select from app.restriction_lifts l where l.restriction_id = r.id) order by r.effect`,
    [who.id],
  );
  assert.deepEqual(
    stands.map((r) => r.effect),
    ["freeze", "hold", "removal"],
  );
  const lift = "select app.restriction_lift($1, 'TEST')";
  const [senior, keeper] = [await db.staff("senior"), await db.staff("senior", "child_safety")];
  for (const r of stands) await assert.rejects(db.as(senior.id, lift, [r.id]), { code: "TS001" });
  assert.equal(await frozen(), true);
  await db.as(keeper.id, lift, [stands[0]?.id]);
  assert.equal(await frozen(), false);
});

test("the sheet for the authorities names the number of the account, and only the lane reads it", async () => {
  const who = await creator();
  const { keeper, found } = await confirmed(db, who.d);
  const sheet = await call(`GET /staff/cases/${String(found.id)}/filing`, null, keeper);
  assert.equal(sheet.status, 200);
  assert.ok(JSON.stringify(sheet.body).includes(who.mine.phone));
  assert.doesNotMatch(
    JSON.stringify((await call("GET /staff/filings", null, keeper)).body),
    /\+91/,
  );
});
