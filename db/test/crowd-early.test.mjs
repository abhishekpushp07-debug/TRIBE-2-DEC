// VD-309.02 and VD-309.09 (plan 07): the second of a release from outside. What was asked too early never stands in its way.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { releaseDue } from "../../apps/worker/dist/src/release.js";
import { Edge, originAt } from "../../scripts/drama/load/places.ts";
import { waiting, withdraw } from "./crowd-lab.ts";
import { Stage } from "./drama.ts";
import { edgeEnv, get, openDouble, store } from "./edge-lab.ts";

const s = await Stage.open("early");
const env = await edgeEnv("bunny");
await openDouble(env);
const api = await startApi({ DATABASE_URL: s.url, API_ENABLE_TEST_PROBE: "0", ...env });
after(async () => {
  await api.stop();
  await s.close();
});

/** @param {number} ms @returns {Promise<void>} */
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const PAGE = "/api/v1/public/dramas";
const [PLAYLIST, SEGMENT] = ["master.m3u8", "360/000.m4s"];

/** A waiting drama whose files lie in the store. @param {Parameters<typeof waiting>[1]} plan */
async function planned(plan) {
  const { id, packs } = await waiting(s, plan);
  for (const pack of packs)
    for (const file of [PLAYLIST, SEGMENT]) await store.putJson(`p/${id}/${pack}/${file}`, file);
  return { id, pack: String(packs[0]) };
}
/** Until everything that is due is out. */
async function release() {
  while ((await releaseDue(s.worker, "w-early")) > 0);
}
/** The free address of the first episode on a page. @param {string} text @returns {{ base: string, query: string }} */
const address = (text) => JSON.parse(text).episodes[0].play;

test("VD-309.09 1,000 early guesses at page, playlist and segment, then one good request: 50 of 50 work at once", async () => {
  const pages = new Edge(originAt(api.url), { places: 3, shield: true });
  const other = await planned({ ms: 0 });
  await release();
  const known = address((await pages.get(0, `${PAGE}/${other.id}`)).body);
  /** @type {Map<string, number>} */
  const early = new Map();
  /** @param {string} name */
  const count = (name) => early.set(name, (early.get(name) ?? 0) + 1);
  /** @type {number[][]} */
  const first = [];
  for (let round = 0; round < 50; round += 1) {
    const { id, pack } = await planned({ ms: 300 });
    // The address of another drama, turned to this one, as somebody would guess it.
    const guess = { base: known.base.replaceAll(other.id, id), query: known.query };
    guess.base = guess.base.replaceAll(other.pack, pack);
    /** @param {number} i */
    const ask = async (i) => {
      if (i % 3 === 0) count(`page ${(await pages.get(i % 9, `${PAGE}/${id}`)).status}`);
      else {
        const name = i % 3 === 1 ? PLAYLIST : SEGMENT;
        count(`${name} ${(await get(guess, name)).status}`);
      }
    };
    for (let wave = 0; wave < 10; wave += 1) {
      await Promise.all(Array.from({ length: 100 }, (_, i) => ask(wave * 100 + i)));
      await wait(20);
    }
    while ((await releaseDue(s.worker, "w-early")) === 0) {
      await ask(0); // due, and not out yet: the last guess comes just before the release
      await wait(5);
    }
    const page = await pages.get(round % 3, `${PAGE}/${id}`);
    const play = page.status === 200 ? address(page.body) : guess;
    const files = await Promise.all([PLAYLIST, SEGMENT].map((name) => get(play, name)));
    first.push([page.status, ...files.map(({ status }) => status)]);
  }
  console.log(JSON.stringify({ evidence: "early guesses", ...Object.fromEntries(early) }));
  assert.deepEqual([...early.keys()].toSorted(), [`${SEGMENT} 403`, `${PLAYLIST} 403`, "page 404"]);
  const good = first.filter((all) => all.every((status) => status === 200)).length;
  assert.equal(good, 50, JSON.stringify(first));
});

test("VD-309.09 near a release nobody can tell a drama that waits from a draft and from one that never was", async () => {
  const [{ id }, draft] = [await planned({ ms: 7_500 }), await planned({ ms: 60_000 })];
  await withdraw(s, draft.id);
  const never = "019b5000-0000-7000-8000-000000000001";
  for (const route of ["", "/episodes", "/next"]) {
    const answers = await Promise.all(
      [id, draft.id, never].map(async (one) => {
        const r = await fetch(`${api.url}${PAGE}/${one}${route}`);
        const shown = [...r.headers].filter(([name]) => name !== "date");
        return {
          status: r.status,
          control: r.headers.get("cache-control"),
          shown,
          text: await r.text(),
        };
      }),
    );
    const [first, ...others] = answers;
    for (const answer of others) assert.deepEqual(answer, first, route);
    assert.equal(first?.status, 404);
    // It lives until the release at the most, and in no phone.
    assert.match(
      String(first.control),
      /^public, max-age=0, s-maxage=[1-7], stale-while-revalidate=0,/u,
    );
  }
  await withdraw(s, id);
});

test("VD-309.02 the page of a drama, its episodes and its next cards all end at its next release", async () => {
  const { id } = await planned({ count: 6, first: 6, ms: 8_000 });
  await release();
  for (const route of ["", "/episodes", "/next?after=3"]) {
    const answer = await fetch(`${api.url}${PAGE}/${id}${route}`);
    assert.equal(answer.status, 200, `GET ${route}`);
    const said = String(answer.headers.get("cache-control"));
    assert.match(said, /^public, max-age=0, s-maxage=[1-8], stale-while-revalidate=0,/u, route);
  }
});
