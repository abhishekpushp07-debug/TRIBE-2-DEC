// VD-917: a slow database never makes one process hold more connections than its pool, so the sum in config.ts stays true.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { loadConfig } from "@tribe/policy";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { startApi } from "../dist/test/harness.js";

const roles = await readFile(join(import.meta.dirname, "../../../db/provision/roles.sql"), "utf8");
const [, limit = ""] = /alter role app_user set statement_timeout = '(\w+)'/u.exec(roles) ?? [];

test("the server gives up a little before the client does", () => {
  const client = Number(loadConfig("api", { DATABASE_URL: "synthetic" }).DB_QUERY_TIMEOUT_MS);
  const server = Number(/^(\d+)ms$/u.exec(limit)?.[1] ?? Infinity);
  assert.ok(server < client && server >= client * 0.8, limit);
});

test("a locked table for three seconds: the process holds its pool and no more", async (t) => {
  await ensureTemplate();
  const db = await cloneDb("pool");
  const [lock, eye] = [await adminClient(db.name), await adminClient(db.name)];
  // The shared test cluster keeps its roles as they are; this database alone gets the limit of the role script.
  await eye.query(`alter role app_user in database ${db.name} set statement_timeout = '${limit}'`);
  const api = await startApi({ DATABASE_URL: db.urls.app_user, DB_POOL_MAX: "3" });
  t.after(async () => {
    await api.stop();
    await Promise.all([lock.end(), eye.end()]);
    await db.drop();
  });
  const call = async () => {
    const token = randomBytes(32).toString("base64url");
    const headers = { authorization: "Bearer " + token };
    return (await fetch(api.url + "/api/v1/me", { headers })).status;
  };
  const held = async () => {
    /** @type {import("pg").QueryResult<{ n: number }>} */
    const { rows } = await eye.query(
      "select count(*)::int as n from pg_stat_activity where datname = $1 and application_name = 'tribe-api'",
      [db.name],
    );
    return rows[0]?.n ?? 0;
  };
  await lock.query("begin");
  await lock.query("lock table app.sessions in access exclusive mode");
  const calls = [];
  let peak = 0;
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 6; n++) calls.push(call());
    await new Promise((resolve) => setTimeout(resolve, 250));
    peak = Math.max(peak, await held());
  }
  await lock.query("rollback");
  const answers = new Set(await Promise.all(calls));
  console.log(JSON.stringify({ evidence: "DB_POOL_MAX=3, a locked table", peak, planned: 4 }));
  assert.ok(peak <= 4, `${String(peak)} connections`);
  assert.ok(answers.has(503) && !answers.has(500));
});
