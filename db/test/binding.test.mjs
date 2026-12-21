// Invoke the real standalone command without a build or a database connection.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { rootCertificates } from "node:tls";

const url = "postgresql://owner_migrator:x%40y@db.example.invalid:25060/tribe%2Dtest";
const ca = rootCertificates[0];
assert.ok(typeof ca === "string" && ca.length > 0);
const roleError = "refusing: migrations run only as owner_migrator";

/**
 * @param {NodeJS.ProcessEnv} env
 * @returns {Promise<{code: string | number, stdout: string, stderr: string}>}
 */
function run(env) {
  const args = ["--import", "./db/test/postgres-probe.ts", "db/migrate.mjs", "status"];
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      args,
      { env, cwd: new URL("../../", import.meta.url) },
      (error, stdout, stderr) => {
        resolve({ code: error?.code ?? 0, stdout, stderr });
      },
    );
  });
}

/** @param {NodeJS.ProcessEnv} env @param {string} message */
async function refused(env, message) {
  const result = await run(env);
  assert.equal(result.code, 1);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "migrate status refused: " + message + "\n");
}

test("Q migration retains the missing URL exit and refuses a different login", async () => {
  assert.deepEqual(await run({}), {
    code: 2,
    stdout: "",
    stderr: "migrate: DATABASE_URL is required (value not printed)\n",
  });
  await refused(
    { DATABASE_URL: url.replace("owner_migrator", "app_user"), CA_CERT: ca },
    roleError,
  );
});

test("Q migration rejects malformed bindings and overriding options", async () => {
  await Promise.all(
    [url + "%xx", url + "?user=app_user", url + "?options=marker"].map((value) =>
      refused({ DATABASE_URL: value, CA_CERT: ca }, "Invalid DATABASE_URL"),
    ),
  );
});

test("Q migration requires a valid remote CA before creating a client", async () => {
  await Promise.all(
    [undefined, "", " ", "invalid-certificate-marker"].map((value) =>
      refused({ DATABASE_URL: url, CA_CERT: value }, "Invalid CA_CERT"),
    ),
  );
});

test("Q migration forwards verified TLS and decoded fields without a URL", async () => {
  await Promise.all(
    ["require", "disable"].map(async (mode) => {
      const result = await run({ DATABASE_URL: url + "?sslmode=" + mode, CA_CERT: ca });
      assert.equal(result.code, 0);
      assert.equal(result.stderr, "");
      assert.match(result.stdout, /^\{"available":\[.+\],"applied":\[\],"adopted":\[\]\}\n$/);
    }),
  );
});

test("Q migration verifies the session role before taking the lock", async () => {
  await refused({ DATABASE_URL: url, CA_CERT: ca, PROBE: "role" }, roleError);
});

test("Q migration conceals driver connection errors", async () => {
  await refused({ DATABASE_URL: url, CA_CERT: ca, PROBE: "failure" }, "database connection failed");
});

test("Q migration keeps failed role checks and disconnect details private", async () => {
  await refused({ DATABASE_URL: url, CA_CERT: ca, PROBE: "query" }, "database role check failed");
  await refused({ DATABASE_URL: url, CA_CERT: ca, PROBE: "end" }, "database disconnect failed");
});
