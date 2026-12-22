// VD-518, VD-519, VD-816: the bell list as a phone asks for it: narrowed to one kind of news, read up to a moment, complete
// without any push, and closed to everybody else, staff included.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";
import { at, items, more, stage, word } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @typedef {import("./social-world.ts").Json} Json */
/** @type {Named} */
let creator;
let ep = "";
/** @type {import("./social-world.ts").World} */
let w;

before(async () => {
  ({ w, creator, ep } = await stage("socbell", "app.inbox"));
});
after(async () => {
  await w.close();
});

const REPLIES = ["reply", "mention", "heart"];
const CHANNEL = ["strike", "decision", "held", "failed"];
/** Every page of the list, or of one view of it. @param {Named} me */
async function whole(me, view = "") {
  /** @type {Json[]} */
  const all = [];
  let next = "";
  let unread;
  do {
    const query = new URLSearchParams({ ...(view && { view }), ...(next && { after: next }) });
    const page = await w.call(`GET /api/v1/me/inbox?${query.toString()}`, me);
    assert.equal(page.status, 200, page.text);
    all.push(...items(page.body));
    unread = Number(at(page.body, "unread"));
    next = more(page.body);
  } while (next !== "");
  return { all, unread };
}
/** @param {string} key @param {Json[]} rows */
const each = (key, rows) => rows.map((row) => word(row, key));

/** 500 entries of all 7 kinds in a mixed order, a second apart. @param {Named} me @param {Named} friend */
async function fill(me, friend) {
  const said = await w.said(friend, ep, "One comment for all of them");
  await w.admin.query(
    `insert into app.inbox (account_id, kind, event_key, comment_id, episode_id, created_at)
     select $1, k, 'test:' || n, case when k = any ($2) then $3::uuid end,
       case when k in ('held', 'failed') then $4::uuid end, now() - make_interval(secs => 1000 - n)
     from generate_series(1, 500) n, lateral (select ($2::text[] || $5::text[])[1 + (n * 5) % 7] as k) x`,
    [me.id, REPLIES, said, ep, CHANNEL],
  );
}

test("VD-518.15 each view holds exactly its kinds, newest first, with its own unread number, and their sum is the bell's", async () => {
  const [me, friend] = [await w.named(), await w.named()];
  await fill(me, friend);
  const seen =
    "insert into app.inbox_seen (account_id, seen_at) values ($1, now() - interval '750 seconds')";
  await w.admin.query(seen, [me.id]);
  const [bell, replies, channel] = [
    await whole(me),
    await whole(me, "replies"),
    await whole(me, "channel"),
  ];
  assert.equal(bell.all.length, 500);
  assert.deepEqual(new Set(each("kind", bell.all)), new Set([...REPLIES, ...CHANNEL]));
  for (const [view, kinds] of /** @type {const} */ ([
    [replies, REPLIES],
    [channel, CHANNEL],
  ])) {
    const own = bell.all.filter((row) => kinds.includes(word(row, "kind")));
    assert.ok(own.length > 200);
    assert.deepEqual(each("id", view.all), each("id", own), "the same entries in the same order");
    const times = each("created_at", view.all);
    assert.deepEqual(times, [...times].sort().reverse(), "newest first");
    assert.equal(view.unread, own.filter((row) => at(row, "new") === true).length);
  }
  assert.equal(replies.unread + channel.unread, bell.unread);
  assert.ok(bell.unread > 200 && bell.unread < 400, "some are read and some are new");
  const wrong = await w.call("GET /api/v1/me/inbox?view=everything", me);
  assert.deepEqual([wrong.status, at(wrong.body, "code")], [400, "VALIDATION_FAILED"]);
});

test("VD-816.11 read up to the tap: what came later stays new, and a late or repeated tap takes nothing back", async () => {
  const [me, friend] = [await w.named(), await w.named()];
  const unread = async () => at((await w.call("GET /api/v1/me/inbox", me)).body, "unread");
  const read = (/** @type {object} */ body) => w.call("PUT /api/v1/me/inbox/seen", me, body);
  await w.said(friend, ep, `First @${me.handle}`);
  const tapped = new Date().toISOString();
  await w.said(friend, ep, `Second @${me.handle}`);
  assert.equal(await unread(), 2);
  assert.equal((await read({ read_at: tapped })).status, 200);
  assert.equal(await unread(), 1, "what came after the tap is still new");
  assert.equal((await read({})).status, 200);
  assert.equal(await unread(), 0);
  await read({ read_at: tapped });
  assert.equal(await unread(), 0, "an older tap that arrives later takes nothing back");
  await read({ read_at: "2090-01-01T00:00:00.000Z" });
  await w.said(friend, ep, `Third @${me.handle}`);
  assert.equal(await unread(), 1, "a phone with a wrong clock does not read the future");
  assert.equal((await read({ read_at: "yesterday" })).status, 400);
  const stranger = await w.call("PUT /api/v1/me/inbox/seen", null, { read_at: tapped });
  assert.equal(stranger.status, 401);
});

test("VD-518.06 200 mentions are in the inbox within 30 s of being shown, each with its own place", async () => {
  const me = await w.named();
  /** @type {Named[]} */
  const friends = [];
  while (friends.length < 20) friends.push(await w.named());
  let slowest = 0;
  for (let n = 0; n < 200; n += 1) {
    const friend = friends[n % 20] ?? me;
    // The same words from many people would wait for the creator, so each says something of his own.
    const words =
      randomUUID()
        .replaceAll(/[^a-f]/gu, "")
        .match(/.{1,4}/gu) ?? [];
    const said = await w.said(friend, ep, `${words.join(" ")} @${me.handle}`);
    const shown = performance.now();
    let newest = "";
    while (newest !== said) {
      assert.ok(performance.now() - shown < 30_000, `mention ${String(n)} is not there after 30 s`);
      const [top = null] = items((await w.call("GET /api/v1/me/inbox?view=replies", me)).body);
      if (top !== null) newest = word(top, "comment_id");
    }
    slowest = Math.max(slowest, performance.now() - shown);
  }
  assert.ok(slowest < 30_000);
  assert.equal((await whole(me)).all.length, 200, "each once");
});

test("VD-518.06 a comment on page 40 is found by its own address, with its episode and its thread", async () => {
  const story = await w.drama(creator, 2);
  const [, second = ""] = story.episodes;
  const [me, friend] = [await w.named(), await w.named()];
  const deep = await w.said(friend, second, `Down here @${me.handle}`);
  await w.admin.query(
    `insert into app.comments (id, episode_id, drama_id, owner_id, account_id, body, state, created_at)
     select gen_random_uuid(), episode_id, drama_id, owner_id, account_id, 'Line ' || n, 'shown', now() + make_interval(secs => n)
     from app.comments, generate_series(1, 800) n where id = $1`,
    [deep],
  );
  let page = 0;
  let next = "";
  let found = false;
  while (!found) {
    page += 1;
    const query = new URLSearchParams({ order: "newest", ...(next && { after: next }) });
    const { body } = await w.call(
      `GET /api/v1/public/episodes/${second}/comments?${query.toString()}`,
    );
    found = each("id", items(body)).includes(deep);
    next = more(body);
  }
  assert.ok(page >= 40, `the comment is on page ${String(page)}`);
  const [entry = null] = items((await w.call("GET /api/v1/me/inbox", me)).body);
  assert.deepEqual([word(entry, "comment_id"), word(entry, "episode_id")], [deep, second]);
  assert.partialDeepStrictEqual((await w.call(`GET /api/v1/public/comments/${deep}`)).body, {
    drama_id: story.id,
    episode_id: second,
    comment: { id: deep },
  });
});

test("VD-519.12 40 releases over 35 days without one push: the list is the releases of the last 30 days", async () => {
  const me = await w.named();
  const story = await w.drama(creator, 0);
  const made = await w.admin.query(
    `with e as (insert into app.episodes (drama_id, owner_id, number, state, published_at)
       select $1, $2, n, 'published', now() from generate_series(1, 40) n returning id, number)
     select id, number from e order by number`,
    [story.id, creator.id],
  );
  assert.equal(made.rowCount, 40);
  const spread = `update app.releases r set released_at = now() - interval '35 days' + (e.number - 1) * interval '21 hours'
    from app.episodes e where e.id = r.episode_id and r.drama_id = $1`;
  await w.admin.query(spread, [story.id]);
  await w.call(`PUT /api/v1/me/dramas/${story.id}/follow`, me);
  await w.admin.query(
    "update app.marks set created_at = now() - interval '60 days' where account_id = $1",
    [me.id],
  );
  assert.equal(
    await w.count("select count(*) n from app.devices where account_id = $1", [me.id]),
    0,
  );
  /** @type {import("pg").QueryResult<{ id: string }>} */
  const truth = await w.admin.query(
    `select episode_id as id from app.releases where drama_id = $1 and released_at > now() - interval '30 days' order by released_at desc`,
    [story.id],
  );
  assert.ok(
    truth.rows.length > 30 && truth.rows.length < 40,
    `${String(truth.rows.length)} in 30 days`,
  );
  const told = items((await w.call("GET /api/v1/me/alerts", me)).body);
  assert.deepEqual(
    each("episode_id", told),
    truth.rows.map((row) => row.id),
  );
  assert.ok(told.every((row) => at(row, "count") === 1));
});

test("VD-518.10 a second account and staff without a case read no entry of my inbox", async (t) => {
  const db = await lab("bellstaff");
  t.after(() => db.close());
  const [owner, other] = [await db.person(), await db.person()];
  const add =
    "insert into app.inbox (account_id, kind, event_key, note) values ($1, 'strike', 'strike:1', 'music')";
  await db.admin(add, [owner.id]);
  const read = "select kind, note from app.inbox where account_id = $1";
  assert.equal((await db.as(owner.id, read, [owner.id])).length, 1, "the owner reads it");
  assert.deepEqual(await db.as(other.id, read, [owner.id]), []);
  for (const role of ["reviewer", "senior", "child_safety", "admin"]) {
    const staff = await db.staff(role);
    assert.deepEqual(await db.as(staff.id, read, [owner.id]), [], role);
    assert.deepEqual(await db.as(staff.id, "select 1 from app.inbox"), [], `${role}, any inbox`);
  }
  assert.deepEqual(await db.as(null, read, [owner.id]), [], "nobody signed in");
  assert.equal((await w.call(`GET /api/v1/me/inbox?account=${randomUUID()}`)).status, 401);
});
