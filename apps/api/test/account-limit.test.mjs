import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import { TestClock } from "@tribe/policy";
import { rateLimit, requestLimits } from "../dist/src/http.js";

test("P002-A.N only a validated session receives an account budget", async (t) => {
  const app = express();
  app.use((req, res, next) => {
    if (req.path === "/member") res.locals.session = { accountId: "local-member" };
    next();
  });
  app.use(rateLimit(requestLimits({ account: 1, address: 8 })), (_req, res) => {
    res.sendStatus(204);
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  const base = "http://127.0.0.1:" + String(address.port);
  const headers = { "x-probe-actor": "fixture" };
  assert.equal((await fetch(base + "/guest", { headers })).status, 204);
  assert.equal((await fetch(base + "/guest", { headers })).status, 204);
  assert.equal((await fetch(base + "/member", { headers })).status, 204);
  const limited = await fetch(base + "/member");
  assert.equal(limited.status, 429);
  assert.partialDeepStrictEqual(await limited.json(), { code: "RATE_LIMITED" });
  assert.equal((await fetch(base + "/guest")).status, 204);
});

test("P002-A.N each listener has independent fixed rolling minute budgets", () => {
  const clock = new TestClock("2026-12-01T00:00:00Z");
  const { actor, ip } = requestLimits({ clock });
  for (let i = 0; i < 300; i++) assert.equal(actor.hit("member"), 0);
  for (let i = 0; i < 1200; i++) assert.equal(ip.hit("address"), 0);
  assert.equal(actor.peek("member"), 60);
  assert.equal(ip.peek("address"), 60);
  const second = requestLimits({ clock });
  assert.equal(second.actor.size + second.ip.size, 0);
  clock.advance(59_999);
  assert.equal(actor.peek("member"), 1);
  assert.equal(ip.peek("address"), 1);
  clock.advance(1);
  assert.equal(actor.peek("member"), 0);
  assert.equal(ip.peek("address"), 0);
  for (const limiter of [actor, ip]) {
    for (let i = 0; i <= 10_000; i++) limiter.hit(String(i));
    assert.equal(limiter.size, 10_000);
  }
});
