// VD-115.09, VD-104, VD-109 (plan 07): each change of what the public sees leaves one event, and what left the public says why.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Studio } from "./drama-studio.ts";
import { only, outcome } from "./drama.ts";

/** @type {Studio} */
let studio;
before(async () => {
  studio = await Studio.open("changes");
});
after(() => studio.s.close());

const HIDE = "state = 'hidden'";
const SHOW = "state = 'published'";
/** @param {string} id */
const events = async (id) => {
  const count = `select count(*)::int as n from app.outbox_events where topic = 'page.changed' and subject_id = $1`;
  return only(await studio.s.seed(count, [id])).n;
};
/** Everything a guest can read of one drama. @param {string} id */
const guest = async (id) => {
  const read = `select to_jsonb(d) - 'revision' - 'updated_at' || jsonb_build_object('e', (select jsonb_agg(to_jsonb(e) - 'revision' - 'updated_at' order by e.number)
    from app.episodes e where e.drama_id = d.id and e.state = 'published' and not e.held))::text as word from app.dramas d where d.id = $1`;
  return JSON.stringify(await studio.s.as(null, read, [id]));
};
/** One statement that is taken back. @param {string} sql @param {unknown[]} values */
async function undone(sql, values) {
  const client = await studio.s.worker.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('try.worker_id', 'w-undone', true)");
    await client.query(sql, values);
  } finally {
    await client.query("rollback");
    client.release();
  }
}

test("a thousand random moves: an event exactly when a guest sees something else", async () => {
  const id = await studio.released(7);
  const { s, creator } = studio;
  await s.as(creator, "insert into app.episodes (drama_id, owner_id, number) values ($1, $2, 8)", [
    id,
    creator.id,
  ]);
  const pick = (/** @type {number} */ n) => Math.floor(Math.random() * n);
  /** @param {string} table @param {string} change @param {string} [where] */
  const hold = (table, change, where = "id = $1") =>
    s.asWorker(`update app.${table} set held = ${change} where ${where}`, [id]);
  const moves = [
    () => studio.set(id, `title = 'T${pick(3)}'`),
    () => outcome(studio.set(id, `free_episodes = ${5 + pick(2)}`)),
    () => studio.set(id, `listed = ${String(pick(2) === 0)}`),
    () => outcome(studio.set(id, pick(2) === 0 ? HIDE : SHOW)),
    () => outcome(studio.episodes(id, [1 + pick(4), 5 + pick(3)], pick(2) === 0 ? HIDE : SHOW)),
    () => studio.episodes(id, [1, 1 + pick(8)], `title = 'E${pick(3)}'`),
    () => studio.episodes(id, [8, 8], `title = 'Draft ${pick(9)}'`),
    () => hold("dramas", String(pick(3) === 0)),
    () => hold("episodes", String(pick(3) === 0), `drama_id = $1 and number = ${1 + pick(7)}`),
    () => undone("update app.dramas set title = 'Undone' || random() where id = $1", [id]),
  ];
  // Ruling 55: a later one is public while its creator hides one of the first five.
  const lapse = `select from app.dramas d where id = $1 and state = 'published' and not held
    and exists (select from app.episodes where drama_id = d.id and number > 5 and state = 'published' and not held)
    and exists (select from app.episodes where drama_id = d.id and number <= 5 and state = 'hidden')`;
  let [seen, wrong, changed, lapses] = [await guest(id), 0, 0, 0];
  let count = await events(id);
  for (let i = 0; i < 1000; i += 1) {
    await moves[pick(moves.length)]?.();
    const [now, total] = [await guest(id), await events(id)];
    if (now !== seen) changed += 1;
    lapses += (await s.seed(lapse, [id])).length;
    if (total - count !== Number(now !== seen)) wrong += 1;
    [seen, count] = [now, total];
  }
  assert.equal(lapses, 0, `${lapses} of 1000 moves left a later one up without the first five`);
  assert.equal(wrong, 0, `${wrong} of 1000 moves without the right event`);
  assert.ok(changed > 40, `${changed} changes`);
});

test("VD-115.07 a range is one event; a private drama writes none; the channel has its own", async () => {
  const id = await studio.released(25);
  const before = await events(id);
  await studio.episodes(id, [6, 25], HIDE);
  assert.equal(await events(id), before + 1);
  const draft = await studio.slots(3);
  await studio.set(draft, "title = 'Quiet'");
  await studio.episodes(draft, [1, 3], SHOW);
  assert.equal(await events(draft), 0);
  const { s, creator, channel } = studio;
  const own = await events(channel);
  await s.as(creator, "update app.channels set name = 'New name' where id = $1", [channel]);
  await s.as(creator, "insert into app.handles (handle, channel_id) values ('brandnew', $1)", [
    channel,
  ]);
  assert.equal(await events(channel), own + 2);
  const line = `select payload->>'channel' as word, payload->>'kind' as code from app.outbox_events where topic = 'page.changed' and subject_id = $1 limit 1`;
  const { word, code } = only(await s.seed(line, [id]));
  assert.deepEqual([word, code], [channel, "drama"]);
});

test("a new file behind a public episode is a change too", async () => {
  const id = await studio.released(1);
  const before = await events(id);
  await studio.s.asWorker(
    "update app.media_assets set package = repeat('c', 32) where drama_id = $1",
    [id],
  );
  assert.equal(await events(id), before + 1);
});

/** Why a drama or an episode is away, as a guest may read it. @param {string} id */
const reason = async (id) =>
  (await studio.s.as(null, "select reason as word from app.departures where id = $1", [id]))[0]
    ?.word;

test("rulings 20 and 43: what left the public carries one plain reason, and only while it is away", async () => {
  const id = await studio.released(5);
  /** @param {string} change */
  const platform = (change) =>
    studio.s.asWorker(`update app.dramas set ${change} where id = $1`, [id]);
  assert.equal(await reason(id), undefined);
  const steps = [
    { run: () => studio.set(id, HIDE), word: "unavailable" },
    { run: () => platform("held = true"), word: "unavailable" },
    { run: () => platform("held = false"), word: "unavailable" },
    { run: () => studio.set(id, SHOW), word: undefined },
    { run: () => platform("held = true"), word: "unavailable" },
    { run: () => platform("state = 'removed'"), word: "rules" },
    { run: () => platform("by_law = true"), word: "legal" },
    { run: () => platform("state = 'published', by_law = false"), word: "unavailable" },
    { run: () => platform("held = false"), word: undefined },
  ];
  for (const { run, word } of steps) {
    await run();
    assert.equal(await reason(id), word);
  }
});

test("ruling 43: an episode follows the same rule as its drama; a suspended channel's dramas say the rules", async () => {
  const { s } = studio;
  const id = await studio.released(5);
  const third = "select id from app.episodes where drama_id = $1 and number = 3";
  const episode = only(await s.seed(third, [id])).id;
  await studio.episodes(id, [3, 3], HIDE);
  assert.equal(await reason(episode), "unavailable");
  await studio.episodes(id, [3, 3], SHOW);
  assert.equal(await reason(episode), undefined);
  await s.asWorker("update app.episodes set state = 'removed' where id = $1", [episode]);
  assert.equal(await reason(episode), "rules");
  const other = await Studio.of(s);
  const [shut, never] = [await other.released(1), await other.drama()];
  await s.asWorker("update app.channels set state = 'suspended' where id = $1", [other.channel]);
  assert.equal(await reason(shut), "rules");
  assert.equal(await reason(never), undefined, "a drama that never went out left nothing");
  await s.asWorker("update app.channels set state = 'active' where id = $1", [other.channel]);
  assert.equal(await reason(shut), undefined);
});

test("VD-104.06 what nobody ever saw leaves no reason; what was seen does, also while its drama is away", async () => {
  const { s } = studio;
  /** @param {string} drama @param {number} number */
  const episode = async (drama, number) =>
    only(
      await s.seed("select id from app.episodes where drama_id = $1 and number = $2", [
        drama,
        number,
      ]),
    ).id;
  const [held, inside] = [await studio.slots(1), await studio.slots(1)];
  await s.asWorker("update app.dramas set held = true where id = $1", [held]);
  await studio.set(held, SHOW);
  assert.equal(await reason(held), undefined, "released by its creator while it was held");
  for (const move of [SHOW, HIDE]) await studio.episodes(inside, [1, 1], move);
  assert.equal(await reason(await episode(inside, 1)), undefined, "out inside a draft only");
  const id = await studio.slots(3);
  await studio.episodes(id, [1, 2], SHOW);
  await studio.set(id, SHOW);
  await studio.set(id, HIDE);
  await studio.episodes(id, [2, 2], HIDE);
  for (const move of [SHOW, HIDE]) await studio.episodes(id, [3, 3], move);
  await studio.set(id, SHOW);
  assert.equal(await reason(await episode(id, 2)), "unavailable");
  assert.equal(await reason(await episode(id, 3)), undefined, "out while the drama was away");
});

test("ruling 54: a channel that leaves the public says why, and its dramas with it", async () => {
  const other = await Studio.of(studio.s);
  const id = await other.released(1);
  /** @param {string} state */
  const channel = async (state) => {
    const change = "update app.channels set state = $2 where id = $1";
    await studio.s.asWorker(change, [other.channel, state]);
    return [await reason(other.channel), await reason(id)];
  };
  assert.deepEqual(await channel("closed"), ["creator", "creator"]);
  assert.deepEqual(await channel("active"), [undefined, undefined]);
  assert.deepEqual(await channel("suspended"), ["rules", "rules"]);
  assert.deepEqual(await channel("closed"), ["rules", "rules"], "the first cause stays");
  const never = (await Studio.of(studio.s)).channel;
  await studio.s.seed("update app.channels set state = 'closed' where id = $1", [never]);
  await studio.s.seed("delete from app.departures where id = $1", [never]);
  const handle =
    "insert into app.handles (handle, channel_id) values ('gone_one', $1), ('never_one', $2)";
  await studio.s.seed(handle, [other.channel, never]);
  const known = await studio.s.as(null, "select handle from app.handles where handle like '%_one'");
  assert.deepEqual(
    known.map((row) => row.handle),
    ["gone_one"],
    "a guest finds only what was public",
  );
});

test("no login writes an event line or a reason by itself", async () => {
  const id = await studio.released(1);
  const { s, creator } = studio;
  const write = "insert into app.departures (id, drama_id, reason) values ($1, $1, 'legal')";
  await assert.rejects(s.as(creator, write, [id]), { code: "42501" });
  await assert.rejects(s.asWorker(write, [id]), { code: "42501" });
  await assert.rejects(s.as(creator, "update app.dramas set by_law = true where id = $1", [id]), {
    code: "42501",
  });
});

test("the next release is the nearest one still ahead, and names no missed one", async () => {
  const id = await studio.released(5);
  const next = async () => {
    const read = "select round(extract(epoch from app.next_release($1) - now()))::int as n";
    return only(await studio.s.as(null, read, [id])).n;
  };
  assert.equal(await next(), null);
  await studio.s.seed(
    `insert into app.episodes (drama_id, owner_id, number, state, release_at)
     select $1, $2, n, 'scheduled', now() + (n - 7) * interval '1 hour' from generate_series(6, 9) n`,
    [id, studio.creator.id],
  );
  assert.equal(await next(), 0, "due this moment");
  await studio.s.seed(
    "update app.episodes set release_at = now() - interval '1 minute' where drama_id = $1 and number = 7",
    [id],
  );
  assert.equal(await next(), 3600);
});
