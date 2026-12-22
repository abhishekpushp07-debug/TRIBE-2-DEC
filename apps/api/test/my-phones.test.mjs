// VD-123.01 (books S25, G14): the list says what each signed-in phone is, which version it runs and roughly where it is.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { readAnswer, stage } from "../dist/test/harness.js";

await ensureTemplate();
const { phone, owner, secrets, close, urls } = await stage(await cloneDb("myphones"), 1, {
  PLACE_HEADER: "x-edge-region",
});
after(close);
const [url = ""] = urls;
const PIN = "480913";
/** @typedef {[device: string, version: string, place: string]} About */
/** Five devices of three kinds: phones, a browser and a television. @type {About[]} */
const FIVE = [
  ["Pixel 8", "2.4.1 (241)", "Maharashtra"],
  ["Redmi Note 13", "2.4.0 (240)", "Bihar"],
  ["Galaxy A15", "2.4.1 (241)", "Goa"],
  ["Chrome on Windows", "Studio 1.9", "Delhi"],
  ["Fire TV", "1.0.3", "Tamil Nadu"],
];
/** @param {ReturnType<typeof phone>} who @param {string} version @param {string} place */
function says(who, version, place) {
  Object.assign(who.headers, { "x-app-version": version, "x-edge-region": place });
}
/** One more device of this number, signed in with a code and the PIN. @param {string} number @param {About} about */
async function another(number, [deviceName, version, place]) {
  await owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");
  const who = phone(number);
  says(who, version, place);
  const { challengeId } = await who.prove();
  const form = { kind: "code", challengeId, device: who.device, pin: PIN, deviceName };
  const { status, body } = await who.post("/api/v1/auth/sign-in", form);
  assert.equal(status, 200);
  return body.sessionToken;
}
/** Five devices of one account, the first one's session and its list. */
async function household() {
  const mine = phone();
  const [[deviceName, version, place] = ["", "", ""], ...others] = FIVE;
  says(mine, version, place);
  const { body } = await mine.join(PIN, { deviceName });
  const tokens = [body.sessionToken, body.accessToken];
  for (const about of others) tokens.push(await another(mine.phone, about));
  const list = async () => {
    const headers = { authorization: `Bearer ${body.accessToken}` };
    const { text, body: answer } = await readAnswer(
      await fetch(url + "/api/v1/me/sessions", { headers }),
    );
    return { text, items: answer.items.toReversed() };
  };
  return { mine, account: body.accountId, token: body.sessionToken, tokens, list };
}
/** @param {{ device: string | null, appVersion: string | null, place: string | null }} one */
const about = ({ device, appVersion, place }) => [device, appVersion, place];

test("five devices of three kinds are the rows of the session table, this one marked, with no token, hash or address", async () => {
  const { account, token, tokens, list } = await household();
  const { text, items } = await list();
  assert.deepEqual(items.map(about), FIVE);
  const hashOf = (/** @type {string} */ value) => createHash("sha256").update(value).digest();
  const rows = await owner(
    `select id, device_label as device, app_version as "appVersion", place, shared, created_at as "createdAt",
        last_seen_on::text as "lastSeenOn", token_hash = $2 as current, token_hash <> $2 as newer
      from app.sessions where account_id = $1 order by created_at`,
    [account, hashOf(token)],
  );
  assert.deepEqual(items, JSON.parse(JSON.stringify(rows)));
  for (const secret of [...secrets, ...tokens])
    for (const told of [
      secret,
      ...["hex", "base64", "base64url"].map((form) => hashOf(secret).toString(form)),
    ])
      assert.equal(text.includes(told), false);
  assert.doesNotMatch(text, /\d+\.\d+\.\d+\.\d+/u);
});

test("a new version and another state show after the next refresh; what is no version and no place is left out", async () => {
  const { mine, token, list } = await household();
  const first = async () => (await list()).items.map(about)[0];
  says(mine, "2.5.0 (250)", "Kerala");
  assert.equal((await mine.post("/api/v1/auth/refresh", {}, token)).status, 200);
  assert.deepEqual(await first(), ["Pixel 8", "2.5.0 (250)", "Kerala"]);
  says(mine, "<b>9</b>", "203.0.113.7");
  assert.equal((await mine.post("/api/v1/auth/refresh", {}, token)).status, 200);
  assert.deepEqual(await first(), ["Pixel 8", "2.5.0 (250)", "Kerala"]);
});
