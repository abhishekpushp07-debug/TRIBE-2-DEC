// Readiness has its own connection: a busy pool is not a dead database, and a wait that ends is a 503 worth retrying.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { startApi } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("ready");
after(() => db.drop());

/** @param {string} url */
async function newActor(url) {
  /** @type {unknown} */
  const body = await (await fetch(url + "/api/_probe/actors", { method: "POST" })).json();
  assert.ok(typeof body === "object" && body !== null);
  return String(Reflect.get(body, "actorId"));
}

/** @param {string} url @param {string} actor @param {number} hold */
function command(url, actor, hold) {
  return fetch(url + "/api/_probe/commands/notes", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-probe-actor": actor,
      "x-probe-hold-ms": String(hold),
      "idempotency-key": randomUUID(),
    },
    body: JSON.stringify({ body: "busy" }),
  });
}

test("with every connection busy, health stays 200 and a waiting request gets a jittered 503", async (t) => {
  const api = await startApi({ DATABASE_URL: db.urls.app_user, DB_POOL_MAX: "3" });
  t.after(() => api.stop());
  const actor = await newActor(api.url);
  const busy = Array.from({ length: 3 }, () => command(api.url, actor, 2500));
  await new Promise((resolve) => setTimeout(resolve, 400));
  const started = performance.now();
  const health = await fetch(api.url + "/api/health");
  const took = performance.now() - started;
  assert.equal(health.status, 200);
  assert.ok(took < 300, `health took ${String(Math.round(took))} ms`);

  const waiting = await Promise.all(Array.from({ length: 12 }, () => command(api.url, actor, 0)));
  assert.deepEqual(new Set(waiting.map((r) => r.status)), new Set([503]));
  assert.partialDeepStrictEqual(await waiting[0]?.json(), { code: "DB_UNAVAILABLE" });
  const waits = waiting.map((r) => Number(r.headers.get("retry-after")));
  assert.ok(
    waits.every((n) => Number.isInteger(n) && n >= 1 && n <= 5),
    waits.join(),
  );
  assert.ok(new Set(waits).size > 1, "phones do not come back together");
  const held = await Promise.all(busy);
  assert.deepEqual(new Set(held.map((r) => r.status)), new Set([201]));
});

test("health says down without a database while public answers still go out", async (t) => {
  const api = await startApi({ DATABASE_URL: "postgresql://app_user:x@127.0.0.1:1/none" });
  t.after(() => api.stop());
  assert.equal((await fetch(api.url + "/api/health")).status, 503);
  assert.equal((await fetch(api.url + "/api/v1/public/none")).status, 404);
});
