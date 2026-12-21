import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { generateHealth } from "../../../scripts/contracts/kotlin.ts";
import document from "../openapi.json" with { type: "json" };

const root = join(import.meta.dirname, "..");
const run = promisify(execFile);

test("P002-A.F the public readiness response documents the two proven facts and retry interval", () => {
  const operation = document.paths["/api/health"].get;
  assert.equal(operation.summary, "Readiness after a PostgreSQL round-trip");
  const up = { type: "boolean", const: true };
  assert.deepEqual(operation.responses[200].content["application/json"].schema, {
    type: "object",
    required: ["ok", "db"],
    properties: { ok: up, db: up },
    additionalProperties: false,
  });
  assert.deepEqual(operation.responses[503].headers, {
    "Retry-After": { required: true, schema: { type: "integer", const: 5 } },
  });
});

test("P002-A.F weakening either readiness property prevents Kotlin generation", () => {
  for (const key of ["ok", "db"]) {
    const copy = structuredClone(document);
    const schema = copy.paths["/api/health"].get.responses[200].content["application/json"].schema;
    Object.defineProperty(schema.properties, key, { value: { type: "boolean" } });
    assert.throws(() => generateHealth(copy), {
      message: "Unsupported getHealth contract. Review the public GET and response schemas.",
    });
  }
});

test("P002-A.F a changed controller root, handler path or verb fails contract check", async () => {
  const setup = `
    import { PATH_METADATA, METHOD_METADATA } from "@nestjs/common/constants.js";
    import { RequestMethod } from "@nestjs/common";
    import { HealthController } from "../../apps/api/dist/src/health.controller.js";
    const handler = HealthController.prototype.health;
  `;
  const check = 'await import("./scripts/check.mjs");';
  const changes = [
    'Reflect.defineMetadata(PATH_METADATA, "other", HealthController);',
    'Reflect.defineMetadata(PATH_METADATA, "other", handler);',
    "Reflect.defineMetadata(METHOD_METADATA, RequestMethod.POST, handler);",
  ];
  await Promise.all(
    changes.map((change) =>
      assert.rejects(
        run(process.execPath, ["--input-type=module", "-e", setup + change + check], { cwd: root }),
        {
          code: 1,
          stdout: '["getHealth differs from the compiled Nest route. Restore GET /api/health"]\n',
        },
      ),
    ),
  );
});
