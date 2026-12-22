// VD-302: a free address that was given out closes again when its episode goes behind the lock, off the public, or behind the
// age step. The whole way: the call that changes it, the worker's job, and the edge with the pages and files it keeps.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  admin,
  ask,
  asWorker,
  read,
  refusal,
  rowsOf,
  wait,
  worker,
} from "../../../db/test/drama-lab.ts";
import { get, store } from "../../../db/test/edge-lab.ts";
import {
  FIVE,
  agePass,
  creator,
  freeSite,
  holderOf,
  manyOnShow,
  onShow,
  page,
  playedWith,
  playing,
  plays,
} from "../../../db/test/free-lab.ts";
import {
  edgeHandlers,
  engine,
  hour,
  openEdge,
  openPurge,
  refusedAfter,
  status,
} from "../../../db/test/purge-lab.ts";
import { hiring } from "../../../db/test/safety-kit.ts";

/** @typedef {import("../../../db/test/free-lab.ts").Drama} Drama */
/** @typedef {import("../../../db/test/free-lab.ts").Play} Play */

const { env, api, edge } = await freeSite("cloudfront");
const jobs = () => engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));
/** The creator says how many episodes are free. @param {Drama} drama @param {number} free */
async function setFree({ id }, free) {
  const { revision } = await read(await ask(api, `GET /api/v1/dramas/${id}`, { who: creator }));
  const headers = { "if-match": `"${String(revision)}"` };
  const body = { free_episodes: free };
  return ask(api, `PATCH /api/v1/dramas/${id}`, { who: creator, headers, body });
}

test("VD-302.07 8 free set to 5 before 6 to 8 are out: their shared addresses give 403 within 60 s and a holder's pass plays them on; what is out stays free", async (t) => {
  jobs();
  const [drama, shown] = [await onShow({ released: 5, drafts: 3 }), await onShow({ released: 8 })];
  for (const one of [drama, shown]) assert.equal((await setFree(one, 8)).status, 200);
  const who = await holderOf(drama.id);
  const { passes } = await read(await ask(api, `POST /api/v1/dramas/${drama.id}/pass`, { who }));
  const extra = drama.episodes.slice(5).map((e) => e.package);
  const sign = openEdge(env);
  const now = async () => ({
    shared: await Promise.all(
      extra.map((pack) => status(sign(`p/${drama.id}/${pack}/`, hour()), "master.m3u8")),
    ),
    held: await Promise.all(extra.map((pack) => status(passes[0], `${pack}/master.m3u8`))),
  });
  assert.deepEqual(await now(), { shared: [200, 200, 200], held: [200, 200, 200] });
  assert.equal((await setFree(drama, 5)).status, 200);
  const took = await refusedAfter(async () => (await now()).shared.every((code) => code === 403));
  t.diagnostic(`refused after ${took} ms`);
  assert.deepEqual(await now(), { shared: [403, 403, 403], held: [200, 200, 200] });
  // An episode that was out and free stays free (VD-112.04), so its address never has to die.
  assert.deepEqual(await refusal(await setFree(shown, 5)), [409, "EPISODES_STAY_FREE"]);
  const { episodes } = await page(api, `dramas/${shown.id}`);
  assert.deepEqual(await playing(shown, episodes), [...FIVE, 6, 7, 8]);
});

/** Seconds until the edge's page asks for the age step, and until the old address is refused, asked every second. @param {Drama} drama @param {Play} old */
async function closes({ id }, old) {
  const from = performance.now();
  /** @type {{ page?: number, address?: number }} */
  const at = {};
  while (at.page === undefined || at.address === undefined) {
    const seconds = Math.round((performance.now() - from) / 1000);
    assert.ok(seconds < 60, "within 60 s");
    if ((await get(old, "360/000.m4s")).status === 403) at.address ??= seconds;
    if ((await page(edge, `dramas/${id}`)).age_step) at.page ??= seconds;
    await wait(1000);
  }
  return { page: at.page, address: at.address };
}
test("VD-302.10 a rating raised to UA16 during 20 plays: within 60 s the page shows the age step and the old address gives 403, 20 of 20; a phone after the step plays them", async (t) => {
  jobs();
  const running = [];
  for (const drama of await manyOnShow(20)) {
    const { age_step, episodes } = await page(edge, `dramas/${drama.id}`);
    const old = episodes[1]?.play;
    assert.ok(old && !age_step);
    assert.equal(await plays(old, drama.episodes[1]?.package), true);
    running.push({ drama, old });
  }
  const who = await hiring(rowsOf, new Map())(["reviewer"]);
  const body = { rating: "UA16", descriptors: ["themes"] };
  const closed = await Promise.all(
    running.map(async ({ drama, old }) => {
      const raised = await ask(api, `POST /api/v1/staff/dramas/${drama.id}/rating`, { who, body });
      assert.equal(raised.status, 200);
      return closes(drama, old);
    }),
  );
  assert.equal(closed.length, 20);
  const [pages, addresses] = [closed.map((c) => c.page), closed.map((c) => c.address)];
  t.diagnostic(`page after ${Math.max(...pages)} s, address after ${Math.max(...addresses)} s`);
  const pass = await agePass(api);
  for (const { drama } of running) assert.deepEqual(await playedWith(pass, drama), FIVE);
});

test("VD-110.05 a UA16 episode goes out in a U drama: the free addresses leave its page, and those given out are refused within 60 s", async () => {
  jobs();
  const drama = await onShow({ released: 5, drafts: 1 });
  const { episodes: before } = await page(api, `dramas/${drama.id}`);
  assert.deepEqual(await playing(drama, before), FIVE);
  const sixth = [drama.episodes[5]?.id];
  await admin.query(
    "update app.episodes set rating = 'UA16', descriptors = '{violence}' where id = $1",
    sixth,
  );
  assert.equal((await page(api, `dramas/${drama.id}`)).age_step, false, "not out yet");
  await asWorker("update app.episodes set state = 'published' where id = $1", sixth);
  await refusedAfter(async () => (await playing(drama, before)).length === 0);
  await refusedAfter(async () => (await page(api, `dramas/${drama.id}`)).age_step);
  const after = await page(api, `dramas/${drama.id}`);
  assert.deepEqual(
    after.episodes.slice(0, 5).map((e) => e.play),
    [null, null, null, null, null],
  );
});

const HOLD = "select app.restrict('episode', $1, 'hold', 'report', 'nudity', null) as id";
test("VD-302.11 each of the first five on hold in a drama of just five: the page names it and gives the other four", async () => {
  jobs();
  const dramas = await manyOnShow(5, { released: 5 });
  for (const [i, { id, episodes }] of dramas.entries()) {
    assert.deepEqual((await page(api, `dramas/${id}`)).missing, []);
    await asWorker(HOLD, [episodes[i]?.id]);
  }
  for (const [i, drama] of dramas.entries()) {
    await refusedAfter(async () => (await page(api, `dramas/${drama.id}`)).released === 4);
    const { missing, episodes } = await page(api, `dramas/${drama.id}`);
    assert.deepEqual(missing, [i + 1]);
    const others = FIVE.filter((number) => number !== i + 1);
    assert.deepEqual(await playing(drama, episodes), others);
  }
});

test("VD-302.11 episode 3 of 40 on hold: addresses for 1, 2, 4 and 5, missing [3], 6 still locked; after the hold 5 addresses within 60 s", async (t) => {
  jobs();
  const drama = await onShow({ released: 40 });
  const third = drama.episodes[2];
  assert.ok(third);
  const address = `dramas/${drama.id}`;
  const before = await page(api, address);
  assert.deepEqual([before.missing, await playing(drama, before.episodes)], [[], FIVE]);
  const [hold] = await asWorker(HOLD, [third.id]);
  await refusedAfter(async () => !(await plays(before.episodes[2]?.play, third.package)));
  await refusedAfter(async () => (await page(api, address)).released === 39);
  const held = await page(edge, address);
  assert.deepEqual(held.missing, [3]);
  assert.deepEqual(await playing(drama, held.episodes), [1, 2, 4, 5]);
  const sixth = held.episodes.find(({ number }) => number === 6);
  assert.ok(sixth);
  assert.deepEqual([sixth.free, "play" in sixth], [false, false]);
  await asWorker("select app.lift($1, 'NO_BREACH')", [hold?.id]);
  const took = await refusedAfter(async () => (await page(edge, address)).missing.length === 0);
  t.diagnostic(`five addresses again after ${took} ms`);
  const again = (await page(edge, address)).episodes;
  assert.deepEqual(await playing(drama, again), FIVE);
  assert.notEqual(again[2]?.play?.base, before.episodes[2]?.play?.base, "at a new place");
});
