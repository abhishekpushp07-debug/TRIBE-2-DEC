// VD-106, VD-107, VD-110, VD-115 (plan 07): what the database itself refuses, whatever code talks to it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { Stage, only } from "./drama.ts";

/** @typedef {import("./drama.ts").Account} Account */
/** @type {Stage} */
let s;
/** @type {Account} */
let creator;
/** @type {string} */
let channel;
before(async () => {
  s = await Stage.open("dramarules");
  creator = await s.account();
  channel = await newChannel(creator);
});
after(() => s.close());

const STATES = ["draft", "scheduled", "published", "hidden", "removed"];
const MOVES = [
  "draft>scheduled",
  "draft>published",
  "scheduled>draft",
  "scheduled>published",
  "published>hidden",
  "hidden>published",
];

/** @param {Account} who */
const newChannel = async (who) =>
  only(
    await s.as(who, "insert into app.channels (owner_id, name) values ($1, 'Test') returning id", [
      who.id,
    ]),
  ).id;
const newDrama = async (values = "'hi', '{family}', 'U', '{}', false") =>
  only(
    await s.as(
      creator,
      `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, descriptors, ai_made)
        values ($1, $2, 'T', ${values}) returning id`,
      [channel, creator.id],
    ),
  ).id;
/** @param {string} id @param {string} set */
const edit = (id, set) =>
  s.as(creator, `update app.dramas set ${set} where id = $1 returning state, revision`, [id]);
/** @param {string} id */
const seen = async (id) =>
  (await s.as(null, "select id from app.dramas where id = $1", [id])).length === 1;
/** What the platform holds is one row per reason, and one row that ends it (0036). @param {string} id @param {boolean} held */
const hold = (id, held) =>
  s.asWorker(
    held
      ? "select app.restrict('drama', $1, 'hold', 'match', 'copyright', null)"
      : "select app.lift(id, 'TEST') from app.restrictions where target_id = $1",
    [id],
  );
/** @param {string} state */
const setChannel = (state) =>
  s.asWorker("update app.channels set state = $2 where id = $1", [channel, state]);

test("a drama the platform removed stays removed for its owner, in every column", async () => {
  const id = await newDrama();
  await edit(id, "state = 'published', published_at = now()");
  await s.asWorker("update app.dramas set state = 'removed' where id = $1", [id]);
  for (const state of STATES.filter((x) => x !== "removed"))
    await assert.rejects(edit(id, `state = '${state}'`), { code: "TR002" }, state);
  await assert.rejects(edit(id, "title = 'Back'"), { code: "TR002" });
  assert.equal(await seen(id), false);
  await s.asWorker("update app.dramas set state = 'published' where id = $1", [id]);
  assert.equal(await seen(id), true, "the platform can restore it");
});

test("a suspended channel hides its dramas, and lifting it never lifts another hold", async () => {
  const [open, alone, both, late] = [
    await newDrama(),
    await newDrama(),
    await newDrama(),
    await newDrama(),
  ];
  for (const id of [open, alone, both, late])
    await edit(id, "state = 'published', published_at = now()");
  await hold(alone, true);
  await hold(both, true);
  await setChannel("suspended");
  assert.deepEqual(await Promise.all([open, alone, both, late].map(seen)), Array(4).fill(false));
  await hold(late, true);
  await hold(both, false);
  assert.equal(await seen(both), false, "a lifted hold does not lift the suspension");
  await assert.rejects(edit(open, "title = 'x'"), { code: "42501" });
  await setChannel("active");
  assert.deepEqual(await Promise.all([open, alone, both, late].map(seen)), [
    true,
    false,
    true,
    false,
  ]);
  await hold(alone, false);
  assert.equal(await seen(alone), true);
});

test("no login but the platform's can hold or suspend", async () => {
  const id = await newDrama();
  await assert.rejects(edit(id, "held = false"), { code: "42501" });
  await assert.rejects(
    s.as(creator, "update app.channels set state = 'active' where id = $1", [channel]),
    { code: "42501" },
  );
});

test("reserved and look-alike handles are refused, ordinary ones pass", async () => {
  /** @param {string} handle */
  const claim = (handle) =>
    s.as(creator, "insert into app.handles (handle, channel_id) values ($1, $2)", [
      handle,
      channel,
    ]);
  const reserved = ["admin", "tribe", "support", "official", "help", "api"];
  for (const handle of [...reserved, "tribe_help", "ravi_official", "sbi"])
    await assert.rejects(claim(handle), { constraint: "handles_reserved" }, handle);
  await claim("tribal_tales");
});

test("a drama goes out or is scheduled only with every detail set", async () => {
  const whole = "'hi', '{family}', 'UA13', '{violence}', false";
  const lacking = [
    whole.replace("'{family}'", "'{}'"),
    whole.replace("'UA13'", "null"),
    whole.replace("'{violence}'", "'{}'"),
    whole.replace("false", "null"),
  ];
  for (const values of lacking) {
    const id = await newDrama(values);
    for (const state of ["published", "scheduled"])
      await assert.rejects(
        edit(id, `state = '${state}', release_at = now()`),
        { constraint: "dramas_details_check" },
        values,
      );
  }
  const id = await newDrama(whole);
  await assert.rejects(edit(id, "state = 'scheduled'"), { constraint: "dramas_schedule_check" });
  await edit(id, "state = 'scheduled', release_at = now()");
  assert.equal(only(await edit(id, "state = 'published'")).state, "published");
});

/** Puts one row in a state no move would reach, past every trigger. @param {string} table @param {string} id @param {string} state */
async function put(table, id, state) {
  await s.seed("set session_replication_role = replica");
  await s.seed(
    `update app.${table} set state = $2, release_at = now(), published_at = case when $2 in ('published', 'hidden') then now() end where id = $1`,
    [id, state],
  );
  await s.seed("set session_replication_role = origin");
}

test("the full state table: every pair of states, for dramas and for episodes", async () => {
  const drama = await newDrama();
  const episode = only(
    await s.as(
      creator,
      "insert into app.episodes (drama_id, owner_id, number) values ($1, $2, 1) returning id",
      [drama, creator.id],
    ),
  ).id;
  await s.ready(drama);
  for (const [table, id] of Object.entries({ dramas: drama, episodes: episode }))
    for (const from of STATES)
      for (const to of STATES.filter((state) => state !== from)) {
        await put(table, id, from);
        const pair = `${from}>${to}`;
        const moved = await s
          .as(creator, `update app.${table} set state = $2 where id = $1 returning state`, [id, to])
          .then(
            () => "moved",
            (/** @type {unknown} */ error) =>
              error instanceof pg.DatabaseError ? error.code : "not refused by the database",
          );
        const refused = from === "removed" ? "TR002" : "TR005";
        assert.equal(moved, MOVES.includes(pair) ? "moved" : refused, `${table} ${pair}`);
      }
});

test("the first release time is set once and stays; every visible change raises the revision", async () => {
  const id = await newDrama();
  assert.equal(only(await edit(id, "title = 'A'")).revision, 2);
  await edit(id, "state = 'published'");
  const first = only(await s.seed("select published_at from app.dramas where id = $1", [id]));
  assert.ok(first.published_at instanceof Date);
  await edit(id, "state = 'hidden', published_at = null");
  await edit(id, "state = 'published'");
  const again = only(
    await s.seed("select published_at, revision from app.dramas where id = $1", [id]),
  );
  assert.deepEqual(again.published_at, first.published_at);
  assert.equal(again.revision, 5);
});
