// P002-A.E: exercise the built Nest route and its background check. Only the PostgreSQL reply is controlled.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import pg from "pg";
import { watchPool } from "../../apps/api/dist/src/db.js";
import { HealthController, watchDatabase } from "../../apps/api/dist/src/health.controller.js";

/**
 * @param {import("express").Request} _req
 * @param {import("express").Response} res
 * @param {import("express").NextFunction} next
 */
const correlate = (_req, res, next) => {
  res.locals.correlationId = "readiness-test";
  next();
};

class TestModule {
  /** @param {import("@nestjs/common").MiddlewareConsumer} consumer */
  configure(consumer) {
    consumer.apply(correlate).forRoutes(HealthController);
  }
}

Logger.overrideLogger(false);
const app = await NestFactory.create({ module: TestModule, controllers: [HealthController] });
before(() => app.listen(0, "127.0.0.1"));
after(() => app.close());
const own = watchPool("postgresql://app_user:x@127.0.0.1:1/none", "");
after(() => own.end());

async function probe() {
  return fetch(`${await app.getUrl()}/api/health`);
}

async function unavailable() {
  const response = await probe();
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "5");
  assert.match(response.headers.get("content-type") ?? "", /^application\/problem\+json\b/);
  assert.deepEqual(await response.json(), {
    type: "https://tribe.invalid/problems/db-unavailable",
    title: "The database is unavailable",
    status: 503,
    code: "DB_UNAVAILABLE",
    correlationId: "readiness-test",
  });
}

async function ready() {
  const response = await probe();
  assert.equal(response.status, 200);
  assert.equal(response.headers.has("retry-after"), false);
  assert.deepEqual(await response.json(), { ok: true, db: true });
}

/** What the host sees of this machine. */
async function machine() {
  return (await fetch(`${await app.getUrl()}/api/health/machine`)).status;
}

/** Let the check that the timer started finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("readiness checks every three seconds and says down after three failures in a row", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let up = false;
  const query = t.mock.method(pg.Pool.prototype, "query", () =>
    up ? Promise.resolve({ rows: [{ one: 1 }] }) : Promise.reject(new Error("driver detail")),
  );
  const next = async (/** @type {boolean} */ state) => {
    up = state;
    t.mock.timers.tick(3000);
    await settle();
  };
  const stop = await watchDatabase(own);
  await unavailable();
  assert.equal(await machine(), 503, "a machine that never saw the database does not serve");
  await next(true);
  await ready();
  await next(false);
  await next(false);
  await ready();
  await next(true);
  await next(false);
  await next(false);
  await ready();
  await next(false);
  await unavailable();
  for (let i = 0; i < 200; i++) await next(false);
  assert.equal(await machine(), 200, "ten minutes without a database take no machine out");
  await next(true);
  await ready();
  const checks = query.mock.callCount();
  for (let i = 0; i < 50; i++) await ready();
  assert.equal(query.mock.callCount(), checks, "an answer never asks the database");
  assert.deepEqual(
    new Set(query.mock.calls.map((call) => String(call.arguments[0]))),
    new Set(["select 1 as one"]),
  );
  stop();
  await next(true);
  assert.equal(query.mock.callCount(), checks, "a stopped check stays stopped");
});

for (const [reason, rows] of Object.entries({
  "an empty result": [],
  "a wrong value": [{ one: 0 }],
  "a string value": [{ one: "1" }],
  "extra rows": [{ one: 1 }, { one: 1 }],
})) {
  test(`readiness refuses ${reason}`, async (t) => {
    t.mock.method(pg.Pool.prototype, "query", () => Promise.resolve({ rows }));
    const stop = await watchDatabase(own);
    await unavailable();
    stop();
  });
}
