import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { promisify } from "node:util";
import { loadConfig } from "../dist/config.js";

const run = promisify(execFile);
const missing = {
  code: 78,
  stdout: "",
  stderr:
    '{"msg":"config_missing","keys":["DATABASE_URL"],"note":"refusing to start; values are never printed"}\n',
};

for (const scope of /** @type {const} */ (["api", "worker"])) {
  test(`P002-A.K ${scope} refuses absent, empty, blank or inherited required settings by name`, async () => {
    const fixtures = [
      "process.env",
      "{...process.env, DATABASE_URL: ''}",
      "{...process.env, DATABASE_URL: ' \\t\\r\\n '}",
      "Object.create({DATABASE_URL: 'inherited-value'})",
    ];
    await Promise.all(
      fixtures.map((fixture) =>
        assert.rejects(
          run(
            process.execPath,
            ["-e", `require('./config.js').loadConfig('${scope}', ${fixture})`],
            {
              cwd: new URL("../dist/", import.meta.url),
              env: { ACCESS_TOKEN_KEYS: "synthetic-value" },
            },
          ),
          missing,
        ),
      ),
    );
  });
}

test("P002-A.K own values survive unchanged and inherited settings cannot replace defaults", () => {
  const env = {
    DATABASE_URL: " synthetic-value ",
    ACCESS_TOKEN_KEYS: " synthetic-secret ",
  };
  Object.setPrototypeOf(env, { PORT: "9999", WORKER_ID: "inherited-value" });
  const api = loadConfig("api", env);
  assert.equal(api.DATABASE_URL, env.DATABASE_URL);
  assert.equal(api.ACCESS_TOKEN_KEYS, env.ACCESS_TOKEN_KEYS);
  assert.equal(api.PORT, "8002");
  assert.equal(Object.hasOwn(api, "WORKER_ID"), false);
  const worker = loadConfig("worker", env);
  assert.equal(worker.WORKER_ID, "");
  assert.equal(Object.hasOwn(worker, "ACCESS_TOKEN_KEYS"), false);
});

test("P002-A.K lifetime settings are fixed outside both environment scopes", () => {
  const retired = {
    SHUTDOWN_GRACE_MS: "1",
    AUTH_TX_TTL_S: "2",
    SESSION_TTL_S: "3",
    SHARED_SESSION_TTL_S: "4",
    IDEMPOTENCY_TTL_HOURS: "5",
  };
  for (const scope of /** @type {const} */ (["api", "worker"])) {
    const settings = loadConfig(scope, { DATABASE_URL: "synthetic", ...retired });
    assert.deepEqual(
      Object.keys(retired).filter((key) => Object.hasOwn(settings, key)),
      [],
    );
  }
});
