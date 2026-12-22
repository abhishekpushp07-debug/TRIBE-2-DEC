import assert from "node:assert/strict";
import { once } from "node:events";
import { after, test } from "node:test";
import express from "express";
import { loadConfig } from "@tribe/policy";
import { headers } from "../dist/src/http.js";

const allowed = ["https://learn.example.test", "http://127.0.0.1:5173"];
const invalid = [
  "*",
  "null",
  "https://*.example.test",
  "file://",
  "ftp://files.example.test",
  "https://learn.example.test/path",
];
const cfg = loadConfig("api", {
  DATABASE_URL: "fixture",
  CORS_ALLOWLIST: ["", ...allowed, ...invalid].join(", "),
});
const app = express();
app.use((_req, res, next) => {
  res.vary("Accept");
  next();
});
app.use(headers(cfg), (_req, res) => res.sendStatus(200));
const server = app.listen(0, "127.0.0.1");
after(() => server[Symbol.asyncDispose]());
await once(server, "listening");
const socket = server.address();
assert.ok(typeof socket === "object" && socket !== null);
const url = new URL("http://127.0.0.1/");
url.port = String(socket.port);

/** @param {string} origin */
async function preflight(origin) {
  return fetch(url, {
    method: "OPTIONS",
    headers: { origin, "access-control-request-method": "POST" },
  });
}

test("P002-A.O only exact configured web origins receive credentialed grants", async () => {
  for (const origin of allowed) {
    for (const response of [await fetch(url, { headers: { origin } }), await preflight(origin)]) {
      assert.equal(response.headers.get("access-control-allow-origin"), origin);
      assert.equal(response.headers.get("access-control-allow-credentials"), "true");
      assert.equal(response.headers.get("cache-control"), "no-store");
      await response.body?.cancel();
    }
  }
  for (const origin of [...invalid, "http://127.0.0.1:5174", "https://else.example.test"]) {
    const response = await fetch(url, { headers: { origin } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
    assert.equal(response.headers.get("access-control-allow-credentials"), null);
    await response.body?.cancel();
  }
});

test("P002-A.O invalid origin settings never authorize a preflight", async () => {
  for (const origin of invalid) {
    const response = await preflight(origin);
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
    assert.equal(response.headers.get("access-control-allow-credentials"), null);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.partialDeepStrictEqual(await response.json(), { code: "CORS_REFUSED" });
  }
  const response = await preflight("https://learn.example.test");
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-max-age"), "600");
  assert.equal(
    response.headers.get("access-control-allow-methods")?.split(",").includes("POST"),
    true,
  );
  // The web app names its version for the list of phones.
  assert.equal(
    response.headers.get("access-control-allow-headers")?.split(",").includes("x-app-version"),
    true,
  );
});

test("P002-A.O a variable response keeps prior Vary values even without a grant", async () => {
  for (const response of [
    await fetch(url),
    await fetch(url, { headers: { origin: "https://else.example.test" } }),
    await preflight("https://else.example.test"),
    await preflight("https://learn.example.test"),
  ]) {
    assert.equal(response.headers.get("vary"), "Accept, Origin");
    assert.equal(response.headers.get("cache-control"), "no-store");
    await response.body?.cancel();
  }
});

test("a page may send every header the app's own calls carry", async () => {
  const response = await preflight(String(allowed[0]));
  const names = String(response.headers.get("access-control-allow-headers")).split(",").sort();
  assert.deepEqual(names, [
    "authorization",
    "content-type",
    "idempotency-key",
    "if-match",
    "x-app-version",
    "x-correlation-id",
    "x-viewer-ticket",
  ]);
});
