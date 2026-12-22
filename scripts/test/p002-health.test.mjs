// P002-A.E: exercise the built Nest route. Only the PostgreSQL reply is controlled.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { HealthController } from "../../apps/api/dist/src/health.controller.js";
import { closeDb, db } from "../../apps/api/dist/src/db.js";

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
before(async () => {
  db("postgresql://app_user:x@127.0.0.1:1/none");
  await app.listen(0, "127.0.0.1");
});
after(async () => {
  await app.close();
  await closeDb();
});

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

test("readiness checks PostgreSQL on every request and recovers after a query error", async (t) => {
  const query = t.mock.method(db(), "query", () => Promise.resolve({ rows: [{ one: 1 }] }));
  query.mock.mockImplementationOnce(() => Promise.reject(new Error("private driver detail")), 1);
  await ready();
  await unavailable();
  await ready();
  assert.deepEqual(
    query.mock.calls.map((call) => call.arguments),
    [["select 1 as one"], ["select 1 as one"], ["select 1 as one"]],
  );
});

for (const [reason, rows] of Object.entries({
  "an empty result": [],
  "a wrong value": [{ one: 0 }],
  "a string value": [{ one: "1" }],
  "extra rows": [{ one: 1 }, { one: 1 }],
})) {
  test(`readiness refuses ${reason}`, async (t) => {
    t.mock.method(db(), "query", () => Promise.resolve({ rows }));
    await unavailable();
  });
}
