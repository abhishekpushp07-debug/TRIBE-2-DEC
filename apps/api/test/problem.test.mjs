import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { HttpException, Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ProblemFilter } from "../dist/src/filter.js";
import { correlation } from "../dist/src/http.js";
import logger from "../dist/src/log.js";

const marker = "private submitted value";
/** @type {[string, Error][]} */
const scenarios = [
  ["/invalid", new HttpException({ message: marker, status: 200, code: "wrong" }, 400)],
  ["/sign-in", new HttpException(marker, 401)],
  ["/restricted", new HttpException(marker, 403)],
  ["/internal", Object.assign(new Error(marker), { status: 404 })],
  ["/other", new HttpException(marker, 502)],
];
const routes = new Map(scenarios);

/**
 * @param {import("express").Request} req
 * @param {import("express").Response} _res
 * @param {import("express").NextFunction} next
 */
const raise = (req, _res, next) => {
  next(routes.get(req.originalUrl));
};

class ErrorModule {
  /** @param {import("@nestjs/common").MiddlewareConsumer} consumer */
  configure(consumer) {
    consumer.apply(raise).forRoutes("{*path}");
  }
}

Logger.overrideLogger(false);
const app = await NestFactory.create({ module: ErrorModule });
app.use(correlation());
app.useGlobalFilters(new ProblemFilter());
before(async () => {
  await app.listen(0, "127.0.0.1");
});
after(async () => {
  await app.close();
});

/** @param {string} path @param {number} status @param {{code:string, title:string}} expected */
async function problem(path, status, expected) {
  const response = await fetch((await app.getUrl()) + path);
  assert.equal(response.status, status);
  assert.equal(response.headers.get("content-type"), "application/problem+json; charset=utf-8");
  const correlationId = response.headers.get("x-correlation-id");
  assert.ok(correlationId !== null && correlationId.length > 0);
  const type = "https://tribe.invalid/problems/" + expected.code.toLowerCase().replaceAll("_", "-");
  assert.deepEqual(await response.json(), { ...expected, type, status, correlationId });
  return correlationId;
}

function capture() {
  // The mock records fields before the production redactor runs.
}

for (const { path, status, code, title } of [
  { path: "/missing", status: 404, code: "NOT_FOUND", title: "Not found" },
  { path: "/invalid", status: 400, code: "VALIDATION_FAILED", title: "The request is not valid" },
  { path: "/sign-in", status: 401, code: "NOT_AUTHENTICATED", title: "Sign in again" },
  {
    path: "/restricted",
    status: 403,
    code: "FORBIDDEN",
    title: "This is not allowed for this account",
  },
]) {
  test("P002-A.G public catalogue response for " + code, async (t) => {
    const logged = t.mock.method(logger, "log", capture);
    await problem(path, status, { code, title });
    assert.equal(
      logged.mock.calls.some((call) => call.arguments[0] === "error"),
      false,
    );
  });
}

for (const path of ["/internal", "/other"]) {
  test("P002-A.G hides exception content from the response and logs for " + path, async (t) => {
    const logged = t.mock.method(logger, "log", capture);
    const correlationId = await problem(path, 500, {
      code: "INTERNAL",
      title: "Something went wrong",
    });
    const events = logged.mock.calls.map((call) => call.arguments);
    assert.ok(
      !JSON.stringify(events).includes(marker),
      "Private exception text reached a log field",
    );
    assert.deepEqual(
      events.filter(([kind]) => kind === "error"),
      [["error", { correlationId, error: "INTERNAL" }]],
    );
  });
}
