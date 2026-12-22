import assert from "node:assert/strict";
import { once } from "node:events";
import { after, test } from "node:test";
import express from "express";
import { body } from "../dist/src/http.js";

const app = express();
app.post("/", body, (req, res) => {
  /** @type {unknown} */
  const parsed = req.body;
  const raw = "rawBody" in req ? req.rawBody : null;
  res.json({ parsed, original: Buffer.isBuffer(raw) ? raw.toString("utf8") : null });
});
const server = app.listen(0, "127.0.0.1");
after(async () => {
  await server[Symbol.asyncDispose]();
});
await once(server, "listening");
const address = server.address();
assert.ok(address !== null && typeof address === "object");
const url = "http://127.0.0.1:" + String(address.port) + "/";
const media = ["application/json", "application/vnd.tribe+json; charset=utf-8"];

/** @param {string} type @param {string} data */
async function send(type, data) {
  return fetch(url, { method: "POST", headers: { "content-type": type }, body: data });
}

/** @param {Response} response @param {number} status @param {string} code */
async function checkProblem(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get("content-type"), "application/problem+json; charset=utf-8");
  const problem = await response.json();
  assert.ok(typeof problem === "object" && problem !== null && "code" in problem);
  assert.equal(problem.code, code);
  return problem;
}

test("P002-A.O both JSON forms keep the UTF-8 bytes at the exact limit", async () => {
  const sample = '{ "title": "बारिश", "note": "" }';
  const note = "a".repeat(65536 - Buffer.byteLength(sample));
  const value = sample.replace('""', '"' + note + '"');
  assert.equal(Buffer.byteLength(value), 65536);
  for (const type of media) {
    const response = await send(type, value);
    assert.equal(response.status, 200);
    const reply = await response.json();
    assert.ok(typeof reply === "object" && reply !== null && "parsed" in reply, type);
    assert.deepEqual(reply, { parsed: { title: "बारिश", note }, original: value });
  }
});

test("P002-A.O both JSON forms report the same limit above 65536 bytes", async () => {
  const value = JSON.stringify({ n: "a".repeat(65529) });
  assert.equal(Buffer.byteLength(value), 65537);
  for (const type of media) {
    const problem = await checkProblem(await send(type, value), 413, "BODY_TOO_LARGE");
    assert.ok("limit_bytes" in problem);
    assert.equal(problem.limit_bytes, 65536);
  }
});

test("P002-A.O invalid JSON stays distinct from a non-JSON media type", async () => {
  for (const type of media) await checkProblem(await send(type, "{"), 400, "BAD_JSON");
  await checkProblem(await send("text/plain", "note"), 415, "UNSUPPORTED_MEDIA_TYPE");
  const empty = await fetch(url, { method: "POST" });
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), { original: null });
});
