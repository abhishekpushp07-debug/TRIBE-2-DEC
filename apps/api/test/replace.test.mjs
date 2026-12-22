// VD-220.01: a creator puts a new video in a released episode, through the real doors, and everything that viewers hung on the
// episode stays: its link, number, views, likes, comments, places and lists.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beacon, send, ticket } from "../../../db/test/beacon-lab.ts";
import { ask, built, newAccount, read, rowsOf, uuid, worker } from "../../../db/test/drama-lab.ts";
import { converted, open, site, upload } from "../../../db/test/replace-api.ts";

const { buildFeed } = await built("apps/worker/dist/src/feed/build.js");
const { fillMissing } = await built("apps/worker/dist/src/feed/search-keys.js");
const { foldCounts } = await built("apps/worker/dist/src/social/counts.js");
const { roll } = await built("apps/worker/dist/src/watch/rollup.js");
/** @typedef {import("../../../db/test/replace-api.ts").Site} Site */
/** @typedef {Awaited<ReturnType<typeof open>>} Api */

/** One transaction of the worker's social part. @param {(c: any) => Promise<any>} fn */
async function social(fn) {
  const c = await worker.connect();
  try {
    await c.query("begin");
    await c.query(
      "select set_config('try.worker_id', 'social', true), set_config('try.job_kind', 'social', true)",
    );
    const value = await fn(c);
    await c.query("commit");
    return value;
  } finally {
    c.release();
  }
}
/** Views, likes and comments counted, and the lists of the feed and the words of the search built, as the worker does it. */
async function counted() {
  await rowsOf("update app.watch_events set at = at - interval '2 minutes'");
  await rowsOf("update app.watch_rolls set done_to = now() - interval '1 hour'");
  let more = true;
  while (more) more = await roll(worker, "w-roll");
  await foldCounts(social);
  const desk = { pool: worker, worker: "w-1" };
  await fillMissing(desk);
  await buildFeed(desk, new Date());
}

/** Three viewers with a place in this drama. One has an account and a public name: likes, saves, follows, says something and
 * keeps the drama in a public playlist. @param {Site} s @param {Api} at */
async function watched({ drama, episodes }, at) {
  const member = await newAccount();
  const put = async (/** @type {string} */ line, /** @type {any} */ body = {}) => {
    const r = await ask(at, line.replace(" ", " /api/v1/"), { who: member, body });
    assert.ok(r.status < 300, `${line} ${r.status} ${await r.text()}`);
  };
  const viewers = [
    { who: member, ticket: ticket(member.id, { member: true }) },
    { ticket: ticket() },
    { ticket: ticket() },
  ];
  for (const [i, viewer] of viewers.entries()) {
    const seen = [beacon({ episode: episodes[i], to: 41_000 + i, watched: 40_000 })];
    assert.equal((await send(viewer.ticket, seen, { at })).status, 200);
  }
  await rowsOf(
    "with c as (insert into app.channels (owner_id, name) values ($1, 'Viewer') returning id) insert into app.handles (handle, channel_id) select 'v_abcdefgh', id from c",
    [member.id],
  );
  for (const id of episodes) await put(`PUT me/episodes/${id}/like`);
  for (const id of episodes.slice(0, 5))
    // the free ones
    await put(`POST episodes/${id}/comments`, { id: uuid(), text: "What a turn in the story" });
  for (const mark of ["like", "save", "follow"]) await put(`PUT me/dramas/${drama}/${mark}`);
  const list = uuid();
  await put(`PUT me/playlists/${list}`, { title: "To see again", visibility: "public" });
  await put(`PUT me/playlists/${list}/items/${drama}`);
  await counted();
  return { member, viewers };
}

/** The first column of a statement, as text. @param {string} sql @param {unknown[]} [values] @returns {Promise<string[]>} */
const texts = async (sql, values) =>
  (await rowsOf(sql, values)).map((/** @type {any} */ row) => String(Object.values(row)[0]));
/** Every public address that names this drama, one of its episodes, its channel or a list it stands in. @param {Site} s */
async function addresses({ drama, episodes, handle }) {
  const codes = await texts("select code from app.share_codes where drama_id = $1", [drama]);
  const lists = await texts("select code from app.playlists");
  const channels = await texts("select id from app.channels");
  const parts = ["", "/episodes?after=3", "/next?after=0", "/related"];
  return [
    ...parts.map((more) => `dramas/${drama}${more}`),
    ...codes.map((code) => `s/${code}`),
    ...episodes.map((episode) => `episodes/${episode}/comments`),
    ...channels.map((channel) => `channels/${channel}/playlists`),
    ...lists.map((code) => `playlists/${code}`),
    `counts?ids=${[drama, ...episodes, ...channels].join(",")}`,
    `channels/${handle}`,
    "feed?language=hi",
    "home?language=hi",
    "search?q=test",
    "suggest?q=te&language=hi",
  ];
}
/** Every public answer, and what its viewers are told of themselves. @param {Site} s
 * @param {Awaited<ReturnType<typeof watched>>} seen @param {Api} at */
async function answers(s, { member, viewers }, at) {
  const ids = [s.drama, ...s.episodes].join(",");
  const own = [
    `reactions?ids=${ids}`,
    "list",
    "follows",
    `comments?episode=${s.episodes[0] ?? ""}`,
  ];
  const asked = [
    ...(await addresses(s)).map((line) => ({ line: `public/${line}` })),
    ...own.map((line) => ({ line: `me/${line}`, who: member })),
    ...["history", `progress?drama=${s.drama}`].flatMap((line) =>
      viewers.map((viewer) => ({ line: `viewer/${line}`, ...viewer })),
    ),
  ];
  const found = [];
  for (const { line, ...as } of asked) {
    const r = await ask(at, `GET /api/v1/${line}`, as);
    assert.equal(r.status, 200, line);
    found.push(await read(r));
  }
  return found;
}
/** Every value of an answer by its path. @param {any} value @param {string} [path] @returns {[string, any][]} */
const leaves = (value, path = "") =>
  value !== null && typeof value === "object"
    ? Object.entries(value).flatMap(([key, inner]) => leaves(inner, `${path}/${key}`))
    : [[path, value]];
/** The names of the members whose value differs between two answers. @param {any} a @param {any} b */
function differences(a, b) {
  const [one, two] = [new Map(leaves(a)), new Map(leaves(b))];
  const paths = [...new Set([...one.keys(), ...two.keys()])];
  return new Set(
    paths.filter((path) => one.get(path) !== two.get(path)).map((path) => path.split("/").at(-1)),
  );
}

/** What a new video may change in a row that is already there. @type {Record<string, string[] | undefined>} */
const NEW = { episodes: ["media_id", "revision", "updated_at"], search_dramas: ["length_ms"] };
/** One digest for every table, of all its rows without what a new video may change. */
async function tables() {
  const names = await texts(
    "select relname from pg_class where relnamespace = 'app'::regnamespace and relkind in ('r', 'p') and not relispartition",
  );
  /** @type {Record<string, string | undefined>} */
  const found = {};
  for (const name of names)
    [found[name]] = await texts(
      `select md5(coalesce(string_agg(l.kept, ' ' order by l.kept), '')) from app.${name} t, lateral (select (to_jsonb(t) - $1::text[])::text as kept) l`,
      [NEW[name] ?? []],
    );
  return found;
}

/** A drama that stands in every public list, with a cover and links. */
async function shown() {
  const s = await site();
  await rowsOf(
    `with c as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
       select owner_id, id, 'cover', 1, '{x}', 'm/cover', 'ready', repeat('a', 64), repeat('d', 32), repeat('b', 64), '{"card": "card.jpg"}' from app.dramas where id = $1 returning id)
     update app.dramas set cover_id = c.id from c where dramas.id = $1`,
    [s.drama],
  );
  await rowsOf("insert into app.share_codes (drama_id) values ($1)", [s.drama]);
  return s;
}

test("VD-220.01 after twenty new videos every public answer and every count is what it was, but for address, length and pictures", async () => {
  const s = await shown();
  const first = await open();
  const seen = await watched(s, first);
  const [before, rows] = [await answers(s, seen, first), await tables()];
  assert.deepEqual(await texts("select views from app.episode_days"), ["1", "1", "1"]);
  const likes = "select n from app.target_counts where metric = 'likes' and target_id = $1";
  assert.deepEqual(await texts(likes, [s.episodes[0]]), ["1"]);

  for (let i = 0; i < 20; i++) {
    const id = await upload(s, s.episodes[i % 8] ?? "");
    assert.equal(await converted(id, 60_000 + i * 1000), "ready", `replacement ${i}`);
  }
  const changed = differences(before, await answers(s, seen, await open()));
  for (const name of ["base", "duration_ms", "poster"])
    assert.ok(changed.has(name), `${name} is new`);
  const address = ["base", "query", "expires_at"];
  for (const name of [...address, "duration_ms", "length_ms", "poster", "as_of"])
    changed.delete(name);
  assert.deepEqual([...changed], [], "and nothing else");
  const after = await tables();
  assert.deepEqual(
    Object.keys(rows)
      .filter((name) => rows[name] !== after[name])
      .toSorted(),
    ["idempotency_keys", "media_assets", "outbox_events", "replacements", "safety_verdicts"],
    "no count, mark, comment, place or list is touched",
  );
});
