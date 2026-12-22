import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { generateHealth } from "../../../scripts/contracts/kotlin.ts";
import document from "../openapi.json" with { type: "json" };

const committed = await readFile(new URL("../src/kotlin/HealthClient.kt", import.meta.url), "utf8");
const secured = { security: [{ session: [] }] };
const empty = { security: [] };

/** @typedef {{root?: object, path?: object, get?: object}} Change */

/** @param {Change} change */
function contract({ root, path, get }) {
  const health = document.paths["/api/health"];
  const item = { ...health, ...path, get: { ...health.get, ...get } };
  return { ...document, ...root, paths: { ...document.paths, "/api/health": item } };
}

/** @param {Change} change */
function unchanged(change) {
  assert.doesNotThrow(() => {
    assert.equal(generateHealth(contract(change)), committed);
  });
}

/** @param {Change} change */
function refused(change) {
  assert.throws(() => generateHealth(contract(change)), {
    message: "Unsupported getHealth contract. Review the public GET and response schemas.",
  });
}

test("P002-A.I public GET checks inherited security and its empty override", () => {
  unchanged({});
  unchanged({ root: empty });
  unchanged({ root: secured, get: empty });
  refused({ root: secured });
  refused({ root: { security: null } });
  refused({ root: { security: null }, get: empty });
  refused({ path: secured });
});

test("P002-A.I public GET refuses ambiguous operation security", () => {
  unchanged({ get: empty });
  for (const security of [null, false, {}, [{}], secured.security]) {
    refused({ root: empty, get: { security } });
  }
});

test("P002-A.I public GET accepts only empty or omitted parameter arrays", () => {
  unchanged({ path: { parameters: [] }, get: { parameters: [] } });
  const parameter = { in: "query", name: "region", required: true, schema: { type: "string" } };
  for (const parameters of [
    null,
    {},
    false,
    [parameter],
    [{ $ref: "#/components/parameters/Id" }],
  ]) {
    refused({ path: { parameters }, get: { parameters: [] } });
    refused({ get: { parameters } });
  }
});

test("P002-A.I public GET rejects a request body on the path or operation", () => {
  for (const requestBody of [
    { required: true },
    null,
    { $ref: "#/components/requestBodies/Input" },
  ]) {
    refused({ get: { requestBody } });
    refused({ path: { requestBody } });
  }
});

test("P002-A.I public GET rejects unresolved inputs but preserves annotations", () => {
  unchanged({
    path: { summary: "Readiness", description: "Public probe" },
    get: { tags: ["status"], deprecated: false, description: "Check availability" },
  });
  for (const $ref of ["#/components/pathItems/Guarded", null]) {
    refused({ path: { $ref } });
    refused({ get: { $ref } });
  }
});
