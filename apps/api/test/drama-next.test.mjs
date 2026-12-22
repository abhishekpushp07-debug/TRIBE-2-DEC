// VD-312 and VD-302: the next five cards after an episode, the same bytes for everyone.
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { test } from "node:test";
import { creator, viewer, dramaA, sites, granted } from "../../../db/test/play-lab.ts";
import { openLine } from "../../../db/test/cut-lab.ts";
import { get } from "../../../db/test/edge-lab.ts";
import {
  admin,
  ask,
  boot,
  inLines,
  links,
  newDrama,
  read,
  wait,
} from "../../../db/test/drama-lab.ts";

const { api, env } = sites.cloudfront;
/** @type {(drama: string, after?: unknown, more?: any) => Promise<Response>} */
const next = (drama, after = 0, { at = api, ...more } = {}) =>
  ask(at, `GET /api/v1/public/dramas/${drama}/next?after=${String(after)}`, more);

/** @type {(drama: string, after?: unknown) => Promise<number[]>} */
const numbers = async (drama, after = 0) => {
  const r = await next(drama, after);
  assert.equal(r.status, 200, await r.clone().text());
  return (await read(r)).episodes.map((/** @type {any} */ e) => e.number);
};

test("the next five after episode 3 of 40: addresses on 4 and 5 only, and nothing of the locked ones but their card", async () => {
  const forty = await newDrama(creator.id, { released: 40 });
  const r = await next(forty.id, 3);
  assert.equal(r.status, 200);
  assert.match(String(r.headers.get("cache-control")), /^public, max-age=\d+, s-maxage=\d+/u);
  const text = await r.text();
  const { episodes, ...drama } = JSON.parse(text);
  assert.deepEqual(drama, { completed: false, age_step: false });
  assert.deepEqual(
    episodes.map((/** @type {any} */ e) => [e.number, e.free, "play" in e]),
    [
      [4, true, true],
      [5, true, true],
      [6, false, false],
      [7, false, false],
      [8, false, false],
    ],
  );
  assert.equal(
    Object.keys(episodes[2]).sort().join(" "),
    "captions duration_ms free id number poster sealed season sizes sound title",
  );
  assert.equal(episodes[2].poster, null);
  for (const e of forty.episodes.slice(5)) assert.ok(!text.includes(e.package), String(e.number));
  assert.ok(!text.includes(creator.id), "no owner");
});

test("the next card is right at every edge of a drama", async () => {
  const drama = await newDrama(creator.id, { released: 14, drafts: 2 });
  /** @type {(n: number, change: string) => Promise<unknown>} */
  const set = (n, change) =>
    admin.query(`update app.episodes set ${change} where drama_id = $1 and number = $2`, [
      drama.id,
      n,
    ]);
  await set(5, "season = 2");
  await set(7, "held = true");
  await set(9, "state = 'removed'");
  await set(11, "state = 'hidden'");
  await set(15, "state = 'scheduled', release_at = now() + interval '1 hour'");
  /** @type {[string, number, number | undefined][]} */
  const cases = [
    ["middle", 2, 3],
    ["last of a season", 4, 5],
    ["held", 6, 8],
    ["removed", 8, 10],
    ["hidden", 10, 12],
    ["locked", 12, 13],
    ["scheduled, and last of the drama", 14, undefined],
  ];
  for (const [name, after, want] of cases)
    assert.equal((await numbers(drama.id, after))[0], want, name);
  assert.deepEqual(await numbers(drama.id, 5), [6, 8, 10, 12, 13]);
  await set(15, "state = 'published', published_at = now()");
  await admin.query("update app.dramas set completed = true where id = $1", [drama.id]);
  const end = async () => read(await next(drama.id, 15));
  const added = Date.now(); // while 14 was playing; the process keeps what it read for up to 5 s
  while ((await numbers(drama.id, 14))[0] !== 15 || (await end()).completed !== true) {
    assert.ok(Date.now() - added < 10_000);
    await wait(100);
  }
  assert.deepEqual(await end(), { episodes: [], completed: true, age_step: false });
});

test("the same bytes for a guest, a holder and the owner, from every process, and 304 for who has them", async () => {
  const { who } = await granted(sites.cloudfront, dramaA.id);
  const twin = await boot(env);
  const all = [
    await next(dramaA.id, 3),
    await next(dramaA.id, 3, { who }),
    await next(dramaA.id, 3, { who: creator }),
    await next(dramaA.id, 3, { headers: { "accept-language": "hi", cookie: "a=b" } }),
    await next(dramaA.id, 3, { at: twin }),
  ];
  const tags = all.map((r) => r.headers.get("etag"));
  assert.equal(new Set(tags).size, 1);
  assert.equal(new Set(await Promise.all(all.map((r) => r.text()))).size, 1);
  for (const r of all) assert.equal(r.headers.get("x-correlation-id"), null);
  const have = await next(dramaA.id, 3, { headers: { "if-none-match": `W/${String(tags[0])}` } });
  assert.deepEqual([have.status, await have.text()], [304, ""]);
});

test("a free episode of the answer plays at both suppliers with the API stopped, its locked neighbour does not", async () => {
  for (const [name, site] of Object.entries(sites)) {
    const own = await boot(site.env);
    const { episodes } = await read(await next(dramaA.id, 4, { at: own }));
    await own.stop();
    const [five, six] = episodes;
    assert.equal(five.play.file, "master.m3u8");
    assert.equal((await get(five.play, five.play.file)).status, 200, name);
    assert.equal((await get(five.play, five.poster)).status, 200, `${name} poster`);
    assert.equal(six.play, undefined);
    const base = five.play.base.replace(dramaA.episodes[4].package, dramaA.episodes[5].package);
    assert.equal((await get({ ...five.play, base }, five.play.file)).status, 403, name);
  }
});

test("a UA16 drama gives no address and no package before the age step", async () => {
  const grown = await newDrama(creator.id, { released: 6, rating: "UA16" });
  const text = await (await next(grown.id)).text();
  const { episodes, age_step } = JSON.parse(text);
  assert.equal(age_step, true);
  assert.deepEqual(
    episodes.map((/** @type {any} */ e) => [e.free, e.play]),
    Array(5).fill([true, null]),
  );
  for (const e of grown.episodes) assert.ok(!text.includes(e.package));
});

test("VD-312.07 1,000 random numbers on a drama of 40: at most 41 copies at the edge, one end for all behind the last, without a look at the database; letters are refused", async () => {
  const forty = await newDrama(creator.id, { released: 40 });
  const line = await openLine(links.app_user);
  const own = await boot({ ...env, DATABASE_URL: line.url, RATE_LIMIT_IP_PER_MIN: "1000000" });
  /** What an edge keeps: the address of every answer that lets it. */
  const edge = new Set();
  const answer = async (/** @type {unknown} */ after) => {
    const r = await next(forty.id, after, { at: own });
    const rule = String(r.headers.get("cache-control"));
    if (/s-maxage=[1-9]/u.test(rule)) edge.add(after);
    else assert.match(rule, /no-store/u);
    return { status: r.status, text: await r.text() };
  };
  const first = JSON.parse((await answer(0)).text);
  assert.equal(first.episodes[0].number, 1);
  const end = (await answer(40)).text;
  assert.deepEqual(JSON.parse(end), { episodes: [], completed: false, age_step: false });
  const random = (/** @type {number} */ from, /** @type {number} */ to) =>
    Array.from({ length: 500 }, () => randomInt(from, to));
  await inLines(random(0, 60), async (after) => {
    const { status, text } = await answer(after);
    assert.deepEqual([status, text === end], [200, after >= 40], `after ${after}`);
  });
  await line.cut();
  await inLines([41, 9999, ...random(41, 10_000)], async (after) => {
    assert.deepEqual(await answer(after), { status: 200, text: end }, `after ${after}`);
  });
  assert.ok(edge.size <= 41, `${edge.size} copies`);
  for (const after of ["abc", "-1", "1.5", "03", "10000", "", "1&after=2"]) {
    const { status, text } = await answer(after);
    assert.deepEqual([status, JSON.parse(text).code], [400, "VALIDATION_FAILED"], after);
  }
  assert.ok(edge.size <= 41, "no refusal is kept");
  const bare = await ask(api, `GET /api/v1/public/dramas/${String(dramaA.id)}/next`, {
    who: viewer,
  });
  assert.equal((await read(bare)).episodes[0].number, 1, "without a number it starts at the first");
});

test("a drama nobody may see has no next card: unknown and never public are one answer, one that left says why", async () => {
  const hidden = await newDrama(creator.id, { released: 6, state: "hidden" });
  const unknown = ["x", "00000000-0000-4000-8000-000000000000", hidden.id];
  const answers = await Promise.all(unknown.map((id) => next(id, 0, { who: creator })));
  assert.deepEqual(
    answers.map((r) => r.status),
    [404, 404, 404],
    "not even for the owner",
  );
  assert.equal(new Set(await Promise.all(answers.map((r) => r.text()))).size, 1);
  const held = await newDrama(creator.id, { released: 6 });
  await admin.query("update app.dramas set held = true where id = $1", [held.id]);
  for (const after of [0, 77]) {
    const r = await next(held.id, after);
    const { code, reason } = await read(r);
    assert.deepEqual([r.status, code, reason], [410, "GONE", "unavailable"]);
  }
});
