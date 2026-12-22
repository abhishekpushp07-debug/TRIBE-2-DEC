// VD-122.04: a new PIN closes the door for everybody who only knows the old one, also for a sign-in that is on its way.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { PEPPER, stage, startApi } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("oldpin");
const { phone, owner, close, urls } = await stage(db, 1);
after(close);
const [url = ""] = urls;
const [PIN, NEXT] = ["480913", "730264"];
const WAITS = [0, 10, 40, 80];
const pause = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
const minute = () =>
  owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");
/** An owner and somebody who knows the PIN, on a phone of the same account. */
async function two() {
  const made = phone();
  const mine = { ...made, ...(await made.join(PIN)).body };
  await minute();
  const other = phone(mine.phone);
  const { body } = await other.enterCode((await other.prove()).challengeId, PIN);
  assert.equal(body.accountId, mine.accountId);
  return { mine, thief: { ...other, ...body } };
}
const change = { currentPin: PIN, newPin: NEXT };

test("a sign-in with the old PIN beside a reset or a change leaves nobody signed in", async () => {
  for (const wait of WAITS) {
    for (const how of ["reset", "change"]) {
      const { mine, thief } = await two();
      await minute();
      const proof = how === "reset" ? (await mine.prove("pin_reset")).challengeId : "";
      const done =
        how === "reset"
          ? mine.resetPin(proof, NEXT)
          : mine.post("/api/v1/me/pin", change, mine.sessionToken);
      await pause(wait);
      const entered = await thief.enter(PIN);
      assert.ok([200, 204].includes((await done).status));
      const { status, body } = entered.body.sessionToken
        ? await thief.post("/api/v1/auth/refresh", {}, entered.body.sessionToken)
        : entered;
      const told = body.code === "PIN_WRONG" ? undefined : "pin_changed";
      assert.deepEqual([status, body.reason], [401, told], `${how}, ${String(wait)} ms`);
    }
  }
});

test("while the secret is being replaced, an old PIN on its way never comes back over the new one", async (t) => {
  const setting = "2:another-synthetic-pepper-for-tests-0001,1:" + PEPPER;
  const both = await startApi({ DATABASE_URL: db.urls.app_user, AUTH_PEPPER: setting });
  t.after(() => both.stop());
  for (const wait of WAITS) {
    const { mine, thief } = await two();
    const done = mine.post("/api/v1/me/pin", change, mine.sessionToken, both.url);
    await pause(wait);
    await thief.enter(PIN, both.url);
    const { status, body } = await done;
    if (status !== 200) assert.equal(body.code, "PIN_WRONG", "hashed again in between: ask again");
    const wanted = status === 200 ? NEXT : PIN;
    assert.equal((await mine.enter(wanted, both.url)).status, 200, `${String(wait)} ms`);
  }
  assert.ok(url.startsWith("http"));
});
