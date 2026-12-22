import assert from "node:assert/strict";
import { test } from "node:test";
import { generateHealth } from "../../../scripts/contracts/kotlin.ts";
import document from "../openapi.json" with { type: "json" };

/** @param {unknown} headers */
function withHeaders(headers) {
  const copy = structuredClone(document);
  const response = copy.paths["/api/health"].get.responses[503];
  Object.defineProperty(response, "headers", { value: headers });
  return copy;
}

test("P002-A.I 503 retry seconds follow the required integer in the contract", () => {
  for (const seconds of [5, 17, 2147483647]) {
    const retry = { required: true, schema: { type: "integer", const: seconds } };
    const result = generateHealth(withHeaders({ "Retry-After": retry }));
    assert.ok(result.includes("val retryAfter: String? = null"));
    assert.ok(result.includes("val retryAfterSeconds: Int?"));
    assert.ok(result.includes('!= "' + String(seconds) + '"'));
    assert.ok(result.includes("retryAfterSeconds = " + String(seconds)));
  }
});

test("P002-A.I reject unsupported or optional retry headers before emitting Kotlin", () => {
  const schema = { type: "integer", const: 5 };
  const invalid = [
    undefined,
    {},
    { "Retry-After": { required: false, schema } },
    { "Retry-After": { required: true, schema: { type: "string", const: 5 } } },
    ...[undefined, 0, -1, 0.5, 1.5, 2147483648, "5"].map((value) => ({
      "Retry-After": { required: true, schema: { type: "integer", const: value } },
    })),
  ];
  for (const headers of invalid) {
    assert.throws(() => generateHealth(withHeaders(headers)), {
      message: "Unsupported getHealth contract. Review the public GET and response schemas.",
    });
  }
});
