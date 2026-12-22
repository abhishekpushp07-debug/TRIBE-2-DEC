import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import { loadConfig, TestClock } from "@tribe/policy";
import { accountLimit, addressLimit, network, requestLimits } from "../dist/src/http.js";

/** @param {Record<string, string>} [env] */
const config = (env) => loadConfig("api", { DATABASE_URL: "synthetic", ...env });

test("P002-A.N only a validated session receives an account budget", async (t) => {
  const app = express();
  app.use((req, res, next) => {
    if (req.path === "/member") res.locals.session = { accountId: "local-member" };
    next();
  });
  const limits = requestLimits(config({ RATE_LIMIT_PER_MIN: "1", RATE_LIMIT_IP_PER_MIN: "1" }));
  app.use(addressLimit(limits.address), accountLimit(limits.account), (_req, res) => {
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

test("P002-A.N each listener has its own minute budgets, from the configuration", () => {
  const clock = new TestClock("2026-12-01T00:00:00Z");
  const { account, address } = requestLimits(config(), clock);
  for (let i = 0; i < 300; i++) assert.equal(account.hit("member"), 0);
  for (let i = 0; i < 1200; i++) assert.equal(address.hit("address"), 0);
  assert.equal(account.hit("member"), 60);
  assert.equal(address.hit("address"), 60);
  const second = requestLimits(config(), clock);
  assert.equal(second.account.size + second.address.size, 0);
  clock.advance(59_999);
  assert.equal(account.hit("member"), 1);
  clock.advance(1);
  assert.equal(account.hit("member"), 0);
  for (let i = 0; i <= 10_000; i++) address.hit(String(i));
  assert.equal(address.size, 10_000);
});

test("one home's IPv6 addresses are one address", () => {
  assert.equal(network("2001:db8:0:7::1"), network("2001:0db8::7:a:b:c:d"));
  assert.notEqual(network("2001:db8:0:7::1"), network("2001:db8:0:8::1"));
  assert.equal(network("::ffff:192.0.2.7"), "192.0.2.7");
  assert.equal(network("192.0.2.7"), "192.0.2.7");
  assert.equal(network("::1"), "0:0:0:0");
});
