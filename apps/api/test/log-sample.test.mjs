// One line per request is about 2.5 TB a day at full load, so good fast requests are sampled.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { startApi } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("logs");
after(() => db.drop());

/** @param {import("node:test").TestContext} t */
async function sampled(t) {
  const api = await startApi({
    DATABASE_URL: db.urls.app_user,
    LOG_SAMPLE: "50",
    RATE_LIMIT_IP_PER_MIN: "5",
  });
  t.after(() => api.stop());
  const lines = async () => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return api.logs.filter((line) => line.includes('"msg":"request"'));
  };
  const post = async (/** @type {string} */ path) => {
    const headers = { "content-type": "application/json" };
    await (await fetch(api.url + path, { method: "POST", headers, body: "{}" })).body?.cancel();
  };
  return { api, lines, post };
}

test("a refresh without a bearer has no budget to run out of: one address gets sixty lines a minute, then one in LOG_SAMPLE", async (t) => {
  const { lines, post } = await sampled(t);
  for (let i = 0; i < 160; i++) await post("/api/v1/auth/refresh");
  const refused = await lines();
  assert.equal(refused.filter((line) => line.includes('"status":401')).length, 62);
});

test("one fast good answer in LOG_SAMPLE is logged, and every error and slow request", async (t) => {
  const { api, lines, post } = await sampled(t);
  for (let i = 0; i < 200; i++) await (await fetch(api.url + "/api/health")).body?.cancel();
  assert.equal((await lines()).length, 4);

  // A flood at a sign-in door is refused 100 times and fills no log; the five answers before it are errors, each worth a line.
  for (let i = 0; i < 105; i++) await post("/api/v1/auth/start");
  const refused = await lines();
  assert.equal(refused.filter((line) => line.includes('"status":400')).length, 5);
  assert.equal(refused.filter((line) => line.includes('"status":429')).length, 2);

  await fetch(api.url + "/api/_probe/slow?ms=1100");
  assert.equal((await lines()).filter((line) => line.includes("/slow")).length, 1);

  const made = await fetch(api.url + "/api/_probe/actors", { method: "POST" });
  /** @type {unknown} */
  const actor = await made.json();
  assert.ok(typeof actor === "object" && actor !== null);
  const failed = await fetch(api.url + "/api/_probe/commands/notes", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-probe-actor": String(Reflect.get(actor, "actorId")),
      "x-probe-fail-after-effect": "1",
      "idempotency-key": randomUUID(),
    },
    body: JSON.stringify({ body: "x" }),
  });
  assert.equal(failed.status, 500);
  assert.equal((await lines()).filter((line) => line.includes('"status":500')).length, 1);
});
