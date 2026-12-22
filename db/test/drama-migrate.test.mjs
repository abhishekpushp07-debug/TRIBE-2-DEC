// VD-106.05, VD-115.02 (plan 07): 0020 and 0021 on a database that already holds dramas, up and down and up again.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { only } from "./drama.ts";
import { adminClient, emptyDb, migrate } from "../testdb.mjs";

const FROM = join(import.meta.dirname, "../migrations");
const chain = mkdtempSync(join(tmpdir(), "drama-chain-"));
/** Puts the migrations with these numbers into the chain of this test. @param {(number: string) => boolean} some */
const add = (some) => {
  for (const file of readdirSync(FROM).filter((name) => some(name.slice(0, 4))))
    cpSync(join(FROM, file), join(chain, file));
};
/** @type {Awaited<ReturnType<typeof emptyDb>>} */
let database;
/** @type {Awaited<ReturnType<typeof adminClient>>} */
let admin;
before(async () => {
  add((number) => number < "0020");
  process.env.MIGRATE_DIRS = chain;
  database = await emptyDb("chain");
  migrate(database.name, ["up"]);
  admin = await adminClient(database.name);
});
after(async () => {
  await admin.end();
  await database.drop();
  rmSync(chain, { recursive: true });
});

/** A channel of a new account. @param {string} state */
async function channel(state) {
  const sql = `with a as (insert into app.accounts (issuer, subject) values ('https://issuer.test', gen_random_uuid()::text) returning id)
    insert into app.channels (owner_id, name, state) select id, 'C', $1 from a returning id`;
  return String(only((await admin.query(sql, [state])).rows).id);
}
/** A drama of this channel. @param {string} of @param {string} values state, held and the release times */
async function drama(of, values) {
  const sql = `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, held, published_at)
    select id, owner_id, 'T', 'hi', '{family}', 'U', false, ${values} from app.channels where id = $1 returning id`;
  return String(only((await admin.query(sql, [of])).rows).id);
}
/** Members of one drama as text. @param {string} id @param {string} members */
async function look(id, members) {
  const sql = `select concat_ws(' ', ${members}) as word from app.dramas where id = $1`;
  return only((await admin.query(sql, [id])).rows).word;
}

test("holds and suspensions from before are carried over, back and over again", async () => {
  const [open, shut] = [await channel("active"), await channel("suspended")];
  const held = await drama(open, "'published', true, now()");
  const [plain, away] = [
    await drama(open, "'published', false, now()"),
    await drama(shut, "'published', false, now()"),
  ];
  const causes = "held, restricted, suspended";
  add((number) => number === "0020" || number === "0021");
  migrate(database.name, ["up"]);
  assert.equal(await look(held, causes), "t t f");
  assert.equal(await look(plain, causes), "f f f");
  assert.equal(await look(away, causes), "t f t");
  for (const state of ["suspended", "active"])
    await admin.query("update app.channels set state = $2 where id = $1", [open, state]);
  assert.equal(await look(held, causes), "t t f", "the platform's hold outlives the suspension");

  const planned = await drama(open, "'draft', false, null");
  const schedule = "update app.dramas set state = 'scheduled', release_at = now() where id = $1";
  await admin.query(schedule, [planned]);
  migrate(database.name, ["down", "2"]);
  assert.equal(await look(planned, "state"), "draft", "0017 knows no scheduled drama");
  assert.equal(await look(held, "held"), "t");
  assert.equal(await look(away, "held"), "f", "a suspension is no hold of the platform");
  migrate(database.name, ["up"]);
  assert.equal(await look(away, causes), "t f t");
  await admin.query("update app.channels set state = 'active' where id = $1", [shut]);
  assert.equal(await look(away, causes), "f f f");
});
