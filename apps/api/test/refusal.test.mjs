// What a thrown error becomes on the wire.
import assert from "node:assert/strict";
import { once } from "node:events";
import { after, test } from "node:test";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host.js";
import express from "express";
import { ProblemFilter } from "../dist/src/filter.js";
import logger from "../dist/src/log.js";
import { Refused } from "../dist/src/problem.js";

const filter = new ProblemFilter();
/** @type {unknown} */
let thrown;
const server = express()
  .get("/", (req, res) => {
    filter.catch(thrown, new ExecutionContextHost([req, res]));
  })
  .listen(0, "127.0.0.1");
after(() => server[Symbol.asyncDispose]());
await once(server, "listening");
const address = server.address();
assert.ok(typeof address === "object" && address !== null);
const url = "http://127.0.0.1:" + String(address.port);

/** @param {unknown} error */
async function answer(error) {
  thrown = error;
  const response = await fetch(url);
  const text = await response.text();
  return { status: response.status, wait: response.headers.get("retry-after"), text };
}

test("a domain refusal answers with its own code and extra facts", async () => {
  const { status, text } = await answer(new Refused("HANDLE_TAKEN", { suggestion: "asha_2" }));
  assert.equal(status, 409);
  assert.partialDeepStrictEqual(JSON.parse(text), { code: "HANDLE_TAKEN", suggestion: "asha_2" });
});

test("a busy or starting database is a 503 with one to five seconds, never a 500", async () => {
  const busy = [
    new Error("timeout exceeded when trying to connect"),
    new Error("Query read timeout"),
    Object.assign(new Error("private detail"), { code: "57014" }),
    Object.assign(new Error("private detail"), { code: "40P01" }),
    Object.assign(new Error("private detail"), { code: "ECONNREFUSED" }),
  ];
  for (const error of busy) {
    const { status, wait, text } = await answer(error);
    assert.equal(status, 503);
    assert.match(String(wait), /^[1-5]$/u);
    assert.partialDeepStrictEqual(JSON.parse(text), { code: "DB_UNAVAILABLE" });
    assert.equal(text.includes("private"), false);
  }
});

test("any other error stays a 500 that says nothing", async (t) => {
  t.mock.method(logger, "log", () => {
    // The expected error line stays out of the test output.
  });
  const { status, wait, text } = await answer(
    Object.assign(new Error("private detail"), { code: "42501" }),
  );
  assert.equal(status, 500);
  assert.equal(wait, null);
  assert.equal(text.includes("private"), false);
});
