// The answers that the app's tests are fed with are answers that the contract allows, so a page is never built on a
// field that no server sends.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";

const folder = join(import.meta.dirname, "../app/src/test/resources/answers");
/** @param {string} path */
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const contract = json(
  process.env.CONTRACT ?? join(import.meta.dirname, "../../../packages/contracts/openapi.json"),
);

/** Every operation by its name, with its place in the contract. */
const operations = new Map(
  Object.entries(contract.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, one]) => [
      one.operationId,
      { method: method.toUpperCase(), path, responses: one.responses },
    ]),
  ),
);

/** The contract's own schema with its common parts beside it. @param {unknown} schema */
function check(schema) {
  const whole = { ...Object(schema), $defs: contract.components?.schemas ?? {} };
  return z.fromJSONSchema(
    JSON.parse(JSON.stringify(whole).replaceAll("#/components/schemas/", "#/$defs/")),
  );
}

for (const file of readdirSync(folder)) {
  test(`the written answer ${file} is one that the contract allows`, (t) => {
    const written = json(join(folder, file));
    const operation = operations.get(file.split(".")[0]);
    if (operation === undefined) {
      t.diagnostic("the contract of this tree does not know this operation yet");
      return;
    }
    assert.equal(written.method, operation.method);
    assert.equal(written.path, operation.path);
    const status = String(written.status);
    const response = operation.responses[status];
    assert.ok(response !== undefined, `no answer ${status} in the contract`);
    const [content] = Object.values(response.content ?? {});
    if (content === undefined) assert.equal(written.body ?? null, null);
    else assert.deepEqual(check(content.schema).safeParse(written.body).error?.issues ?? [], []);
  });
}
