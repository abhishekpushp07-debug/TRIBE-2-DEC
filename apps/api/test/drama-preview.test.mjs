// VD-120.04 (plan 07): the page behind a sent link, as the readers of WhatsApp, Telegram, Facebook, X and Google take it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { creator, openApi, released } from "../../../db/test/drama-api.ts";
import { MANIFEST, READERS, SHARED, newCover, told } from "../../../db/test/link-page.ts";
import { startApi } from "../dist/test/harness.js";

const EDGE = "https://edge.example";
let api = "";
const { s, call, close } = await openApi("preview", async (env) => {
  const edge = {
    EDGE_SUPPLIER: "bunny",
    EDGE_BASE_URL: EDGE,
    EDGE_SIGNING_KEY: "a-zone-key-for-tests",
  };
  const started = await startApi({ ...env, ...edge });
  api = started.url;
  return started;
});
after(close);
const { account: as } = await creator(s, call);

/** @param {string} code @param {string} [reader] */
async function open(code, reader = "Mozilla/5.0") {
  const headers = { "user-agent": reader };
  const answer = await fetch(`${api}/api/v1/public/preview/${code}`, { headers });
  return { status: answer.status, headers: answer.headers, text: await answer.text() };
}
/** @typedef {{ title: string, synopsis: string, language: string, episode: string }} Words */
/** A drama with its first episodes out, and the codes of it and of its episodes. @param {number} count @param {Words} words */
async function drama(count, { title, synopsis, language, episode }) {
  const { id } = await released(s, call, [as, count]);
  await s.seed("update app.dramas set title = $2, synopsis = $3, language = $4 where id = $1", [
    id,
    title,
    synopsis,
    language,
  ]);
  await s.seed("update app.episodes set title = $2 where drama_id = $1", [id, episode]);
  const codes = await s.seed(
    `select c.code from app.share_codes c left join app.episodes e on e.id = c.episode_id
     where c.drama_id = $1 order by e.number nulls first`,
    [id],
  );
  return { id, codes: codes.map((row) => row.code) };
}

/** The page that all five get, byte for byte the same. @param {string} code */
async function readByAll(code) {
  const answers = await Promise.all(READERS.map((reader) => open(code, reader)));
  const pages = new Set(answers.map((answer) => answer.text));
  assert.deepEqual([answers.length, pages.size], [5, 1]);
  for (const { status, headers } of answers) {
    assert.deepEqual([status, headers.get("content-type")], [200, "text/html; charset=utf-8"]);
    assert.match(headers.get("cache-control") ?? "", /^public, max-age=10, s-maxage=30,/u);
  }
  return [...pages].join("");
}
const HINDI = { title: "रंग", synopsis: "एक घर,\nदो बहनें", language: "hi", episode: "" };
const ENGLISH = { title: "Colour", synopsis: "One house", language: "en", episode: "The door" };
/** What the page of the drama (0), of a free episode and of a locked one says, by its place among the codes. */
const SAID = /** @type {const} */ ([
  [HINDI, 0, "रंग", "पहले 5 एपिसोड मुफ़्त हैं · एक घर, दो बहनें"],
  [HINDI, 2, "रंग · एपिसोड 2", "पहले 5 एपिसोड मुफ़्त हैं · एक घर, दो बहनें"],
  [HINDI, 7, "रंग · एपिसोड 7", "एपिसोड 7 बंद है, 1 से 5 मुफ़्त हैं · एक घर, दो बहनें"],
  [ENGLISH, 0, "Colour", "The first 5 episodes are free · One house"],
  [ENGLISH, 2, "Colour · Episode 2: The door", "The first 5 episodes are free · One house"],
  [ENGLISH, 7, "Colour · Episode 7: The door", "Episode 7 is locked, 1 to 5 are free · One house"],
]);

test("VD-120.04 five link readers get title, episode number, text in the drama's language and the wide and the tall cover, the same bytes for each", async () => {
  for (const [words, place, title, text] of SAID) {
    const { id, codes } = await drama(7, words);
    const cover = EDGE + (await newCover(s, id, SHARED));
    const page = await readByAll(codes[place] ?? "");
    assert.ok(Buffer.byteLength(page) < 10_000, "a cover may weigh the rest of the 300 KB");
    assert.ok(page.includes(`<html lang="${words.language}">`));
    assert.deepEqual([told(page, "og:title"), told(page, "og:description")], [[title], [text]]);
    assert.deepEqual(told(page, "description"), [text]);
    assert.deepEqual(told(page, "og:image"), [`${cover}wide.jpg`, `${cover}tall.jpg`]);
    assert.deepEqual(told(page, "og:image:width"), ["1200", "1080"]);
    assert.deepEqual(told(page, "og:image:height"), ["630", "1920"]);
    assert.deepEqual(told(page, "twitter:card"), ["summary_large_image"]);
    assert.equal(page.includes("/p/"), false, "no address of a video");
  }
});

/** The page once it says this under a name; a change reaches the API within seconds. @param {string} code */
const later = (code) => async (/** @type {string} */ name, /** @type {string[]} */ words) => {
  const end = performance.now() + 5000;
  for (;;) {
    const { text } = await open(code);
    if (told(text, name).join("|") === words.join("|")) return text;
    assert.ok(performance.now() < end, `${name}: ${told(text, name).join("|")}`);
    await new Promise((done) => setTimeout(done, 100));
  }
};

test("a cover without pictures for links gives its largest size, a UA16 drama none, and a drama that is not listed asks to stay out of a search", async () => {
  const { id, codes } = await drama(1, { ...ENGLISH, synopsis: "", language: "ta" });
  const until = later(codes[0] ?? "");
  const bare = await until("og:description", ["The first 5 episodes are free"]);
  assert.deepEqual([told(bare, "og:image"), told(bare, "twitter:card")], [[], ["summary"]]);
  assert.deepEqual(told(bare, "robots"), ["max-image-preview:large"]);
  const cover = await newCover(s, id, MANIFEST);
  await s.seed("update app.dramas set listed = false, free_episodes = 500 where id = $1", [id]);
  const whole = await until("og:description", ["All episodes are free"]);
  assert.deepEqual(told(whole, "og:image"), [`${EDGE}${cover}1080.jpg`]);
  assert.deepEqual(told(whole, "og:image:height"), ["1920"]);
  assert.deepEqual(told(whole, "robots"), ["noindex"]);
  await s.seed("update app.dramas set rating = 'UA16', descriptors = '{sex}' where id = $1", [id]);
  assert.deepEqual(told(await until("og:image", []), "og:title"), ["Colour"]);
});
