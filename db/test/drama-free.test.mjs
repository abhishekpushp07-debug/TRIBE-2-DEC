// VD-112, VD-113, VD-116, VD-117 (plan 07): five free episodes always, frozen numbers, one access answer.
// Everything runs as the API's own login, so the rules hold for any code that ever talks to the database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import pg from "pg";
import { cloneDb, urls } from "../testdb.mjs";

/** @type {{ name: string, drop: () => Promise<void> }} */
let d;
/** @type {pg.Client} */
let owner;
/** @type {pg.Pool} */
let api;
const [creator, stranger] = [randomUUID(), randomUUID()];

before(async () => {
  d = await cloneDb("dramafree");
  owner = new pg.Client({ connectionString: urls(d.name).migrator });
  await owner.connect();
  api = new pg.Pool({ connectionString: urls(d.name).app_user, max: 2 });
  const found = (await owner.query("select to_regclass('app.dramas') is not null as ok")).rows[0]
    .ok;
  assert.equal(found, true, "the drama catalogue exists");
  await Promise.all(
    ["accounts", "session_epochs"].map((t) =>
      owner.query(`alter table app.${t} no force row level security`),
    ),
  );
  await owner.query("insert into app.accounts (id) select unnest($1::uuid[])", [
    [creator, stranger],
  ]);
  await owner.query(
    "insert into app.session_epochs (actor_id, epoch) select x, 1 from unnest($1::uuid[]) x on conflict do nothing",
    [[creator, stranger]],
  );
  await Promise.all(
    ["accounts", "session_epochs"].map((t) =>
      owner.query(`alter table app.${t} force row level security`),
    ),
  );
});
after(async () => {
  await api.end();
  await owner.end();
  await d.drop();
});

/** One transaction as one account, exactly as the API binds it. @param {string | null} who @param {string} sql @param {unknown[]} [args] */
async function as(who, sql, args = []) {
  const c = await api.connect();
  try {
    await c.query("begin");
    if (who !== null)
      await c.query(
        "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true)",
        [who],
      );
    const r = await c.query(sql, args);
    await c.query("commit");
    return r.rows;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}

// Without a word about the rights nothing is released.
const EPISODES = `with r as (insert into app.drama_rights (drama_id, owner_id, picture, story, music) values ($1, $2, 'own', 'own', 'none'))
  insert into app.episodes (drama_id, owner_id, number) select $1, $2, n from generate_series(1, $3::int) n`;
/** A published drama with `count` episode slots and ready files. @param {number} count */
async function drama(count) {
  await as(
    creator,
    "insert into app.channels (owner_id, name) values ($1, 'Test') on conflict do nothing",
    [creator],
  );
  const [{ id }] = await as(
    creator,
    "insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made) select id, $1, 'T', 'hi', '{family}', 'U', false from app.channels where owner_id = $1 returning id",
    [creator],
  );
  await as(creator, EPISODES, [id, creator, count]);
  await as(
    creator,
    "update app.dramas set state = 'published', published_at = now() where id = $1",
    [id],
  );
  await Promise.all(
    ["media_assets", "episodes"].map((t) =>
      owner.query(`alter table app.${t} no force row level security`),
    ),
  );
  await owner.query(
    `with m as (insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
      select e.owner_id, e.drama_id, e.id, 'episode', 1, '{x}', 'k/' || e.id, 'ready', repeat('a', 64), replace(e.id::text, '-', ''), repeat('b', 64), '{}' from app.episodes e where e.drama_id = $1 returning id, episode_id)
    update app.episodes e set media_id = m.id from m where m.episode_id = e.id`,
    [id],
  );
  await Promise.all(
    ["media_assets", "episodes"].map((t) =>
      owner.query(`alter table app.${t} force row level security`),
    ),
  );
  return id;
}
/** @param {string} id @param {number} n */
const release = (id, n) =>
  as(
    creator,
    "update app.episodes set state = 'published', published_at = coalesce(published_at, now()) where drama_id = $1 and number = $2 returning id",
    [id, n],
  );
/** @param {string | null} who @param {string} id @param {number} n */
async function access(who, id, n) {
  const [e] = await as(creator, "select id from app.episodes where drama_id = $1 and number = $2", [
    id,
    n,
  ]);
  return (await as(who, "select app.episode_access($1) as a", [e.id]))[0].a;
}
/** @param {string} id @param {number[]} numbers */
async function releaseAll(id, numbers) {
  for (const n of numbers) await release(id, n);
}

test("no creator can give fewer than five free episodes, and may give more", async () => {
  const id = await drama(6);
  await assert.rejects(as(creator, "update app.dramas set free_episodes = 4 where id = $1", [id]), {
    code: "23514",
  });
  await as(creator, "update app.dramas set free_episodes = 6 where id = $1", [id]);
  assert.equal(
    (await as(creator, "select free_episodes from app.dramas where id = $1", [id]))[0]
      .free_episodes,
    6,
  );
});

test("episode 6 waits until episodes 1 to 5 have been released", async () => {
  const id = await drama(6);
  await releaseAll(id, [1, 2, 3, 4]);
  await assert.rejects(release(id, 6), { code: "TR003" });
  await release(id, 5);
  assert.equal((await release(id, 6)).length, 1);
});

test("a released episode keeps its number, a draft may move", async () => {
  const id = await drama(6);
  await release(id, 1);
  await assert.rejects(
    as(creator, "update app.episodes set number = 9 where drama_id = $1 and number = 1", [id]),
    { code: "TR001" },
  );
  await as(creator, "update app.episodes set number = 9 where drama_id = $1 and number = 2", [id]);
  assert.equal(
    (await as(creator, "select 1 from app.episodes where drama_id = $1 and number = 9", [id]))
      .length,
    1,
  );
});

test("one access answer: free for guests, locked, then granted, then locked again when revoked or expired", async () => {
  const id = await drama(6);
  await releaseAll(id, [1, 2, 3, 4, 5, 6]);
  assert.equal(await access(null, id, 5), "free");
  assert.equal(await access(null, id, 6), "locked");
  assert.equal(await access(creator, id, 6), "granted");
  assert.equal(await access(stranger, id, 6), "locked");
  await owner.query("alter table app.grants no force row level security");
  await owner.query(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', $3)",
    [stranger, id, `t:${String(id)}`],
  );
  assert.equal(await access(stranger, id, 6), "granted");
  await owner.query(
    "update app.grants set valid_until = now() - interval '1 second' where drama_id = $1",
    [id],
  );
  assert.equal(await access(stranger, id, 6), "locked");
  await owner.query(
    "update app.grants set valid_until = null, revoked_at = now() where drama_id = $1",
    [id],
  );
  assert.equal(await access(stranger, id, 6), "locked");
  await owner.query("alter table app.grants force row level security");
});

test("a hidden drama and a draft episode give no answer at all, and a stranger cannot write", async () => {
  const id = await drama(6);
  await release(id, 1);
  assert.equal(await access(null, id, 2), null);
  assert.equal(
    (await as(stranger, "update app.dramas set title = 'x' where id = $1 returning id", [id]))
      .length,
    0,
  );
  assert.equal(
    (await as(stranger, "select id from app.episodes where drama_id = $1", [id])).length,
    1,
  );
  await as(creator, "update app.dramas set state = 'hidden' where id = $1", [id]);
  assert.equal(await access(null, id, 1), null);
  assert.equal((await as(stranger, "select id from app.dramas where id = $1", [id])).length, 0);
});

test("no video, no release; the platform's hold cannot be lifted by the creator", async () => {
  const id = await drama(1);
  await as(creator, "insert into app.episodes (drama_id, owner_id, number) values ($1, $2, 2)", [
    id,
    creator,
  ]);
  await assert.rejects(release(id, 2), { code: "TR004" });
  await assert.rejects(as(creator, "update app.dramas set held = false where id = $1", [id]), {
    code: "42501",
  });
});
