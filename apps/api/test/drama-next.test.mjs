// VD-312 and VD-302: the next five cards after an episode, the same bytes for everyone.
import assert from "node:assert/strict";
import { test } from "node:test";
import { creator, viewer, dramaA, sites, granted } from "../../../db/test/play-lab.ts";
import { get } from "../../../db/test/edge-lab.ts";
import {
  admin,
  ask,
  atEnd,
  boot,
  links,
  newDrama,
  read,
  refusal,
  wait,
} from "../../../db/test/drama-lab.ts";
import { wire } from "../../../db/test/wire.ts";
import { buildOpenApi } from "../dist/src/openapi.js";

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
/** Asks until it is so: a process may show what it read for 5 s more. @param {() => Promise<boolean>} so */
async function soon(so, what = "not within 8 s") {
  const from = performance.now();
  while (!(await so())) {
    assert.ok(performance.now() - from < 8000, what);
    await wait(100);
  }
}

test("the next five after episode 3 of 40: addresses on 4 and 5 only, and nothing of the locked ones but their card", async () => {
  const forty = await newDrama(creator.id, { released: 40 });
  const r = await next(forty.id, 3);
  assert.equal(r.status, 200);
  assert.match(String(r.headers.get("cache-control")), /^public, max-age=\d+, s-maxage=\d+/u);
  const text = await r.text();
  const { episodes, wall, ...drama } = JSON.parse(text);
  assert.deepEqual(drama, { completed: false, age_step: false });
  assert.equal(wall.words.en, "First 5 of 40 free, 6 to 40 locked");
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
  const locked = [
    "duration_ms",
    "free",
    "id",
    "language",
    "number",
    "poster",
    "season",
    "share",
    "title",
  ];
  assert.deepEqual(Object.keys(episodes[2]).sort(), locked);
  assert.deepEqual(Object.keys(episodes[1]).sort(), [...locked, "play", "synopsis"].sort());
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
  await admin.query("update app.episodes set season = 2 where drama_id = $1 and number >= 5", [
    drama.id,
  ]);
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
  await soon(async () => (await numbers(drama.id, 14))[0] === 15, "added while 14 was playing");
  await admin.query("update app.dramas set completed = true where id = $1", [drama.id]);
  const { wall, ...end } = await read(await next(drama.id, 15));
  assert.deepEqual(end, { episodes: [], completed: true, age_step: false });
  assert.deepEqual([wall.free, wall.of], [5, 15]);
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

test("a hundred phones that ask for the same cards cost one read, and the cards of a hidden drama leave the process", async () => {
  const drama = await newDrama(creator.id, { released: 6 });
  const line = await wire(links.app_user, "app.next_release");
  atEnd(() => {
    line.close();
    return Promise.resolve();
  });
  const own = await boot({ ...env, DATABASE_URL: line.url });
  const crowd = await Promise.all(
    Array.from({ length: 100 }, () => next(drama.id, 0, { at: own })),
  );
  assert.ok(crowd.every(({ status }) => status === 200));
  assert.equal(line.sent(), 1, "reads for 100 phones");
  await admin.query("update app.dramas set state = 'hidden' where id = $1", [drama.id]);
  await soon(async () => (await next(drama.id, 0, { at: own })).status === 410);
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

test("ruling 75: a drama that left answers 410 with its reason, also where its next cards were just read", async () => {
  const drama = await newDrama(creator.id, { released: 6 });
  assert.deepEqual(await numbers(drama.id), [1, 2, 3, 4, 5]);
  await admin.query("update app.dramas set held = true where id = $1", [drama.id]);
  await soon(async () => (await next(drama.id)).status === 410, "the held copy goes");
  const left = await next(drama.id, 3, { who: creator });
  const { code, reason } = await read(left);
  assert.deepEqual([left.status, code, reason], [410, "GONE", "unavailable"]);
});

test("the contract describes every play address as the answers give it", async () => {
  const { episodes } = await read(await next(dramaA.id));
  const real = Object.keys(episodes[0].play).sort();
  /** @type {string[][]} */
  const told = [];
  /** @param {any} node */
  const walk = (node) => {
    if (node === null || typeof node !== "object") return;
    const names = Object.keys(node.properties ?? {}).sort();
    if (names.includes("base") && names.includes("file")) told.push(names);
    Object.values(node).forEach(walk);
  };
  walk(buildOpenApi());
  assert.ok(told.length > 5, String(told.length));
  for (const names of told) assert.deepEqual(names, real);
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

test("odd questions get one clean answer each: past the end, words, and dramas nobody may see", async () => {
  const ends = [8, 77, 500, 501, 9999].map((after) => next(dramaA.id, after));
  const bytes = await Promise.all((await Promise.all(ends)).map((r) => r.text()));
  assert.equal(new Set(bytes).size, 1, "every number past the end is one answer");
  assert.deepEqual(JSON.parse(String(bytes[0])).episodes, []);
  for (const after of ["abc", "-1", "1.5", "03", "10000", "", "1&after=2"])
    assert.deepEqual(
      await refusal(await next(dramaA.id, after)),
      [400, "VALIDATION_FAILED"],
      after,
    );
  const hidden = await newDrama(creator.id, { released: 6, state: "hidden" });
  const gone = ["x", "00000000-0000-4000-8000-000000000000", hidden.id];
  const answers = await Promise.all(gone.map((id) => next(id, 0, { who: creator })));
  assert.deepEqual(
    answers.map((r) => r.status),
    [404, 404, 404],
    "not even for the owner",
  );
  assert.equal(new Set(await Promise.all(answers.map((r) => r.text()))).size, 1);
  const bare = await ask(api, `GET /api/v1/public/dramas/${String(dramaA.id)}/next`, {
    who: viewer,
  });
  assert.equal((await read(bare)).episodes[0].number, 1, "without a number it starts at the first");
});
