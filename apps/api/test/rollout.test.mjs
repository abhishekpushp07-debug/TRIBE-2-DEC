// VD-121.13, VD-122: a key or a secret is replaced machine by machine. Two processes that hold neighbouring steps of the three
// rollouts serve the same people: nobody is signed out, refused or given a second account.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { PEPPER, readAnswer, stage, startApi } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("rollout");
const [oldKey, newKey] = ["o".repeat(40), "n".repeat(40)];
const fresh = "2:another-synthetic-pepper-for-tests-0001";
/** What the machines hold before, during and after. */
const STEPS = [
  { ACCESS_TOKEN_KEYS: oldKey, AUTH_PEPPER: PEPPER },
  { ACCESS_TOKEN_KEYS: `${oldKey},${newKey}`, AUTH_PEPPER: `1:${PEPPER},${fresh}` },
  { ACCESS_TOKEN_KEYS: `${newKey},${oldKey}`, AUTH_PEPPER: `${fresh},1:${PEPPER}` },
  { ACCESS_TOKEN_KEYS: newKey, AUTH_PEPPER: fresh },
];
const { phone, owner, close } = await stage(db, 1, STEPS[0]);
after(close);
const PIN = "480913";
const minute = () =>
  owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");
const read = async (/** @type {string} */ url, /** @type {string} */ token) =>
  (
    await readAnswer(
      await fetch(url + "/api/v1/me", { headers: { authorization: "Bearer " + token } }),
    )
  ).status;

for (const [step, before] of STEPS.slice(0, -1).entries()) {
  test(`rollout ${String(step + 1)} of 3: the machines before and after it answer alike`, async (t) => {
    const env = { DATABASE_URL: db.urls.app_user };
    const pair = await Promise.all(
      [before, STEPS[step + 1]].map((held) => startApi({ ...env, ...held })),
    );
    t.after(() => Promise.all(pair.map((one) => one.stop())));
    const mine = phone();
    const start = { phone: mine.phone, device: mine.device, purpose: "sign_in" };
    const ids = new Set();
    for (const [x, y] of [pair, pair.toReversed()]) {
      assert.ok(x && y);
      await minute();
      const asked = await mine.post("/api/v1/auth/start", start, undefined, x.url);
      const { challengeId } = asked.body;
      const code = await mine.codeOf(challengeId, STEPS[1]?.AUTH_PEPPER);
      const entry = { challengeId, code, device: mine.device };
      const entered = await mine.post("/api/v1/auth/verify", entry, undefined, y.url);
      assert.equal(entered.status, 200, "a code asked at one machine and entered at the other");
      const person = { challengeId, device: mine.device, pin: PIN, shared: false };
      const joining = { ...person, birthDate: "1990-05-14", termsVersion: "2026-12" };
      if (entered.body.kind === "new") {
        ids.add(
          (await mine.post("/api/v1/auth/sign-up", joining, undefined, x.url)).body.accountId,
        );
      }
      const { body } = await mine.enter(PIN, y.url);
      ids.add(body.accountId);
      ids.add((await mine.enter(PIN, x.url)).body.accountId);
      const held = (await mine.enter(PIN, y.url)).body;
      const renewed = await mine.post("/api/v1/auth/refresh", {}, held.sessionToken, x.url);
      const seen = [
        await read(x.url, held.accessToken),
        await read(y.url, renewed.body.accessToken),
      ];
      assert.deepEqual(seen, [200, 200], "a token of one machine opens the other");
    }
    assert.equal(ids.size, 1, "one number, one account");
  });
}
