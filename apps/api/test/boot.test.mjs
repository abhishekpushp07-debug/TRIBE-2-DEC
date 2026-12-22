// A setting that would open the door, or close it for everyone, stops the start and is named, never printed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { startApi } from "../dist/test/harness.js";

const DATABASE_URL = "postgresql://app_user:x@127.0.0.1:1/none";
const key = "k".repeat(40);
const open = { DATABASE_URL, HOST: "0.0.0.0", TRUST_PROXY_HOPS: "1", ACCESS_TOKEN_KEYS: key };

/** @param {string} setting @param {Record<string, string | undefined>} env */
async function refuses(setting, env) {
  const api = await startApi({ ...open, ...env });
  try {
    assert.equal(api.proc.exitCode, 1, `${setting} must stop the start`);
    const logs = api.logs.join("\n");
    assert.match(logs, new RegExp(`"error":"Invalid ${setting}"`, "u"));
    assert.equal(logs.includes("private-synthetic"), false);
  } finally {
    await api.stop();
  }
}

test("a public listener needs the proxy hop count and its access token keys", async () => {
  await refuses("TRUST_PROXY_HOPS", { TRUST_PROXY_HOPS: undefined });
  await refuses("TRUST_PROXY_HOPS", { TRUST_PROXY_HOPS: "REPLACE_PROXY_HOPS" });
  await refuses("ACCESS_TOKEN_KEYS", { ACCESS_TOKEN_KEYS: undefined });
  await refuses("ACCESS_TOKEN_KEYS", { ACCESS_TOKEN_KEYS: "private-synthetic" });
  await refuses("ACCESS_TOKEN_KEYS", { ACCESS_TOKEN_KEYS: [key, key, key].join() });
});

test("pool, limit and log settings are whole numbers above zero", async () => {
  for (const setting of ["DB_POOL_MAX", "RATE_LIMIT_PER_MIN", "LOG_SAMPLE"]) {
    await refuses(setting, { [setting]: "private-synthetic" });
    await refuses(setting, { [setting]: "0" });
  }
});

test("a complete public setting starts", async () => {
  const api = await startApi({ ...open, ACCESS_TOKEN_KEYS: [key, key + "2"].join() });
  try {
    assert.equal(api.proc.exitCode, null);
    assert.ok(api.logs.some((line) => line.includes('"msg":"listening"')));
  } finally {
    await api.stop();
  }
});
