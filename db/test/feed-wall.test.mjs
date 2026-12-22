// VD-112.07 (plan 07): six places say the same free and locked numbers before episode 1 starts.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { longer } from "./feed-member.ts";
import { force, plant, times } from "./feed-world.ts";
import { word } from "./search-titles.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("six_places", startApi, buildFeed);
after(() => app.close());

/** 1 to 60 episodes out, 5 to 40 free, and a creator who plans more, fewer, just as many or says nothing. */
const DRAMAS = times(100, (i) => {
  const [out, free] = [1 + ((i * 7) % 60), 5 + ((i * 11) % 36)];
  const planned = [null, out, out + 1, out + 40, Math.max(1, out - 2), 4][i % 6] ?? null;
  return { out, free, planned, title: `${word(900 + i).roman} ${word(500 + i).roman}` };
});
/** The sentence in its two languages, worked out here from the facts alone. @param {number} free @param {number} of */
function sentence(free, of) {
  if (of <= free) return { en: "All free", hi: "सभी एपिसोड मुफ़्त" };
  const next = free + 1;
  const [en, hi] = of === next ? [`episode ${of}`, `एपिसोड ${of}`] : [`${next} to`, `${next} से`];
  const last = of === next ? "" : ` ${of}`;
  return {
    en: `First ${free} of ${of} free, ${en}${last} locked`,
    hi: `${of} में से पहले ${free} मुफ़्त, ${hi}${last} लॉक`,
  };
}

/** Releases the hundred. Answers their ids and short links. */
async function catalogue() {
  const { s } = app;
  const ids = await plant(
    s,
    times(100, (i) => ({ channel: app.channel(i) })),
  );
  for (const [i, { out }] of DRAMAS.entries()) await longer(s, ids.slice(i, i + 1), out);
  await force(
    s,
    `update app.dramas d set free_episodes = x.free, planned_episodes = x.planned
     from unnest($1::uuid[], $2::int[], $3::int[]) x (id, free, planned) where d.id = x.id`,
    [ids, DRAMAS.map((d) => d.free), DRAMAS.map((d) => d.planned)],
  );
  await s.seed(
    "update app.dramas d set title = x.title from unnest($1::uuid[], $2::text[]) x (id, title) where d.id = x.id",
    [ids, DRAMAS.map((d) => d.title)],
  );
  const link = "insert into app.share_codes (drama_id) select $1 returning code";
  /** @type {{ code: string }[]} */
  const codes = [];
  for (const id of ids) codes.push(...(await s.seed(link, [id])));
  await app.build(1);
  return DRAMAS.map((drama, i) => ({ ...drama, id: ids[i] ?? "", code: codes[i]?.code ?? "" }));
}
/** @typedef {Awaited<ReturnType<typeof catalogue>>[number]} Drama */
/** @param {string} path @returns {Promise<any>} */
async function read(path) {
  const { status, text } = await app.call(`GET /api/v1/public/${path}`);
  assert.equal(status, 200, text);
  return JSON.parse(text);
}

/** Every card of the feed by its drama. @type {Map<string, any>} */
const cards = new Map();
/** What the grid itself shows: the free marks of its cells, all pages of it. @param {Drama} drama */
async function grid({ id, free, planned }) {
  /** @type {{ number: number, free: boolean }[]} */
  const cells = [];
  /** @type {number | null} */
  let next = 0;
  while (next !== null) {
    const page = await read(`dramas/${id}/episodes?after=${next}`);
    cells.push(...page.episodes);
    ({ next } = page);
  }
  const locked = cells.find((cell) => !cell.free);
  return {
    words: sentence(locked ? locked.number - 1 : free, Math.max(cells.length, planned ?? 0)),
  };
}
/** The wall as each place has it. @type {Record<string, (drama: Drama) => Promise<{ words: object } | undefined>>} */
const PLACES = {
  page: async ({ id }) => (await read(`dramas/${id}`)).wall,
  card: ({ id }) => Promise.resolve(cards.get(id)?.wall),
  grid,
  player: async ({ id }) => (await read(`dramas/${id}/next?after=0`)).wall,
  preview: async ({ code }) => (await read(`s/${code}`)).wall,
  search: async ({ id, title }) => {
    const { dramas } = await read(`search?q=${encodeURIComponent(title)}`);
    return dramas.find((/** @type {any} */ card) => card.id === id)?.wall;
  },
};

test("VD-112.07 page, card, grid, player, preview and search of a hundred dramas in two languages: 1,200 of 1,200 equal", async () => {
  const dramas = await catalogue();
  for (let page = 1; page <= 5; page += 1)
    for (const card of (await read(`feed?language=hi&version=1&page=${page}`)).dramas)
      cards.set(card.id, card);
  let equal = 0;
  for (const drama of dramas) {
    const words = sentence(drama.free, Math.max(drama.out, drama.planned ?? 0));
    for (const [place, wall] of Object.entries(PLACES)) {
      const said = await wall(drama);
      assert.deepEqual(said?.words, words, `${place} of ${JSON.stringify(drama)}`);
      equal += Object.keys(words).length;
    }
  }
  assert.equal(equal, 1200);
});
