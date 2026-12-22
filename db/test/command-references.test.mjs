// P004 A.G. Exercise the database boundary without a dependency on a command client.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import pg from "pg";
import { emptyDb } from "../testdb.mjs";

const id = "a" + randomUUID().slice(1);
const link = "https://example.invalid/private";
const check = { code: "23514", constraint: "command_reference" };

/** @param {import("node:test").TestContext} t */
async function ledger(t) {
  const db = await emptyDb("refs");
  const conn = new pg.Client({ connectionString: db.urls.migrator });
  t.after(async () => {
    await conn.end();
    await db.drop();
  });
  await conn.connect();
  await conn.query("create schema app; create table app.idempotency_keys(response_ref jsonb)");
  /** @param {unknown} value */
  function save(value) {
    return conn.query("insert into app.idempotency_keys values ($1)", [JSON.stringify(value)]);
  }
  /** @param {string} [direction] */
  async function migrate(direction = "") {
    const folder = join(import.meta.dirname, "../migrations");
    const name = "0012_command_references" + direction + ".sql";
    if ((await readdir(folder)).includes(name)) {
      await conn.query(await readFile(join(folder, name), "utf8"));
    }
  }
  return { conn, save, migrate };
}

test("G allow only an empty acknowledgement or one canonical resource ID", async (t) => {
  const { conn, save, migrate } = await ledger(t);
  await assert.doesNotReject(migrate());
  await assert.doesNotReject(conn.query("insert into app.idempotency_keys values (null)"));
  await assert.doesNotReject(save({}));
  await assert.doesNotReject(save({ id }));
  const invalid = [
    { signed_url: link },
    { token: id },
    { id, extra: "private" },
    { id: { id } },
    { id: link },
    { id: [id] },
    { id: null },
    { id: id.toUpperCase() },
    { id: "x" + id },
    { id: id + "\n" },
    { id: id.replaceAll("-", "") },
    { id: id.replace("a", "z") },
    { id: 42 },
    null,
    id,
    [{ id }],
    0,
    false,
  ];
  for (const ref of invalid) await assert.rejects(save(ref), check);
  assert.equal((await conn.query("select response_ref from app.idempotency_keys")).rowCount, 3);
});

test("G old data survives upgrade and downgrade but new unsafe writes fail", async (t) => {
  const { conn, save, migrate } = await ledger(t);
  const previous = { noteId: id };
  await save(previous);
  await assert.doesNotReject(migrate());
  const update = "update app.idempotency_keys set response_ref=jsonb_build_object('id',$1::text)";
  await assert.rejects(conn.query(update, [link]), check);
  const rows = () => conn.query("select response_ref from app.idempotency_keys");
  assert.deepEqual((await rows()).rows, [{ response_ref: previous }]);
  await assert.doesNotReject(migrate(".down"));
  await assert.doesNotReject(save(previous));
  assert.equal((await rows()).rowCount, 2);
});
