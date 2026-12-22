// VD-110.02, VD-110.04, VD-110.11 (plan 07): what a database from before holds after the migrations: the reasons of a rating
// and what was said of a drama.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { DESCRIPTORS } from "@tribe/validators";
import { only } from "./drama.ts";
import { adminClient, emptyDb, migrate } from "../testdb.mjs";

const FROM = join(import.meta.dirname, "../migrations");
const SEVEN = ["horror", "language", "nudity", "sex", "substance", "themes", "violence"];
/** @type {(() => Promise<void>)[]} */
const closers = [];
after(async () => {
  for (const close of closers) await close();
});

/** A database with the migrations before this one. `run` adds those of these numbers, or takes the last ones back. @param {string} before */
async function databaseBefore(before) {
  const chain = mkdtempSync(join(tmpdir(), "codes-chain-"));
  const database = await emptyDb("codes");
  /** @param {(number: string) => boolean} some @param {string[]} way */
  const run = (some, way = ["up"]) => {
    for (const file of readdirSync(FROM).filter((name) => some(name.slice(0, 4))))
      cpSync(join(FROM, file), join(chain, file));
    process.env.MIGRATE_DIRS = chain;
    migrate(database.name, way);
  };
  run((number) => number < before);
  const admin = await adminClient(database.name);
  closers.push(async () => {
    await admin.end();
    await database.drop();
    rmSync(chain, { recursive: true });
  });
  /** @param {string} sql @param {unknown[]} [values] */
  const word = async (sql, values) => String(only((await admin.query(sql, values)).rows).word);
  return { run, admin, word };
}
const OLD_ACCOUNT = `insert into app.accounts (issuer, subject) values ('https://issuer.test', gen_random_uuid()::text) returning id`;
const ACCOUNT = `insert into app.accounts (phone_key, phone_hash, phone_sealed, pin_hash, age_declared_at, terms_version)
  values (1, sha256(gen_random_uuid()::text::bytea), repeat('x', 20), '$argon2id$', now(), '2026-12') returning id`;
/** One drama of a new channel. @param {string} account */
const drama = (account) => `with a as (${account}),
    c as (insert into app.channels (owner_id, name) select id, 'C' from a returning id, owner_id)
  insert into app.dramas (channel_id, owner_id, title, language, genres, rating, descriptors, ai_made, state, published_at)
  select id, owner_id, 'T', 'hi', '{family}', $1, $2, false, $3, case when $3 = 'published' then now() end from c returning id::text as word`;
const READ = "select (array[rating] || descriptors)::text as word from app.dramas where id = $1";

test("VD-110.02 fear becomes horror in the rows of before, the other reasons stay, and an eighth is refused", async () => {
  const { run, admin, word } = await databaseBefore("0020");
  const add = drama(OLD_ACCOUNT);
  const old = await word(add, ["UA13", "{violence,fear,themes}", "published"]);
  /** @type {Map<string, string>} */
  const others = new Map();
  for (const reason of ["violence", "language", "substance", "themes"])
    others.set(reason, await word(add, ["UA7", `{${reason}}`, "draft"]));
  run((number) => number === "0020" || number === "0021");
  assert.equal(await word(READ, [old]), "{UA13,violence,horror,themes}");
  for (const [reason, id] of others) assert.equal(await word(READ, [id]), `{UA7,${reason}}`);
  assert.equal(await word("select count(*)::text as word from app.dramas"), "5");
  const set = "update app.dramas set descriptors = $2 where id = $1";
  await admin.query(set, [old, SEVEN]);
  for (const eighth of ["fear", "gore"])
    await assert.rejects(admin.query(set, [old, [eighth]]), { code: "23514" }, eighth);
});

test("VD-110.02 the database, the validators and the contract hold the same seven codes", async () => {
  assert.deepEqual(DESCRIPTORS.toSorted(), SEVEN);
  const { admin } = await databaseBefore("0022");
  const { rows } = await admin.query(
    "select pg_get_constraintdef(oid) as rule from pg_constraint where conname ~ '^(dramas|episodes)_descriptors_check$'",
  );
  assert.equal(rows.length, 2);
  for (const { rule } of rows) {
    const codes = [...String(rule).matchAll(/'(\w+)'/gu)].map(([, code]) => code);
    assert.deepEqual(codes.toSorted(), SEVEN);
  }
  const contract = join(import.meta.dirname, "../../packages/contracts/openapi.json");
  const lists = readFileSync(contract, "utf8").matchAll(/"enum": (\[[^\]]*"violence"[^\]]*\])/gu);
  const named = [...lists].map(([, list = "[]"]) => JSON.parse(list).toSorted());
  // A new drama, its edit, an episode's edit and the rating by staff.
  assert.ok(named.length >= 4);
  for (const codes of named) assert.deepEqual(codes, SEVEN);
});

test("VD-110.04, VD-110.11 a drama of before keeps what was said of it, and a draft takes the rating of its episodes", async () => {
  assert.equal(existsSync(join(FROM, "0104_said.sql")), true, "the migration is there");
  const { run, admin, word } = await databaseBefore("0104");
  const add = drama(ACCOUNT);
  const plain = await word(add, ["UA7", "{themes}", "draft"]);
  const mixed = await word(add, ["U", "{}", "draft"]);
  const out = await word(add, ["U", "{}", "published"]);
  const slot = `insert into app.episodes (drama_id, owner_id, number, rating, descriptors)
    select id, owner_id, 1, 'UA16', '{sex}' from app.dramas where id = $1`;
  for (const id of [mixed, out]) await admin.query(slot, [id]);
  run((number) => number === "0104");
  assert.equal(await word(READ, [plain]), "{UA7,themes}");
  assert.equal(await word(READ, [mixed]), "{UA16,sex}");
  assert.equal(await word(READ, [out]), "{U}", "it is out, and this episode is not");
  const clear = "update app.episodes set rating = null, descriptors = '{}' where drama_id = $1";
  await admin.query(clear, [mixed]);
  assert.equal(await word(READ, [mixed]), "{U}", "what was said of the drama itself");
  const said =
    "select count(*)::text as word from app.dramas where not ai_made and ai_said_at is not null";
  assert.equal(await word(said), "3", "an answer of before counts for the videos of before");

  run(() => false, ["down", "1"]);
  assert.equal(await word(READ, [plain]), "{UA7,themes}");
  assert.equal(await word("select count(*)::text as word from app.episodes"), "2");
  run(() => false);
  assert.equal(await word(READ, [mixed]), "{U}");
});
