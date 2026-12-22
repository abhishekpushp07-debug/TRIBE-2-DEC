// VD-111.05 (plan 07): a link, an alert, a watch position and a grant follow the episode when its number and name change.
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  ask,
  boot,
  HOUR,
  newAccount,
  newDrama,
  read,
  rowOf,
  rowsOf,
} from "../../../db/test/drama-lab.ts";
import { edgeEnv } from "../../../db/test/edge-lab.ts";

/** @typedef {import("../../../db/test/drama-lab.ts").Json} Json */
const api = await boot(await edgeEnv("cloudfront"));
const [creator, viewer] = [await newAccount(), await newAccount()];
await done("POST /me/channel", {
  who: creator,
  headers: { "idempotency-key": randomUUID() },
  body: { handle: "follows_it", name: "Follows" },
});
const drama = await newDrama(creator.id, { released: 7, drafts: 1 });
const [id, eight] = [String(drama.id), String(drama.episodes[7].id)];

/** One call that must succeed, and its answer. @param {string} line @param {import("../../../db/test/drama-lab.ts").Ask} [call] @returns {Promise<Json>} */
async function done(line, call = {}) {
  const answer = await ask(api, line.replace(" ", " /api/v1"), call);
  assert.ok(answer.ok, `${line}: ${answer.status} ${await answer.clone().text()}`);
  return read(answer);
}
/** A command of the creator on the drama. @param {string} route @param {object} body */
const command = (route, body) =>
  done(`POST /dramas/${id}/${route}`, {
    who: creator,
    headers: { "idempotency-key": randomUUID() },
    body,
  });
/** @param {object} body */
async function edit(body) {
  const { revision } = await rowOf("select revision from app.episodes where id = $1", [eight]);
  const headers = { "if-match": `"${String(revision)}"` };
  return done(`PATCH /dramas/${id}/episodes/${eight}`, { who: creator, headers, body });
}

const link = `GET /public/premieres/${eight}`;
const release_at = new Date(Date.now() + 2 * HOUR).toISOString();
/** A link to the planned episode, a grant for it, a preview its creator stopped at 0:30, and an alert about it. */
async function pointAtIt() {
  await command("episodes/schedule", { from: 8, release_at });
  await done(`PUT /creator/episodes/${eight}/premiere`, { who: creator });
  await rowsOf(
    "insert into app.grants (account_id, drama_id, episode_id, source, source_key) values ($1, $2, $3, 'promo', 'one')",
    [viewer.id, id, eight],
  );
  const { ticket } = await done("POST /viewer/ticket", { who: creator });
  const stopped = { id: randomUUID(), episode: eight, play: randomInt(2 ** 47), at: Date.now() };
  const seen = { watched: 30_000, played: 30_000, from: 0, to: 30_000, stall: 0 };
  const beacons = [{ ...stopped, ...seen, source: "other", outcome: "left" }];
  await done("POST /viewer/beacons", { ticket, body: { sent: Date.now(), beacons } });
  await rowsOf(
    "insert into app.inbox (account_id, kind, event_key, episode_id) values ($1, 'held', 'held:one', $2)",
    [creator.id, eight],
  );
  return String(ticket);
}
/** Another episode takes the old number at once: whatever points to a number would then open that one. */
async function moveIt() {
  await command("episodes/schedule", { from: 8, release_at: null });
  const moved = await edit({ number: 12, title: "The last night" });
  assert.partialDeepStrictEqual(moved, { id: eight, number: 12 });
  await command("episodes", { episodes: [{ number: 8, title: "A new eighth" }] });
  await command("episodes/schedule", { from: 12, release_at });
}
/** What the holder of the grant may see, and what his pass opens behind the wall. */
async function granted() {
  const { ranges } = await done(`GET /dramas/${id}/access`, { who: viewer });
  const { episodes } = await done(`POST /dramas/${id}/pass`, { who: viewer });
  return {
    words: ranges.map((/** @type {Json} */ r) => [r.from, r.to, r.access].join(" ")),
    opened: episodes
      .filter((/** @type {Json} */ e) => e.number > 5)
      .map((/** @type {Json} */ e) => [e.id, e.number]),
  };
}
const alerts = async () =>
  (await done("GET /me/inbox", { who: creator })).items.map(
    (/** @type {Json} */ entry) => entry.episode_id,
  );

test("VD-111.05 draft 8 becomes 12 with another name: the old link, the alert, the grant and the position still open it", async () => {
  const ticket = await pointAtIt();
  assert.partialDeepStrictEqual(await done(link), { episode_id: eight, number: 8 });
  assert.deepEqual(await alerts(), [eight]);
  await moveIt();
  assert.partialDeepStrictEqual(await done(link), { episode_id: eight, number: 12 });
  await command("episodes/release", { from: 12 });

  assert.partialDeepStrictEqual(await done(link), { episode_id: eight, number: 12, started: true });
  assert.deepEqual(await granted(), {
    words: ["1 5 free", "6 7 locked", "12 12 granted"],
    opened: [[eight, 12]],
  });
  const progress = await done(`GET /viewer/progress?drama=${id}`, { who: creator, ticket });
  const place = { id: eight, number: 12, position_ms: 30_000, finished: false };
  assert.deepEqual(progress, { episodes: [place], last: eight });
  const { items } = await done("GET /viewer/history", { who: creator, ticket });
  assert.partialDeepStrictEqual(items, [{ id: eight, number: 12, title: "The last night" }]);
  assert.deepEqual(await alerts(), [eight]);
});

test("VD-111.05 a released episode that gets another name keeps its short link", async () => {
  const page = await done(`GET /public/dramas/${id}`);
  const { share } = page.episodes.find((/** @type {Json} */ e) => e.number === 12);
  const target = { id: eight, number: 12, free: false };
  const { episode } = await done(`GET /public/s/${String(share)}`);
  assert.deepEqual(episode, { ...target, title: "The last night" });
  await edit({ title: "The very last night" });
  const again = await rowOf("select code from app.share_codes where episode_id = $1", [eight]);
  assert.equal(again.code, share);
});

test("VD-111.05 no table but the episodes' own names an episode by its number, in a column or inside a record", async () => {
  const columns = await rowsOf(
    `select c.relname || '.' || a.attname as name from pg_attribute a join pg_class c on c.oid = a.attrelid
     where c.relnamespace = 'app'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition and a.attnum > 0
       and a.attname ~ 'number|episode' and a.atttypid in ('int2'::regtype, 'int4'::regtype, 'int8'::regtype, 'int4[]'::regtype)
     order by 1`,
  );
  const [own, ...counts] = [
    "episodes.number",
    "dramas.free_episodes",
    "dramas.planned_episodes",
    "rank_inputs.episodes",
    "search_dramas.episodes",
  ];
  assert.deepEqual(
    columns.map((/** @type {Json} */ c) => c.name),
    [own, ...counts].toSorted(),
  );
  const records = await rowsOf(
    `select c.relname as name, a.attname as column from pg_attribute a join pg_class c on c.oid = a.attrelid
     where c.relnamespace = 'app'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition and a.attnum > 0
       and a.atttypid = 'jsonb'::regtype`,
  );
  assert.ok(records.length > 5);
  const numbered = `'$.** ? (@.type() == "object").keyvalue() ? (@.key like_regex "number")'`;
  const sample = `select jsonb_path_exists('{"moved": [{"to": {"number": 12}}]}', ${numbered}) as finds`;
  assert.equal((await rowOf(sample)).finds, true, "the question finds a number deep inside");
  for (const { name, column } of records) {
    const pointing = `select from app.${String(name)} where jsonb_path_exists(${String(column)}, ${numbered})`;
    assert.equal((await rowsOf(pointing)).length, 0, `${String(name)}.${String(column)}`);
  }
});
