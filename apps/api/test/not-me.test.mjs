// VD-123.05: a new phone is marked on the others, and "not me" ends only that one and sets a new PIN.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { readAnswer, stage } from "../dist/test/harness.js";

await ensureTemplate();
const { phone, owner, close, urls } = await stage(await cloneDb("notme"), 1);
after(close);
const [url = ""] = urls;
const [PIN, NEXT] = ["480913", "730264"];
/** The list of phones, newest first. @param {string} token */
async function list(token) {
  const headers = { authorization: "Bearer " + token };
  return (await readAnswer(await fetch(url + "/api/v1/me/sessions", { headers }))).body.items;
}
/** The phones this one should be told about. @param {string} token */
const newer = async (token) => (await list(token)).filter((one) => one.newer).map((one) => one.id);
/** Three phones of one account, in the order they signed in. */
async function three() {
  const first = phone();
  const phones = [{ ...first, ...(await first.join(PIN)).body }];
  for (let i = 0; i < 2; i++) {
    await owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");
    const next = phone(first.phone);
    const { body } = await next.enterCode((await next.prove()).challengeId, PIN);
    phones.push({ ...next, ...body });
  }
  return phones;
}

test("three sign-ins are three notices on two phones, and none on the new one", async () => {
  const phones = await three();
  const told = [];
  for (const { sessionToken } of phones) told.push((await newer(sessionToken)).length);
  assert.deepEqual(told, [2, 1, 0]);
});

test("not me: the new phone is out and needs a code, the PIN is new, the other phones stay", async () => {
  const [mine, other, thief] = await three();
  assert.ok(mine && other && thief);
  const [endOnly] = await newer(mine.sessionToken);
  assert.ok(endOnly !== undefined);
  const change = { currentPin: PIN, newPin: NEXT };
  const stranger = phone();
  const elsewhere = (await stranger.join(PIN)).body;
  const [theirs] = await owner("select id from app.sessions where account_id = $1", [
    elsewhere.accountId,
  ]);
  for (const id of [theirs?.id, randomUUID()]) {
    const refused = await mine.post("/api/v1/me/pin", { ...change, endOnly: id }, mine.accessToken);
    assert.equal(refused.body.code, "NOT_FOUND");
  }
  assert.equal((await mine.enter(NEXT)).body.code, "PIN_WRONG", "nothing changed yet");
  const { sessionToken, accessToken } = (await mine.enter(PIN)).body;
  const done = await mine.post("/api/v1/me/pin", { ...change, endOnly }, accessToken);
  assert.equal(done.status, 200);
  const refresh = (/** @type {string} */ token) => mine.post("/api/v1/auth/refresh", {}, token);
  assert.equal((await refresh(thief.sessionToken)).body.reason, "ended");
  assert.equal((await thief.enter(NEXT)).body.code, "CODE_NEEDED", "no longer a known phone");
  for (const token of [sessionToken, other.sessionToken, elsewhere.sessionToken]) {
    assert.equal((await refresh(token)).status, 200);
  }
  assert.equal((await list(other.accessToken)).length, 2, "its access token still reads");
  assert.deepEqual(await newer(other.sessionToken), [], "a known phone that signs in is no news");
  assert.equal((await other.enter(PIN)).body.code, "PIN_WRONG");
  assert.equal((await other.enter(NEXT)).status, 200);
});

test("not me and ending a phone reach it, also when it signed in again after the list was read", async () => {
  for (const how of ["not me", "end"]) {
    const [mine, , thief] = await three();
    assert.ok(mine && thief);
    const [listed] = await newer(mine.sessionToken);
    const again = (await thief.enter(PIN)).body.sessionToken;
    const headers = { authorization: "Bearer " + mine.sessionToken };
    const change = { currentPin: PIN, newPin: NEXT, endOnly: listed };
    const { status } =
      how === "end"
        ? await fetch(url + "/api/v1/me/sessions/" + String(listed), { method: "DELETE", headers })
        : await mine.post("/api/v1/me/pin", change, mine.sessionToken);
    assert.equal(status, how === "end" ? 204 : 200);
    const left = await mine.post("/api/v1/auth/refresh", {}, again);
    assert.partialDeepStrictEqual(left, { status: 401, body: { reason: "ended" } }, how);
  }
});

test("two phones that say not me about the same one both set their PIN", async () => {
  const [mine, other] = await three();
  assert.ok(mine && other);
  const [endOnly] = await newer(other.sessionToken);
  const say = (/** @type {string} */ currentPin, /** @type {string} */ newPin) => ({
    currentPin,
    newPin,
    endOnly,
  });
  const first = await mine.post("/api/v1/me/pin", say(PIN, NEXT), mine.sessionToken);
  const second = await other.post("/api/v1/me/pin", say(NEXT, "915372"), other.sessionToken);
  assert.deepEqual([first.status, second.status], [200, 200]);
  assert.equal((await mine.enter("915372")).status, 200);
});
