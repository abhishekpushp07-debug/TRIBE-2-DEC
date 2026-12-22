// VD-112.03, VD-112.05 (plan 07): how many episodes are free and how many locked, as every place says it.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import {
  asActor,
  ask,
  boot,
  failure,
  newAccount,
  newDrama,
  read,
  refusal,
  rowOf,
  rowsOf,
  wait,
} from "../../../db/test/drama-lab.ts";
import { edgeEnv, get, openDouble, putFiles } from "../../../db/test/edge-lab.ts";
import { nextEpisode } from "../../../packages/policy/dist/next.js";

/** @typedef {import("../../../db/test/drama-lab.ts").Json} Json */
const env = await edgeEnv("cloudfront");
await openDouble(env);
const api = await boot(env);
const creator = await newAccount();
const headers = { "idempotency-key": randomUUID() };
const body = { handle: "the_wall", name: "Wall" };
assert.equal(
  (await ask(api, "POST /api/v1/me/channel", { who: creator, headers, body })).status,
  201,
);

/** The answer, and for how many seconds copies of it live outside. @param {string} path @returns {Promise<{ body: Json, lives: number }>} */
async function open(path) {
  const answer = await ask(api, `GET /api/v1/public/${path}`);
  assert.equal(answer.status, 200, path);
  const rule = String(answer.headers.get("cache-control"));
  const lives = [...rule.matchAll(/(?:max-age|s-maxage|while-revalidate)=(\d+)/gu)];
  return { body: await read(answer), lives: lives.reduce((sum, [, n]) => sum + Number(n), 0) };
}
/** What page, grid and the link to episode 7 say about the wall. @param {string} id @param {string} code */
async function places(id, code) {
  const paths = [`dramas/${id}`, `dramas/${id}/episodes?after=5`, `s/${code}`];
  const [page, grid, preview] = await Promise.all(paths.map(open));
  return {
    said: {
      page: page?.body.wall?.words.en,
      grid: grid?.body.episodes.filter((/** @type {Json} */ e) => e.free === true).length,
      preview: [preview?.body.wall?.words.en, preview?.body.episode.free],
    },
    cells: page?.body.episodes,
    lives: Math.max(...[page, grid, preview].map((one) => one?.lives ?? 0)),
  };
}
/** @param {string} id @param {number} free_episodes */
async function give(id, free_episodes) {
  const { revision } = await rowOf("select revision from app.dramas where id = $1", [id]);
  const match = { "if-match": `"${String(revision)}"` };
  const sent = { who: creator, headers: match, body: { free_episodes } };
  return ask(api, `PATCH /api/v1/dramas/${id}`, sent);
}

test("VD-112.03 five raised to twelve: page, grid and link preview say it within 60 seconds, and a guest plays 6 to 12", async (t) => {
  const drama = await newDrama(creator.id, { released: 14 });
  await putFiles(drama);
  const [id, seventh] = [String(drama.id), drama.episodes[6].id];
  const link = await rowOf("select code from app.share_codes where episode_id = $1", [seventh]);
  const look = () => places(id, String(link.code));
  const five = "First 5 of 14 free, 6 to 14 locked";
  assert.deepEqual((await look()).said, { page: five, grid: 0, preview: [five, false] });

  assert.equal((await give(id, 12)).status, 200);
  const start = performance.now();
  const twelve = "First 12 of 14 free, 13 to 14 locked";
  const wanted = { page: twelve, grid: 7, preview: [twelve, true] };
  let now = await look();
  while (!isDeepStrictEqual(now.said, wanted)) {
    assert.ok(performance.now() - start < 10_000, JSON.stringify(now.said));
    await wait(100);
    now = await look();
  }
  const took = (performance.now() - start) / 1000;
  assert.ok(took + now.lives <= 60, `${took} s here and ${now.lives} s in copies outside`);
  t.diagnostic(`${took.toFixed(1)} s in the API, at most ${now.lives} s in the copies outside`);

  for (const { number, play } of now.cells.slice(5, 12))
    assert.equal((await get(play, play.file)).status, 200, `a guest plays ${String(number)}`);
  assert.equal(now.cells[12].play, undefined);
  assert.deepEqual(await refusal(await give(id, 501)), [400, "VALIDATION_FAILED"]);
  const change = "update app.dramas set free_episodes = 501 where id = $1";
  assert.equal((await failure(asActor(creator.id, change, [id]))).code, "23514");
});

/** The page of a drama whose planned episodes are all out. @param {number} planned @param {number} free */
async function planned(planned, free) {
  const { id } = await newDrama(creator.id, { released: planned });
  const plan = "update app.dramas set planned_episodes = $2, free_episodes = $3 where id = $1";
  await rowsOf(plan, [id, planned, free]);
  const { body: page } = await open(`dramas/${String(id)}`);
  const locks = page.episodes.filter((/** @type {Json} */ e) => e.free === false).length;
  return { wall: page.wall, locks, last: nextEpisode(page.order, planned - 1, []).kind };
}

test("VD-112.05 1, 4, 5, 6 and 40 planned episodes under 5 to 40 free ones: where all are free the page says so and nothing is locked", async () => {
  const words = { en: "All free", hi: "सभी एपिसोड मुफ़्त" };
  let whole = 0;
  for (const count of [1, 4, 5, 6, 40])
    for (let free = 5; free <= 40; free += 1) {
      const { wall, ...rest } = await planned(count, free);
      const note = `${count} planned, ${free} free`;
      const all = count <= free;
      assert.deepEqual(
        rest,
        { locks: all ? 0 : count - free, last: all ? "play" : "locked" },
        note,
      );
      if (all) assert.deepEqual(wall, { free: count, of: count, words }, note);
      else assert.equal(wall.words.en.split(",")[0], `First ${free} of ${count} free`, note);
      whole += all ? 1 : 0;
    }
  assert.equal(whole, 36 + 36 + 36 + 35 + 1);
});
