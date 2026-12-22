// P003 A.U. The connection strings here are inert role markers.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { urls } from "../testdb.mjs";

const clone = "t_worker_example";
const host = "db.example.invalid";
const records = [
  `PG_MIGRATOR_URL=postgresql://owner_migrator@${host}/postgres`,
  `PG_APP_USER_URL=postgresql://app_user@${host}/postgres`,
  `PG_TEST_PROVISIONER_URL=postgresql://test_provisioner@${host}/postgres`,
];

/** @param {import("node:test").TestContext} t @param {string} [extra] */
async function fixture(t, extra = "") {
  const dir = await mkdtemp(join(tmpdir(), "testdb-roles-"));
  const before = process.env.PGAPP_ENV;
  t.after(async () => {
    if (before === undefined) delete process.env.PGAPP_ENV;
    else process.env.PGAPP_ENV = before;
    await rm(dir, { recursive: true, force: true });
  });
  const file = join(dir, "connections");
  await writeFile(file, [...records, extra].join("\n"));
  process.env.PGAPP_ENV = file;
}

/** @param {string} role */
function expected(role) {
  return `postgresql://${role}@${host}/${clone}`;
}

test("U a fresh test installation does not require a worker login", async (t) => {
  await fixture(t);
  assert.doesNotThrow(() => urls(clone));
  const role = urls(clone);
  assert.equal(role.app_user, expected("app_user"));
  assert.equal(role.migrator, expected("owner_migrator"));
  assert.equal(role.provisioner, expected("test_provisioner"));
  assert.throws(() => role.app_worker, { message: "testdb: no worker login configured" });
});

test("U legacy worker tests require a dedicated connection without leaking its value", async (t) => {
  await fixture(t, "PG_APP_WORKER_URL=invalid marker");
  assert.doesNotThrow(() => urls(clone));
  const role = urls(clone);
  assert.throws(() => role.app_worker, { message: "testdb: invalid worker connection" });
});

test("U only the worker role can supply a legacy connection", async (t) => {
  await fixture(t, `PG_APP_WORKER_URL=${expected("owner_migrator")}`);
  assert.throws(() => urls(clone).app_worker, { message: "testdb: invalid worker connection" });
});

test("U legacy clones retain the worker role and connection options", async (t) => {
  await fixture(
    t,
    `PG_APP_WORKER_URL=postgresql://app_worker@${host}/postgres?sslmode=verify-full`,
  );
  assert.equal(urls(clone).app_worker, expected("app_worker") + "?sslmode=verify-full");
});

test("U refuse an unrelated URL protocol", async (t) => {
  await fixture(t, `PG_APP_WORKER_URL=https://app_worker@${host}/postgres`);
  assert.throws(() => urls(clone).app_worker, { message: "testdb: invalid worker connection" });
});

test("U connection options cannot select a second worker identity", async (t) => {
  await fixture(t, `PG_APP_WORKER_URL=${expected("app_worker")}?user=owner_migrator`);
  assert.throws(() => urls(clone).app_worker, { message: "testdb: invalid worker connection" });
});
