import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { test } from "node:test";
import express from "express";
import { correlation, drain, state } from "../dist/src/http.js";
import logger from "../dist/src/log.js";

/** @param {import("node:test").TestContext} t */
function setup(t) {
  t.mock.method(logger, "log", () => {
    // Keep random request identifiers out of the recorded test output.
  });
  t.after(() => {
    state.draining = false;
    state.inflight = 0;
  });
}

/** @param {import("node:test").TestContext} t */
function request(t) {
  const app = express();
  let admitted = false;
  app.use(correlation(), drain, () => {
    admitted = true;
  });
  const req = new IncomingMessage(new Socket());
  t.after(() => {
    req.destroy();
  });
  req.method = "GET";
  req.url = "/api/health";
  const id = randomUUID();
  req.headers["x-correlation-id"] = id;
  const res = new ServerResponse(req);
  const end = t.mock.method(res, "end");
  app(req, res);
  return { res, id, admitted, body: String(end.mock.calls[0]?.arguments[0]) };
}

test("P002-A.M late arrivals cannot prolong the wait for admitted work", (t) => {
  setup(t);
  const first = request(t);
  assert.ok(first.admitted);
  assert.equal(state.inflight, 1);
  state.draining = true;
  const late = request(t);
  assert.equal(late.admitted, false);
  assert.equal(state.inflight, 1);
  first.res.emit("close");
  assert.equal(state.inflight, 0);
  late.res.emit("close");
  assert.equal(state.inflight, 0);
});

test("P002-A.M the shutdown problem retains privacy, correlation and retry headers", (t) => {
  setup(t);
  state.draining = true;
  const { res, id, body } = request(t);
  assert.equal(res.statusCode, 503);
  assert.equal(res.getHeader("x-correlation-id"), id);
  assert.equal(res.getHeader("content-type"), "application/problem+json; charset=utf-8");
  assert.equal(res.getHeader("retry-after"), "5");
  assert.equal(res.getHeader("connection"), "close");
  assert.deepEqual(JSON.parse(body), {
    type: "https://tribe.invalid/problems/shutting-down",
    title: "The server is restarting",
    status: 503,
    code: "SHUTTING_DOWN",
    correlationId: id,
  });
  assert.equal(res.getHeader("cache-control"), "no-store");
  assert.equal(res.getHeader("x-content-type-options"), "nosniff");
  assert.equal(res.getHeader("referrer-policy"), "no-referrer");
  res.emit("close");
});
