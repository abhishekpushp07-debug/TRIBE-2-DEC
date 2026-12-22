// VD-515, VD-522: what a big catalogue and a big day may not break: a comment page reads no whole table, and the nightly
// erasing ends whatever the day brought.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { stage, word } from "./social-world.ts";

/** @type {import("./social-world.ts").World} */
let w;
/** @type {import("./social-world.ts").Named} */
let creator;
let ep = "";
/** @type {typeof import("../../apps/worker/dist/src/social/sweep.js")} */
let sweep;
before(async () => {
  ({ w, creator, ep } = await stage("socscale", "app.shares"));
  sweep = await import("../../apps/worker/dist/src/social/sweep.js");
});
after(async () => {
  await w.close();
});
/** Rows set down without triggers. @param {string} sql @param {unknown[]} values */
async function fill(sql, values) {
  await w.admin.query("set session_replication_role = replica");
  await w.admin.query(sql, values);
  await w.admin.query("set session_replication_role = origin");
}

test("a page of comments, and the news of a drama, read no whole table among 50,000 episodes", async () => {
  const [{ drama_id = "", channel_id = "" } = {}] = (
    await w.admin.query(
      "select drama_id, channel_id from app.episodes e join app.dramas d on d.id = e.drama_id where e.id = $1",
      [ep],
    )
  ).rows;
  await fill(
    `with d as (insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
       select $1, $2, 'D' || n, 'hi', '{family}', 'U', false, 'published', now() from generate_series(1, 1000) n returning id)
     insert into app.episodes (drama_id, owner_id, number, state, published_at)
       select d.id, $2, n, 'published', now() from d, generate_series(1, 50) n`,
    [channel_id, creator.id],
  );
  await fill(
    `insert into app.comments (id, episode_id, drama_id, owner_id, account_id, body, plain, state, likes, created_at)
       select gen_random_uuid(), $1, $2, $3, $3, 'line ' || n, 'line', 'shown', n % 100, now() - n * interval '1 second'
       from generate_series(1, 100000) n`,
    [ep, drama_id, creator.id],
  );
  await fill(
    "insert into app.releases (episode_id, drama_id, push) select id, drama_id, 'done' from app.episodes on conflict do nothing",
    [],
  );
  for (const table of ["comments", "episodes", "dramas", "releases"])
    await w.admin.query(`vacuum analyze app.${table}`);
  const reader = await w.person();
  /** @param {string} sql @param {string} id */
  const plan = async (sql, id) => {
    const lines = await w.as(reader, `explain ${sql}`, [id]);
    return lines.map((line) => word(line, "QUERY PLAN")).join("\n");
  };
  const top =
    "select body from app.comments where episode_id = $1 and parent_id is null order by likes desc, id desc limit 21";
  const newest =
    "select body from app.comments where episode_id = $1 order by created_at desc, id desc limit 21";
  for (const page of [top, newest]) assert.doesNotMatch(await plan(page, ep), /Seq Scan/u);
  const news = "select episode_id from app.releases where drama_id = $1";
  assert.doesNotMatch(await plan(news, drama_id), /Seq Scan on episodes/u);
});

test("a day with many sharers is forgotten in steps of at most 10,000 rows", async () => {
  await fill(
    `insert into app.shares (link, target_id, viewer_id, day, counted)
       select translate(substr(md5(n::text), 1, 10), 'ilou', 'zzzz'), $1, gen_random_uuid(), current_date - 3, false
       from generate_series(1, 25000) n on conflict do nothing`,
    [randomUUID()],
  );
  const rows = await w.count("select count(*) n from app.shares");
  assert.equal(await sweep.sweepSocial(w.work), rows);
  assert.equal(await w.count("select count(viewer_id) n from app.shares"), 0);
  const step = "select max(n) n from (select count(*) n from app.shares group by xmin) steps";
  assert.equal(await w.count(step), 10_000);
});

test("one kind that cannot be erased is reported and does not keep the others", async () => {
  await w.admin.query("update app.shares set viewer_id = gen_random_uuid()");
  await w.admin.query(
    `insert into app.kept_comments (comment_id, account_id, body, cause, kept_until) values ($1, $2, 'old', 'removed', now() - interval '1 day')`,
    [randomUUID(), creator.id],
  );
  await w.admin.query(
    `create function pg_temp.no() returns trigger language plpgsql as 'begin raise exception ''stuck''; end'`,
  );
  await w.admin.query(
    "create trigger stuck before delete on app.kept_comments for each row execute function pg_temp.no()",
  );
  await assert.rejects(sweep.sweepSocial(w.work), /stuck/u);
  assert.equal(await w.count("select count(viewer_id) n from app.shares"), 0);
});
