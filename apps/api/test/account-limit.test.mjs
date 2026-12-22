import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import { loadConfig } from "@tribe/policy";
import { rateLimit } from "../dist/src/http.js";

test("P002-A.N only a validated session receives an account budget", async (t) => {
  const app = express();
  const cfg = loadConfig("api", {
    DATABASE_URL: "postgresql://app_user:x@127.0.0.1:1/none",
    RATE_LIMIT_PER_MIN: "1",
    RATE_LIMIT_IP_PER_MIN: "8",
  });
  app.use((req, res, next) => {
    if (req.path === "/member") res.locals.session = { accountId: "local-member" };
    next();
  });
  app.use(rateLimit(cfg), (_req, res) => {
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
