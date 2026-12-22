// VD-106.05, VD-111.03, VD-115.02 (plan 07): 0020, 0021 and 0106 on a database that already holds dramas, up and down and up
// again.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { only } from "./drama.ts";
import { adminClient, emptyDb, migrate } from "../testdb.mjs";

/** @typedef {import("node:test").TestContext} TestContext */
const FROM = join(import.meta.dirname, "../migrations");

/** A database of its own, with the migrations before one of them. */
class Old {
  /** @param {TestContext} t @param {string} number the first migration that is not there yet */
  static async open(t, number) {
    const chain = mkdtempSync(join(tmpdir(), "drama-chain-"));
    const database = await emptyDb("chain");
    const admin = await adminClient(database.name);
    t.after(async () => {
      await admin.end();
      await database.drop();
      rmSync(chain, { recursive: true });
    });
    const old = new Old(chain, database.name, admin);
    old.up((other) => other < number);
    return old;
  }
  /** @param {string} chain @param {string} name @param {Awaited<ReturnType<typeof adminClient>>} admin */
  constructor(chain, name, admin) {
    this.chain = chain;
    this.name = name;
    this.admin = admin;
  }
  /** Adds the migrations with these numbers and brings the database up. @param {(number: string) => boolean} [some] */
  up(some = () => false) {
    for (const file of readdirSync(FROM).filter((name) => some(name.slice(0, 4))))
      cpSync(join(FROM, file), join(this.chain, file));
    process.env.MIGRATE_DIRS = this.chain;
    migrate(this.name, ["up"]);
  }
  /** @param {number} count */
  down(count) {
    process.env.MIGRATE_DIRS = this.chain;
    migrate(this.name, ["down", String(count)]);
  }
  /** A channel of a new account. @param {string} account the columns and values of the account @param {string} [state] */
  async channel(account, state = "active") {
    const sql = `with a as (insert into app.accounts ${account} returning id)
      insert into app.channels (owner_id, name, state) select id, 'C', $1 from a returning id`;
    return String(only((await this.admin.query(sql, [state])).rows).id);
  }
  /** A drama of this channel. @param {string} of @param {string} values state, held and the release times */
  async drama(of, values) {
    const sql = `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, held, published_at)
      select id, owner_id, 'T', 'hi', '{family}', 'U', false, ${values} from app.channels where id = $1 returning id`;
    return String(only((await this.admin.query(sql, [of])).rows).id);
  }
  /** Members of one drama as text. @param {string} id @param {string} members */
  async look(id, members) {
    const sql = `select concat_ws(' ', ${members}) as word from app.dramas where id = $1`;
    return only((await this.admin.query(sql, [id])).rows).word;
  }
}

test("holds and suspensions from before are carried over, back and over again", async (t) => {
  const old = await Old.open(t, "0020");
  const account = "(issuer, subject) values ('https://issuer.test', gen_random_uuid()::text)";
  const [open, shut] = [await old.channel(account), await old.channel(account, "suspended")];
  const held = await old.drama(open, "'published', true, now()");
  const [plain, away] = [
    await old.drama(open, "'published', false, now()"),
    await old.drama(shut, "'published', false, now()"),
  ];
  old.up((number) => number === "0020" || number === "0021");
  const all = async () => {
    const words = [];
    for (const id of [held, plain, away]) words.push(await old.look(id, "held"));
    return words;
  };
  assert.deepEqual(await all(), ["t", "f", "t"], "a suspended channel is a reason to hold");

  const planned = await old.drama(open, "'draft', false, null");
  const schedule = "update app.dramas set state = 'scheduled', release_at = now() where id = $1";
  await old.admin.query(schedule, [planned]);
  old.down(2);
  assert.equal(await old.look(planned, "state"), "draft", "0017 knows no scheduled drama");
  assert.deepEqual(await all(), ["t", "f", "t"], "the way back opens nothing");
  old.up();
  assert.deepEqual(await all(), ["t", "f", "t"]);
});

test("VD-111.03 seasons that went backwards before the rule are put in order once, and the rule comes and goes", async (t) => {
  const old = await Old.open(t, "0106");
  const account = `(phone_key, phone_hash, phone_sealed, pin_hash, age_declared_at, terms_version)
    values (1, sha256('a phone'), 'the sealed number of a phone', '$argon2id$none', now(), '2026-12')`;
  const id = await old.drama(await old.channel(account), "'draft', false, null");
  await old.admin.query(
    `insert into app.episodes (drama_id, owner_id, number, season)
     select d.id, d.owner_id, n * 10, season from app.dramas d, unnest($2::int[]) with ordinality x (season, n) where d.id = $1`,
    [id, [1, 3, 2, 1, 4]],
  );
  const seasons = () =>
    old.look(
      id,
      "(select string_agg(season::text, ' ' order by number) from app.episodes where drama_id = dramas.id)",
    );
  const last = "update app.episodes set season = 1 where drama_id = $1 and number = 50";
  old.up((number) => number === "0106");
  assert.equal(await seasons(), "1 3 3 3 4");
  await assert.rejects(old.admin.query(last, [id]), { code: "TR106" });
  old.down(1);
  await old.admin.query(last, [id]);
  old.up();
  assert.equal(await seasons(), "1 3 3 3 3");
});
