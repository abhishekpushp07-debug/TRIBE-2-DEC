// VD-302: the address of a free episode. It is one text for everybody, lives two to three days, opens one package, and is never
// in a shared answer about a UA16 drama.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, HOUR, ask, boot, built, uuid, worker } from "../../../db/test/drama-lab.ts";
import { SUPPLIERS } from "../../../db/test/edge-lab.ts";
import {
  FIVE,
  freeSite,
  holderOf,
  onShow,
  page,
  phone,
  playing,
  plays,
  raw,
} from "../../../db/test/free-lab.ts";

/** @typedef {import("../../../db/test/free-lab.ts").Drama} Drama */
/** @typedef {import("../../../db/test/free-lab.ts").Play} Play */

const { openPlay, freePlay } = await built("apps/api/dist/src/drama/playback/play.js");
const { buildFeed } = await built("apps/worker/dist/src/feed/build.js");
const sites = await Promise.all(SUPPLIERS.map((supplier) => freeSite(supplier)));

/** The tag of the page and the address of its first episode, as `count` askers of each process get them. @param {string[]} urls @param {string} path @param {number} count */
const asked = (urls, path, count) =>
  Promise.all(
    urls.flatMap((url) =>
      Array.from({ length: count }, async () => {
        const answer = await fetch(url + path);
        const { play } = JSON.parse(await answer.text()).episodes[0];
        return { tag: answer.headers.get("etag"), address: JSON.stringify(play) };
      }),
    ),
  );
test("VD-302.03 three API processes give one address for a free episode in 100 asks each, and their drama pages carry one ETag", async () => {
  const { id } = await onShow();
  const day = () => Math.floor(Date.now() / DAY);
  for (const { env } of sites) {
    const three = await Promise.all([1, 2, 3].map(() => boot(env)));
    const askAll = () =>
      asked(
        three.map((api) => api.url),
        `/api/v1/public/dramas/${id}`,
        100,
      );
    const from = day();
    let answers = await askAll();
    if (day() !== from) answers = await askAll(); // the day of the signatures ended in the middle
    assert.equal(answers.length, 300);
    const [first] = answers;
    assert.match(String(first?.tag), /^".+"$/u);
    assert.match(String(first?.address), /"base":"http/u);
    for (const answer of answers) assert.deepEqual(answer, first);
  }
});

test("VD-302.04 at 100 moments of a day a free address has 48 to 72 hours left", (t) => {
  const midnight = Date.UTC(2026, 11, 22);
  t.mock.timers.enable({ apis: ["Date"], now: midnight });
  for (const { env } of sites) {
    openPlay(env);
    const lives = Array.from({ length: 100 }, (_, i) => {
      t.mock.timers.setTime(midnight + Math.floor((i * (DAY - 1000)) / 99)); // from 0:00:00 to 23:59:59
      return (Date.parse(freePlay(uuid(), "a".repeat(32), "U").expires_at) - Date.now()) / HOUR;
    });
    assert.ok(Math.min(...lives) >= 48, `shortest ${Math.min(...lives)}`);
    assert.ok(Math.max(...lives) <= 72, `longest ${Math.max(...lives)}`);
  }
});

test("VD-302.04 a page kept 1, 12, 23 or 25 hours plays 5 of 5, and one refresh is enough at 25 hours and after the end", async (t) => {
  const drama = await onShow();
  for (const { env, api } of sites) {
    const { episodes: kept } = await page(api, `dramas/${drama.id}`);
    openPlay(env);
    const from = Date.now();
    t.mock.timers.enable({ apis: ["Date"], now: from });
    for (const [hours, left] of /** @type {const} */ ([
      [1, FIVE],
      [12, FIVE],
      [23, FIVE],
      [25, FIVE],
      [73, []],
    ])) {
      t.mock.timers.setTime(from + hours * HOUR);
      assert.deepEqual(await playing(drama, kept.slice(0, 5)), left, `${hours} h`);
      const again = drama.episodes.slice(0, 5).map(({ number, package: pack }) => ({
        number,
        play: freePlay(drama.id, pack, "U"),
      }));
      assert.deepEqual(await playing(drama, again), FIVE, `${hours} h, refreshed`);
    }
    t.mock.timers.reset();
  }
});

/** Every file of a drama's packages but one package's. @param {Drama} drama @param {string} but */
const filesOf = ({ id, episodes }, but) =>
  episodes
    .filter((e) => e.package !== but)
    .flatMap((e) => ["master.m3u8", "360/000.m4s"].map((file) => `/p/${id}/${e.package}/${file}`));
const UP = ["../", "%2e%2e/", "..%2f", "%2E%2E%2F", "%252e%252e/", "..\\", "..%5c", "x/../../"];
/** Other ways to write the path of a free file. @param {string} own the folder that is open */
const written = (own) => [
  `${own}/master.m3u8`,
  `/${own}master.m3u8`,
  `${own}./master.m3u8`,
  `${own}360/../master.m3u8`,
  `${own}%6daster.m3u8`,
  `${own}master.m3u8%00`,
  `${own}master.m3u8/`,
  `${own}master.m3u8;v=1`,
  `${own.toUpperCase()}master.m3u8`,
  `${own.slice(0, -2)}/master.m3u8`,
  `${own.slice(0, -1)}x/master.m3u8`,
  `${own.replace("/p/", "/P/")}master.m3u8`,
  `${own.replace("/p/", "/p/x/")}master.m3u8`,
];
/** A path below the edge with the proof that goes behind it. @param {string} path @param {string} query */
const proven = (path, query) => (query === "" ? path : `${path}?${query}`);
/**
 * What somebody tries who holds the address of one free episode of drama A.
 * @param {[Drama, ...Drama[]]} dramas A and the others @param {Play} play @param {string} pack
 */
function tries([a, ...others], { base, query }, pack) {
  const { pathname } = new URL(base);
  const [head = ""] = pathname.split("/p/"); // Bunny signs in front of the path
  const own = pathname.slice(head.length);
  const folder = `/p/${a.id}`;
  const paths = [a, ...others].flatMap((drama) => filesOf(drama, pack));
  paths.push("/", "/p", "/p/", folder, `${folder}/`, `${folder}/master.m3u8`, `${folder}/${pack}`);
  paths.push("/edge/blocked.json", `${own}../../../edge/blocked.json`);
  paths.push(...UP.map((step) => `${own}${step}${String(a.episodes[5]?.package)}/master.m3u8`));
  paths.push(...written(own));
  return paths.map((path) => proven(head + path, query));
}
/** The right path of a free file, `count` times with another character of its signature changed. @param {Play} play @param {number} count */
function forged({ base, query }, count) {
  const path = new URL(base).pathname;
  const signed = query === "" ? path : query;
  const from = signed.search(/(?:Signature=|HS256-)/u) + 10;
  return Array.from({ length: count }, (_, i) => {
    const [at, letter] = [from + (i % 30), "ABCDEFGHIJKL".charAt(Math.floor(i / 30))];
    const other = signed[at] === letter ? "z" : letter;
    const text = [signed.slice(0, at), other, signed.slice(at + 1)].join("");
    return query === "" ? `${text}master.m3u8` : proven(`${path}master.m3u8`, text);
  });
}
test("VD-302.06 1,000 tries with free addresses on episodes 6 to 40, other dramas, folders and changed paths: all 403, 0 bytes", async () => {
  const a = await onShow({ released: 40 });
  const others = [await onShow(), await onShow()];
  for (const { env, api } of sites) {
    const free = (await page(api, `dramas/${a.id}`)).episodes.slice(0, 5);
    assert.deepEqual(await playing(a, free), FIVE);
    const all = free.flatMap(({ play, number }) => {
      assert.ok(play);
      return tries([a, ...others], play, String(a.episodes[number - 1]?.package));
    });
    const [first] = free;
    assert.ok(first?.play);
    all.push(...forged(first.play, 1000 - all.length));
    assert.equal(new Set(all).size, 1000);
    const wrong = [];
    for (const [i, path] of all.entries()) {
      const { status, bytes } = await raw(String(env.EDGE_BASE_URL), path);
      const shown = path.slice(path.indexOf("/p/")).split("?")[0]; // the proof itself is never printed
      if (status !== 403 || bytes > 0) wrong.push({ try: i, path: shown, status, bytes });
    }
    assert.deepEqual(wrong, []);
  }
});

/** The four shared answers that name a drama: page, next cards, feed card, share answer. @param {{ url: string }} api @param {Drama} drama @param {string} list */
async function shared(api, { id }, list) {
  const { share } = await page(api, `dramas/${id}`);
  return [`dramas/${id}`, `dramas/${id}/next`, `feed?language=hi&list=${list}`, `s/${share}`];
}
test("VD-302.08 page, next cards, feed card and share answer of a UA16 drama: the age step, no signature, no video package, the same for guest, holder and a phone after the step", async () => {
  const drama = await onShow({ rating: "UA16", released: 7 });
  await buildFeed({ pool: worker, worker: "w-1" }, new Date());
  const holder = await holderOf(drama.id);
  const secret = ["Signature=", "Policy=", "bcdn_token", "master.m3u8", drama.trailer];
  secret.push(...drama.episodes.map((e) => e.package));
  for (const { api, env } of sites) {
    const { ticket } = await phone(api, true);
    for (const path of await shared(api, drama, "ua16")) {
      const [text = "", ...more] = await Promise.all(
        [{}, { who: holder }, { ticket }].map(async (who) =>
          (await ask(api, `GET /api/v1/public/${path}`, who)).text(),
        ),
      );
      assert.deepEqual(more, [text, text], path);
      assert.deepEqual(
        secret.filter((word) => text.includes(word)),
        [],
        path,
      );
      const said = await page(api, path);
      const card = "dramas" in said ? said.dramas.find(({ id }) => id === drama.id) : said;
      assert.equal(card?.age_step, true, path);
    }
    // The one name in the bytes is the cover's, beside the age step: a folder of pictures, which opens no file of a video.
    const edge = String(env.EDGE_BASE_URL);
    const { cover } = await page(api, `dramas/${drama.id}`);
    assert.equal(cover.play.base, `${edge}/c/${drama.id}/${drama.cover}/`);
    const tried = await raw(edge, `/p/${drama.id}/${drama.cover}/master.m3u8`);
    assert.deepEqual(tried, { status: 403, bytes: 0 });
  }
});

test("VD-302.08 a U and a UA13 drama beside it: 5 addresses on the page and in the next cards, one on the feed card, and no age step", async () => {
  const dramas = [await onShow({ released: 7 }), await onShow({ released: 7, rating: "UA13" })];
  await buildFeed({ pool: worker, worker: "w-1" }, new Date(Date.now() + HOUR));
  for (const { api } of sites)
    for (const drama of dramas) {
      const [open, next, feed, share] = await shared(api, drama, "fresh");
      for (const path of [open, next]) {
        const { age_step, episodes } = await page(api, String(path));
        const played = await playing(drama, episodes.slice(0, 5));
        assert.deepEqual([age_step, played], [false, FIVE], path);
      }
      const card = (await page(api, String(feed))).dramas.find(({ id }) => id === drama.id);
      assert.equal(card?.age_step, false);
      assert.equal(await plays(card.episode.play, drama.episodes[0]?.package), true);
      assert.equal((await page(api, String(share))).age_step, false);
    }
});
