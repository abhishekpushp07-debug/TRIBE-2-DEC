// VD-821.12: what a creator reads about his own episodes: out, held or failed, once and within a minute, beside a full day of
// alerts about the dramas he follows, and by night in the bell list only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import pg from "pg";
import { releaseDue } from "../../apps/worker/dist/src/release.js";
import { TestSender } from "../../apps/worker/dist/src/testing/push-sender.js";
import { india, Phones } from "./social-phones.ts";
import { at, items, more, word } from "./social-world.ts";

/** @type {Phones} */
let p;
/** @type {import("./social-world.ts").World} */
let w;
/** @type {pg.Pool} */
let worker;

before(async () => {
  p = await Phones.open("soccreator");
  w = p.w;
  worker = new pg.Pool({ connectionString: w.urls.app_worker, max: 1 });
});
after(async () => {
  await worker.end();
  await w.close();
});

/** A drama of the creator whose ten episodes are planned for a minute ago, their videos ready. */
async function planned() {
  const { id: me } = p.creator;
  await w.admin.query(
    "insert into app.channels (owner_id, name) values ($1, 'Test channel') on conflict do nothing",
    [me],
  );
  const [drama] = await w.as(
    p.creator,
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made)
       select id, $1, 'Secret title', 'hi', '{family}', 'U', false from app.channels where owner_id = $1 returning id`,
    [me],
  );
  const id = word(drama ?? null, "id");
  const add =
    "insert into app.episodes (drama_id, owner_id, number) select $1, $2, n from generate_series(1, 10) n";
  await w.as(p.creator, add, [id, me]);
  await w.admin.query(
    `with m as (insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key,
         state, sha256, duration_ms, package, digest, manifest)
       select owner_id, drama_id, id, 'episode', 1, '{x}', 'k/' || gen_random_uuid(), 'ready', repeat('a', 64), 90000,
         replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v":1,"card":"card.jpg"}'
       from app.episodes where drama_id = $1 returning id, episode_id)
     update app.episodes e set media_id = m.id from m where m.episode_id = e.id`,
    [id],
  );
  for (const what of ["dramas set $ where id", "episodes set $ where drama_id"])
    await w.as(
      p.creator,
      `update app.${what.replace("$", "state = 'scheduled', release_at = now() - interval '1 minute'")} = $1`,
      [id],
    );
  const { rows } = await w.admin.query(
    "select id from app.episodes where drama_id = $1 order by number",
    [id],
  );
  return { id, episodes: rows.map((/** @type {{ id: string }} */ row) => row.id) };
}
/** What the lane that holds or fails a release writes. @param {string} kind @param {string} episode @param {[Date, Date]} times now, release */
const tell = (kind, episode, [when, due]) =>
  w.work((c) =>
    c.query(
      `insert into app.inbox (id, account_id, kind, event_key, episode_id, note, created_at, ring_at, due_at)
       values ($1, $2, $3, $3 || ':' || $4, $4::uuid, 'music', $5, $5, $6) on conflict do nothing`,
      [randomUUID(), p.creator.id, kind, episode, when, due],
    ),
  );
/** All pages of my channel's news. */
async function channel() {
  /** @type {import("./social-world.ts").Json[]} */
  const all = [];
  let next = "";
  do {
    const page = await w.call(
      `GET /api/v1/me/inbox?view=channel${next && `&after=${next}`}`,
      p.creator,
    );
    all.push(...items(page.body));
    next = more(page.body);
  } while (next !== "");
  return all;
}

test("VD-821.12 30 events, ten that went live, ten held, ten failed: each is in the inbox within 60 s and once", async () => {
  const drama = await planned();
  const start = performance.now();
  while ((await releaseDue(worker, "test-worker")) > 0);
  assert.ok(performance.now() - start < 60_000);
  const others = await w.drama(p.creator, 20);
  const now = new Date();
  for (const [n, episode] of others.episodes.entries())
    for (let twice = 0; twice < 2; twice += 1)
      await tell(n < 10 ? "held" : "failed", episode, [now, new Date(now.getTime() + 3_600_000)]);
  const told = await channel();
  assert.ok(performance.now() - start < 60_000, "all within a minute");
  /** @param {string} kind */
  const about = (kind) =>
    told
      .filter((row) => at(row, "kind") === kind)
      .map((row) => word(row, "episode_id"))
      .sort();
  assert.deepEqual(about("live"), [...drama.episodes].sort());
  assert.deepEqual(about("held"), others.episodes.slice(0, 10).sort());
  assert.deepEqual(about("failed"), others.episodes.slice(10).sort());
  await w.admin.query("update app.episodes set held = true where drama_id = $1", [drama.id]);
  await w.admin.query("update app.episodes set held = false where drama_id = $1", [drama.id]);
  assert.equal((await channel()).length, 30, "back after a hold is no second news");
});

test("VD-821.12 each switch off: of 30 events that kind gives none and the others 20, on the phone and in the inbox", async () => {
  const settings = "PATCH /api/v1/me/alert-settings";
  for (const off of ["live", "held", "failed"]) {
    await w.admin.query("delete from app.inbox where account_id = $1", [p.creator.id]);
    const set = await w.call(settings, p.creator, {
      live: true,
      held: true,
      failed: true,
      [off]: false,
    });
    assert.equal(at(set.body, off), false);
    const drama = await planned();
    while ((await releaseDue(worker, "test-worker")) > 0);
    const others = await w.drama(p.creator, 20);
    const now = new Date();
    for (const [n, episode] of others.episodes.entries())
      await tell(n < 10 ? "held" : "failed", episode, [now, new Date(now.getTime() + 3_600_000)]);
    const kinds = (await channel()).map((row) => at(row, "kind"));
    for (const kind of ["live", "held", "failed"])
      assert.equal(
        kinds.filter((one) => one === kind).length,
        kind === off ? 0 : 10,
        `${kind}, ${off} is off`,
      );
    assert.ok(drama.episodes.length === 10);
  }
  await w.call(settings, p.creator, { live: true, held: true, failed: true });
});

test("VD-821.12 20 alerts of followed dramas that day: the held one is still pushed; at 23:30 it is in the inbox only", async () => {
  await w.admin.query("update app.inbox set ring_at = null");
  await w.admin.query("update app.releases set push = 'skipped'");
  const [star, sender] = [await w.person(), new TestSender()];
  await p.phone(p.creator);
  const [ten, night] = [india(20, "10:00"), india(20, "23:30")];
  for (let n = 0; n < 20; n += 1) {
    const { id } = await w.drama(star, 5);
    await w.admin.query("update app.releases set push = 'skipped' where drama_id = $1", [id]);
    await w.call(`PUT /api/v1/me/dramas/${id}/follow`, p.creator);
    await p.release(id, ten);
  }
  await p.run(sender.send, ten);
  await p.run(sender.send, india(20, "20:31"));
  assert.equal(sender.sent.length, 3, "two ring, and one line names the others: the day is full");
  const [held = "", late = ""] = (await w.drama(p.creator, 2)).episodes;
  await tell("held", held, [india(20, "21:00"), india(21, "20:00")]);
  await p.run(sender.send, india(20, "21:00"));
  assert.deepEqual(
    sender.sent.slice(3).map(({ data }) => [data.kind, "episode_id" in data && data.episode_id]),
    [["held", held]],
  );
  await tell("held", late, [night, india(21, "20:00")]);
  await p.run(sender.send, night);
  assert.equal(sender.sent.length, 4, "nothing rings in the night");
  const told = (await channel()).map((row) => at(row, "episode_id"));
  assert.ok(told.includes(held) && told.includes(late), "both stand in the inbox");
});
