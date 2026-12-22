// VD-402.02 and VD-402.08 (plan 07): what a card costs: nothing at our server for its first play, and few bytes on the way.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { gzipSync } from "node:zlib";
import { cardsIn, openCards } from "./card-lab.ts";
import { caller } from "./drama-api.ts";
import { SUPPLIERS, edgeEnv, get, openDouble, store } from "./edge-lab.ts";
import { force, plant, times } from "./feed-world.ts";

/** One API for each supplier of the video, with every call in its log. */
const settings = await Promise.all(SUPPLIERS.map(edgeEnv));
for (const env of settings) await openDouble(env);
const { app, apis } = await openCards(
  "card_play",
  ...settings.map((env) => ({ ...env, LOG_SAMPLE: "1" })),
);
after(() => app.close());
const sites = SUPPLIERS.map((supplier, i) => ({ supplier, api: apis[i] }));

const WORDS = {
  hi: "दिल रिश्ता बदला ससुराल राज़ वापसी करोड़पति दुल्हन अधूरा वादा कसम परछाई मोहब्बत तूफ़ान इंसाफ़ आख़िरी सौदा ख़ामोश मंज़िल दरवाज़ा",
  ta: "இதயம் உறவு பழி மாமியார் ரகசியம் திரும்ப கோடீஸ்வரன் மணமகள் முடிவில்லா வாக்கு சத்தியம் நிழல் காதல் புயல் நீதி கடைசி ஒப்பந்தம் மௌனம் பயணம் கதவு",
};
const GENRES = ["romance", "family", "revenge", "thriller", "crime"];
/** 1,000 dramas in a language, with everything a card can name. @param {"hi" | "ta"} language */
async function catalogue(language) {
  const words = WORDS[language].split(" ");
  const word = (/** @type {number} */ n) => words[n % 20] ?? "";
  const ids = await plant(
    app.s,
    times(1000, (i) => ({
      channel: app.channel(i),
      language,
      genres: [GENRES[i % 5] ?? "", GENRES[(i + 2) % 5] ?? ""],
      minutes: 60 + i,
    })),
  );
  const titles = ids.map((_, i) =>
    [word(i), "का", word(i * 7 + 3), word(Math.floor(i / 20)), `${1 + (i % 9)}`].join(" "),
  );
  await force(
    app.s,
    `update app.dramas d set title = x.title, planned_episodes = 40 + x.n % 60, descriptors = '{themes,violence}'
     from unnest($1::uuid[], $2::text[]) with ordinality x (id, title, n) where d.id = x.id`,
    [ids, titles],
  );
}

before(async () => {
  await catalogue("hi");
  await catalogue("ta");
  await force(
    app.s,
    `update app.media_assets set manifest = case kind when 'cover' then '{"v":1,"width":1080,"height":1440,"sizes":[240,480,720]}'
       else '{"v":1,"card":"card.jpg","captions":["hi","en"],"sounds":["ta","te"]}' end::jsonb`,
  );
  await force(
    app.s,
    "update app.channels set name = 'Rang Manch Studio ' || (row_number / 7) from (select id, row_number() over (order by id) from app.channels) n where n.id = channels.id",
  );
  await app.build(0);
});

/** The first file that a playlist names. @param {string} text */
const first = (text) => text.split("\n").find((line) => line !== "" && !line.startsWith("#")) ?? "";

test("VD-402.02 twenty dramas play from their cards at both suppliers: playlist and first segment are there, and our server hears nothing", async () => {
  const names = await app.s.seed(
    "select e.drama_id as id, m.package as word from app.episodes e join app.media_assets m on m.id = e.media_id",
  );
  const packages = new Map(names.map(({ id, word }) => [id, String(word)]));
  for (const { supplier, api } of sites) {
    assert.ok(api);
    const page = await caller(api.url)("GET /api/v1/public/feed?language=hi");
    const cards = cardsIn(page.text);
    assert.equal(cards.length, 20);
    for (const { id } of cards) {
      const folder = `p/${id}/${packages.get(id) ?? ""}`;
      await store.putJson(`${folder}/master.m3u8`, "#EXTM3U\n\n360/index.m3u8\n");
      await store.putJson(`${folder}/360/index.m3u8`, "#EXTM3U\n#EXTINF:4,\n000.m4s\n");
      await store.putJson(`${folder}/360/000.m4s`, `the picture of ${id}`);
    }
    const calls = () => api.logs.filter((line) => line.includes('"msg":"request"')).length;
    const before = calls();
    assert.ok(before >= 1, "each call is in the log");
    for (const { id, episode } of cards) {
      const play = episode?.play;
      assert.ok(play);
      const playlist = await get(play, play.file);
      assert.equal(playlist.status, 200, supplier);
      const rung = first(playlist.text);
      const inner = await get(play, rung);
      const segment = await get(play, rung.replace("index.m3u8", first(inner.text)));
      assert.deepEqual([inner.status, segment.status], [200, 200], supplier);
      assert.equal(segment.text, `the picture of ${id}`);
    }
    assert.equal(calls(), before, "no call to the API");
  }
});

test("VD-402.08 100 full pages with signed addresses are under 25 KB each when sent, and 25 pages of scrolling under 600 KB", async (t) => {
  const paths = ["hi", "ta"].flatMap((language) =>
    times(50, (i) => `GET /api/v1/public/feed?language=${language}&version=1&page=${i + 1}`),
  );
  for (const { supplier, api } of sites) {
    assert.ok(api);
    const pages = [];
    for (const path of paths) pages.push(await caller(api.url)(path));
    for (const { status, text } of pages) {
      assert.equal(status, 200, text);
      const cards = cardsIn(text);
      assert.equal(cards.length, 20);
      assert.ok(cards.every(({ episode, cover }) => episode?.play && cover?.play));
    }
    const sizes = pages.map(({ text }) => gzipSync(text).length);
    const scroll = sizes.slice(0, 25).reduce((sum, size) => sum + size, 0);
    const plain = Math.max(...pages.map(({ text }) => Buffer.byteLength(text)));
    t.diagnostic(
      `${supplier}: the largest page is ${Math.max(...sizes)} bytes sent, ${plain} before; 25 pages ${scroll} bytes`,
    );
    assert.ok(Math.max(...sizes) < 25_000);
    assert.ok(scroll < 600_000);
  }
});
